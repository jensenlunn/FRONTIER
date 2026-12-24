import {
  MAX_HISTORY_MESSAGES,
  MAX_HISTORY_USER_CHARS,
  MAX_HISTORY_ASSISTANT_CHARS,
  MAX_HISTORY_TOTAL_CHARS,
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX_REQUESTS,
  SHARED_TEXT_ENCODER,
} from './config.js';

const LOCAL_DEV_HOSTS = ['localhost', '127.0.0.1'];
const DEFAULT_ALLOWED_EXACT_HOSTS = new Set(['loop.gv.uy', ...LOCAL_DEV_HOSTS]);
const DEFAULT_ALLOWED_DOMAIN_SUFFIXES = ['.loop.gv.uy'];
const rateLimitBuckets = new Map();

function resolveAllowedHosts(env = null) {
  const raw = String(env?.ALLOWED_ORIGINS || '').trim();
  if (!raw) {
    return {
      exactHosts: DEFAULT_ALLOWED_EXACT_HOSTS,
      domainSuffixes: DEFAULT_ALLOWED_DOMAIN_SUFFIXES,
    };
  }

  const exactHosts = new Set(LOCAL_DEV_HOSTS);
  const domainSuffixes = [];
  for (const token of raw.split(',')) {
    const entry = token.trim().toLowerCase();
    if (!entry) continue;
    if (entry.startsWith('.')) {
      const cleanedSuffix = entry.replace(/\/.*$/, '').replace(/:\d+$/, '');
      if (cleanedSuffix.length > 1 && !cleanedSuffix.startsWith('..')) {
        domainSuffixes.push(cleanedSuffix);
      }
      continue;
    }
    let host = entry;
    if (entry.includes('://')) {
      try {
        host = new URL(entry).hostname.toLowerCase();
      } catch {
        continue;
      }
    } else {
      host = entry.replace(/\/.*$/, '').replace(/:\d+$/, '');
    }
    if (host) exactHosts.add(host);
  }

  return { exactHosts, domainSuffixes };
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  });
}

function isAllowedHostname(hostname, env = null) {
  const normalized = String(hostname || '').toLowerCase();
  if (!normalized) return false;
  const { exactHosts, domainSuffixes } = resolveAllowedHosts(env);
  if (exactHosts.has(normalized)) return true;
  return domainSuffixes.some((suffix) => normalized.endsWith(suffix));
}

function isAllowedOriginUrl(urlString, env = null) {
  try {
    const { hostname, protocol } = new URL(urlString);
    const normalized = String(hostname || '').toLowerCase();
    if (!isAllowedHostname(normalized, env)) return false;
    const isLocal = normalized === 'localhost' || normalized === '127.0.0.1';
    if (isLocal) {
      if (protocol !== 'http:' && protocol !== 'https:') return false;
    } else if (protocol !== 'https:') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isAllowedOrigin(request, env = null) {
  const origin = request.headers.get('origin');
  if (origin) {
    return isAllowedOriginUrl(origin, env);
  }

  const referer = request.headers.get('referer');
  if (referer) {
    return isAllowedOriginUrl(referer, env);
  }

  return request.headers.get('sec-fetch-site') === 'same-origin';
}

function getCorsHeaders(request, env = null) {
  const origin = request?.headers?.get('origin');
  if (!origin) return {};
  if (!isAllowedOriginUrl(origin, env)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, accept, authorization',
    vary: 'Origin',
  };
}

function withTimeout(promise, ms, label = 'operation', abortController = null) {
  if (ms <= 0) {
    if (abortController && !abortController.signal.aborted) {
      abortController.abort();
    }
    return Promise.reject(new Error(`${label} timed out after 0ms`));
  }
  let timerId;
  const timeout = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      if (abortController && !abortController.signal.aborted) {
        abortController.abort();
      }
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timerId));
}

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory) || rawHistory.length === 0) return [];
  const normalized = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'user' || item.role === 'assistant' ? item.role : null;
    if (!role) continue;
    if (typeof item.content !== 'string') continue;
    const maxLen = role === 'user' ? MAX_HISTORY_USER_CHARS : MAX_HISTORY_ASSISTANT_CHARS;
    const content = item.content.trim().slice(0, maxLen);
    if (!content) continue;
    // Enforce strict user/assistant alternation
    if (normalized.length > 0 && normalized[normalized.length - 1].role === role) {
      continue;
    }
    normalized.push({ role, content });
  }
  const tail = normalized.slice(-MAX_HISTORY_MESSAGES);
  const kept = [];
  let total = 0;
  for (let i = tail.length - 1; i >= 0; i--) {
    const msg = tail[i];
    if (total + msg.content.length > MAX_HISTORY_TOTAL_CHARS) {
      if (kept.length === 0 && msg.content.length > 0) {
        kept.push({ role: msg.role, content: msg.content.slice(0, MAX_HISTORY_TOTAL_CHARS) });
      }
      break;
    }
    kept.push(msg);
    total += msg.content.length;
  }
  const clamped = kept.reverse();
  while (clamped.length > 0 && clamped[0].role === 'assistant') {
    clamped.shift();
  }
  while (clamped.length > 0 && clamped[clamped.length - 1].role === 'user') {
    clamped.pop();
  }
  return clamped;
}

function logAskEvent({ mode, cache, exactCount = 0, untrackedCount = 0, latencyMs = 0, llmModel = null }) {
  console.log(
    JSON.stringify({
      ev: 'ask',
      mode,
      cache,
      exactCount,
      untrackedCount,
      latencyMs,
      llmModel,
    })
  );
}

function checkRateLimit(request) {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  if (rateLimitBuckets.size > 1000) {
    for (const [key, timestamps] of rateLimitBuckets.entries()) {
      const recent = timestamps.filter((t) => t > cutoff);
      if (recent.length === 0) rateLimitBuckets.delete(key);
      else rateLimitBuckets.set(key, recent);
    }
  }

  const timestamps = (rateLimitBuckets.get(ip) || []).filter((t) => t > cutoff);
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((timestamps[0] + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    rateLimitBuckets.set(ip, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateLimitBuckets.set(ip, timestamps);
  return { allowed: true, retryAfterSec: 0 };
}

function timingSafeEqual(a, b) {
  const bufA = SHARED_TEXT_ENCODER.encode(String(a || ''));
  const bufB = SHARED_TEXT_ENCODER.encode(String(b || ''));
  const len = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < len; i++) {
    diff |= (bufA[i] || 0) ^ (bufB[i] || 0);
  }
  return diff === 0;
}

export {
  json,
  resolveAllowedHosts,
  isAllowedHostname,
  isAllowedOriginUrl,
  isAllowedOrigin,
  getCorsHeaders,
  withTimeout,
  sanitizeHistory,
  logAskEvent,
  checkRateLimit,
  timingSafeEqual,
};
