import {
  MODEL_PROFILES,
  LAST_CHECKED,
  CURRENT_AA_VERSION,
  PROFILE_DOC_VERSION,
} from '../src/data/modelProfiles.js';
import { LAB_REGISTRY } from '../src/data/labRegistry.js';

const DEFAULT_COLLECTION = 'frontier_models';
const DEFAULT_EMBED_MODEL = '@cf/baai/bge-m3';
const DEFAULT_CHAT_MODEL = '@cf/zai-org/glm-4.7-flash';
const FALLBACK_CHAT_MODELS = [
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
];
const MAX_QUERY_LENGTH = 400;
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_USER_CHARS = 300;
const MAX_HISTORY_ASSISTANT_CHARS = 500;
const MAX_HISTORY_TOTAL_CHARS = 1600;
const QDRANT_MIN_TOP_SCORE = 0.54;
const QDRANT_TIMEOUT_MS = 2_000;
const QDRANT_SYNC_TIMEOUT_MS = 15_000;
const AI_CALL_TIMEOUT_MS = 12_000;
const AI_TOTAL_DEADLINE_MS = 18_000;
const AI_STREAM_IDLE_TIMEOUT_MS = 15_000;
const EMBED_BATCH_SIZE = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

const FRONTIER_SITE_FACTS = [
  'FRONTIER is an interactive 3D portal and daily-verified AI model index.',
  `The homepage spotlights the latest flagship models (verified ${LAST_CHECKED}) across 10 leading global and Chinese AI labs: OpenAI, Anthropic, DeepMind, xAI, Mistral, DeepSeek, Qwen, Kimi, Zhipu, and MiniMax, while FRONTIER AI also indexes sibling, mid-tier, and previous-generation models for comparison.`,
  'Hovering any lab name reveals its current flagship model, and the portal also connects to open model hubs (Hugging Face, ModelScope, Ollama, Civitai) and the Briarhold 3D game world under BEYOND.',
  'FRONTIER AI is the built-in AI model advisor that compares flagship and catalog models across verified capability dimensions and jumps straight to the matching lab.',
].join(' ');

const LAB_RULES = LAB_REGISTRY.map((entry) => ({
  lab: entry.lab,
  regex: entry.matchRegex,
}));

function matchLabsInText(text) {
  const s = String(text || '');
  const labs = [];
  for (const rule of LAB_RULES) {
    if (rule.regex.test(s)) labs.push(rule.lab);
  }
  return labs;
}

const SHARED_TEXT_ENCODER = new TextEncoder();
const ASK_CACHE_TTL_SEC = 3600;
const SCROLL_PAGE_SIZE = 256;
const SCROLL_MAX_PAGES = 100;
const UPSERT_BATCH_SIZE = 100;
const DELETE_BATCH_SIZE = 256;
function canonicalizeForHash(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map(canonicalizeForHash);
  if (typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      if (value[k] !== undefined) out[k] = canonicalizeForHash(value[k]);
    }
    return out;
  }
  return value;
}

function hashCatalogDigest(str) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (h1 >>> 16);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

const CATALOG_CACHE_VERSION = `${PROFILE_DOC_VERSION}|${MODEL_PROFILES.length}|${hashCatalogDigest(
  JSON.stringify(
    canonicalizeForHash(
      MODEL_PROFILES.map((p) => {
        const copy = { ...p };
        delete copy.lastChecked;
        delete copy.contentHash;
        return copy;
      })
    )
  )
)}`;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', SHARED_TEXT_ENCODER.encode(text));
  const bytes = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function pickLeader(profiles, getter, mode = 'max') {
  let best = null;
  let bestVal = mode === 'min' ? Infinity : -Infinity;
  for (const p of profiles) {
    const val = getter(p);
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    if ((mode === 'max' && val > bestVal) || (mode === 'min' && val < bestVal)) {
      bestVal = val;
      best = p;
    }
  }
  return best ? { lab: best.lab, model: best.model, value: bestVal } : null;
}

const GLOBAL_INDEX_LEADERS = {
  speed: pickLeader(MODEL_PROFILES, (p) => p.meta?.outputTokPerSec, 'max'),
  cheapestBlended: pickLeader(
    MODEL_PROFILES,
    (p) => (typeof p.meta?.pricePer1M === 'number' && p.meta.pricePer1M >= 0 ? p.meta.pricePer1M : null),
    'min'
  ),
  lmArenaText: pickLeader(MODEL_PROFILES, (p) => p.benchmarks?.lmArenaOverallElo, 'max'),
  aaIndexV51: pickLeader(
    MODEL_PROFILES,
    (p) => (p.benchmarks?.aaVersion === CURRENT_AA_VERSION ? p.benchmarks?.artificialAnalysisIndex : null),
    'max'
  ),
};

const GLOBAL_INDEX_LEADERS_LINE = (() => {
  const parts = [];
  if (GLOBAL_INDEX_LEADERS.speed) {
    parts.push(`Fastest ${GLOBAL_INDEX_LEADERS.speed.model} (${GLOBAL_INDEX_LEADERS.speed.value} tok/s)`);
  }
  if (GLOBAL_INDEX_LEADERS.cheapestBlended) {
    parts.push(`Cheapest ${GLOBAL_INDEX_LEADERS.cheapestBlended.model} ($${GLOBAL_INDEX_LEADERS.cheapestBlended.value}/1M)`);
  }
  if (GLOBAL_INDEX_LEADERS.lmArenaText) {
    parts.push(`LMArena Text #1 ${GLOBAL_INDEX_LEADERS.lmArenaText.model} (${GLOBAL_INDEX_LEADERS.lmArenaText.value})`);
  }
  if (GLOBAL_INDEX_LEADERS.aaIndexV51) {
    parts.push(`AA Index v5.1 #1 ${GLOBAL_INDEX_LEADERS.aaIndexV51.model} (${GLOBAL_INDEX_LEADERS.aaIndexV51.value})`);
  }
  return parts.length > 0 ? `Global Index Leaders: ${parts.join(' | ')}` : '';
})();

export {
  DEFAULT_COLLECTION,
  DEFAULT_EMBED_MODEL,
  DEFAULT_CHAT_MODEL,
  FALLBACK_CHAT_MODELS,
  MAX_QUERY_LENGTH,
  MAX_HISTORY_MESSAGES,
  MAX_HISTORY_USER_CHARS,
  MAX_HISTORY_ASSISTANT_CHARS,
  MAX_HISTORY_TOTAL_CHARS,
  QDRANT_MIN_TOP_SCORE,
  QDRANT_TIMEOUT_MS,
  QDRANT_SYNC_TIMEOUT_MS,
  AI_CALL_TIMEOUT_MS,
  AI_TOTAL_DEADLINE_MS,
  AI_STREAM_IDLE_TIMEOUT_MS,
  EMBED_BATCH_SIZE,
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX_REQUESTS,
  FRONTIER_SITE_FACTS,
  LAB_RULES,
  matchLabsInText,
  SHARED_TEXT_ENCODER,
  ASK_CACHE_TTL_SEC,
  SCROLL_PAGE_SIZE,
  SCROLL_MAX_PAGES,
  UPSERT_BATCH_SIZE,
  DELETE_BATCH_SIZE,
  canonicalizeForHash,
  hashCatalogDigest,
  CATALOG_CACHE_VERSION,
  sha256Hex,
  pickLeader,
  GLOBAL_INDEX_LEADERS,
  GLOBAL_INDEX_LEADERS_LINE,
};
