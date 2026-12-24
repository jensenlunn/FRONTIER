import {
  MODEL_PROFILES,
  LAST_CHECKED,
} from '../src/data/modelProfiles.js';
import { inferTaskType } from '../src/data/labRegistry.js';
import {
  DEFAULT_EMBED_MODEL,
  DEFAULT_CHAT_MODEL,
  MAX_QUERY_LENGTH,
  QDRANT_MIN_TOP_SCORE,
  AI_CALL_TIMEOUT_MS,
  ASK_CACHE_TTL_SEC,
  sha256Hex,
} from './config.js';
import {
  json,
  isAllowedOrigin,
  getCorsHeaders,
  withTimeout,
  sanitizeHistory,
  logAskEvent,
  checkRateLimit,
} from './httpSecurity.js';
import {
  classifyPreIntent,
  resolveFollowUpIntent,
} from './intent.js';
import {
  clampLimit,
  selectDisplayMatches,
  computeLexicalScores,
  detectRecommendedLab,
} from './matching.js';
import { rankCandidates } from './ranking.js';
import {
  buildMessages,
  buildAskCacheKeyInput,
} from './prompting.js';
import {
  extractEmbeddingVector,
  runChatWithFallback,
} from './aiClient.js';
import {
  normalizeQdrantUrl,
  searchQdrantScores,
} from './qdrantSync.js';
import { createAskSseResponse } from './askStream.js';

async function handleAsk(request, env, ctx) {
  const startedAt = Date.now();
  const corsHeaders = getCorsHeaders(request, env);

  if (!isAllowedOrigin(request, env)) {
    return json({ error: 'Forbidden origin' }, 403, corsHeaders);
  }

  const rateLimit = checkRateLimit(request);
  if (!rateLimit.allowed) {
    return json(
      { error: 'Too many requests. Please try again shortly.' },
      429,
      { ...corsHeaders, 'retry-after': String(rateLimit.retryAfterSec) }
    );
  }

  if (!env.AI) {
    return json({ error: 'FRONTIER AI is temporarily unavailable.' }, 503, corsHeaders);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400, corsHeaders);
  }

  const query = String(body?.query || '').trim();
  if (!query) {
    return json({ error: 'Query is required' }, 400, corsHeaders);
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return json({ error: `Query exceeds ${MAX_QUERY_LENGTH} characters` }, 400, corsHeaders);
  }

  const history = sanitizeHistory(body?.history);
  const isFollowUp = history.length > 0;
  const wantsStream =
    body?.stream === true ||
    (request.headers.get('accept') || '').includes('text/event-stream');

  // Edge Cache lookup (Cloudflare caches.default): Turn 1 only, content-versioned key
  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const activeChatModel = String(env.CHAT_MODEL || '').trim() || DEFAULT_CHAT_MODEL;
  let askCacheKey = null;
  if (edgeCache && !isFollowUp) {
    try {
      const cacheKeyInput = buildAskCacheKeyInput(query, activeChatModel, wantsStream);
      const keyHash = await sha256Hex(cacheKeyInput);
      askCacheKey = new Request(`https://frontier-cache.internal/api/ask/${keyHash}`, { method: 'GET' });
      const cachedRes = await edgeCache.match(askCacheKey);
      if (cachedRes) {
        logAskEvent({
          mode: 'cached',
          cache: 'HIT',
          exactCount: 0,
          untrackedCount: 0,
          latencyMs: Date.now() - startedAt,
          llmModel: null,
        });
        if (Object.keys(corsHeaders).length === 0) return cachedRes;
        const headers = new Headers(cachedRes.headers);
        for (const [k, v] of Object.entries(corsHeaders)) headers.set(k, v);
        return new Response(cachedRes.body, { status: cachedRes.status, headers });
      }
    } catch {
      askCacheKey = null;
    }
  }

  const preIntent = classifyPreIntent(query);
  const {
    queryIntent,
    effectiveIntent,
    modelMention,
    retrievalQuery,
  } = resolveFollowUpIntent(query, history);
  let mode = preIntent.mode;
  let matches = [];
  let appliedFilters = [];
  let unmetFilters = [];
  let yearMeta = null;
  let source = 'frontier-meta';

  if (mode === 'check_rag') {
    const hasDomainSignal =
      preIntent.hasAiDomain ||
      modelMention.exactMatches.length > 0 ||
      Boolean(modelMention.untrackedMention) ||
      queryIntent.dimensions.length > 0 ||
      queryIntent.filters.openWeightOnly ||
      queryIntent.filters.excludeOpenWeight ||
      Boolean(queryIntent.filters.region) ||
      (Array.isArray(queryIntent.filters.excludeRegions) &&
        queryIntent.filters.excludeRegions.length > 0) ||
      (Array.isArray(queryIntent.filters.excludeLabs) &&
        queryIntent.filters.excludeLabs.length > 0) ||
      Boolean(queryIntent.filters.releaseYear) ||
      Boolean(queryIntent.filters.requires1M) ||
      Boolean(queryIntent.filters.requiresVideoAudio) ||
      (Array.isArray(queryIntent.filters.mentionedLabs) &&
        queryIntent.filters.mentionedLabs.length > 0);

    const hasQdrantConfig = Boolean(normalizeQdrantUrl(env.QDRANT_URL) && env.QDRANT_API_KEY);
    let qdrantResult = null;
    let currentQdrantResult = null;
    let isCurrentOffTopic = false;

    // Guard off-topic queries against the CURRENT user message before concatenating prevUserMessage
    if (!hasDomainSignal) {
      if (hasQdrantConfig) {
        try {
          const currentEmbedRes = await withTimeout(
            env.AI.run(env.EMBED_MODEL || DEFAULT_EMBED_MODEL, {
              text: [query],
            }),
            AI_CALL_TIMEOUT_MS,
            'AI embed (guard)'
          );
          const currentVector = extractEmbeddingVector(currentEmbedRes);
          if (currentVector) {
            currentQdrantResult = await searchQdrantScores(
              env,
              currentVector,
              Math.max(24, MODEL_PROFILES.length)
            );
          }
        } catch {
          // Fall back to lexical check on current message
        }
      }
      if (currentQdrantResult) {
        if (currentQdrantResult.topScore < QDRANT_MIN_TOP_SCORE) {
          isCurrentOffTopic = true;
        }
      } else {
        const currentLex = computeLexicalScores(query);
        if (currentLex.maxHits === 0) {
          isCurrentOffTopic = true;
        }
      }
    }

    if (isCurrentOffTopic) {
      mode = 'off_topic';
      source = 'frontier-guard';
      matches = [];
    } else {
      if (hasQdrantConfig) {
        if (retrievalQuery === query && currentQdrantResult) {
          qdrantResult = currentQdrantResult;
        } else {
          try {
            const embedRes = await withTimeout(
              env.AI.run(env.EMBED_MODEL || DEFAULT_EMBED_MODEL, {
                text: [retrievalQuery],
              }),
              AI_CALL_TIMEOUT_MS,
              'AI embed'
            );
            const vector = extractEmbeddingVector(embedRes);
            if (vector) {
              qdrantResult = await searchQdrantScores(
                env,
                vector,
                Math.max(24, MODEL_PROFILES.length)
              );
            }
          } catch {
            // Fall back seamlessly to structured benchmark ranking + lexical scoring
          }
        }
      }

      if (qdrantResult) {
        mode = 'model_advisor';
        source = 'frontier-index';
        const rankedOut = rankCandidates(retrievalQuery, effectiveIntent, qdrantResult, modelMention);
        matches = rankedOut.ranked;
        appliedFilters = rankedOut.appliedFilters;
        unmetFilters = rankedOut.unmetFilters;
        yearMeta = rankedOut.yearMeta;
      } else {
        const lex = computeLexicalScores(retrievalQuery);
        mode = 'model_advisor';
        source = 'frontier-index';
        const rankedOut = rankCandidates(retrievalQuery, effectiveIntent, null, modelMention, lex);
        matches = rankedOut.ranked;
        appliedFilters = rankedOut.appliedFilters;
        unmetFilters = rankedOut.unmetFilters;
        yearMeta = rankedOut.yearMeta;
      }
    }
  }

  const shownLimit = clampLimit(effectiveIntent.requestedLimit, 3, 5);
  const displayMatches =
    mode === 'model_advisor'
      ? selectDisplayMatches(matches, modelMention, shownLimit, effectiveIntent)
      : [];

  const messages = buildMessages(
    query,
    mode,
    matches,
    effectiveIntent,
    appliedFilters,
    modelMention,
    { yearMeta, unmetFilters, limit: shownLimit, history }
  );
  const compactMatches =
    mode === 'model_advisor'
      ? displayMatches.map((m) => ({
          lab: m.lab,
          model: m.model,
          isFlagship: Boolean(m.isFlagship),
          releaseDate: m.releaseDate || null,
          taskType: m.taskType || inferTaskType(m),
          region: m.region,
          stage: m.stage,
          url: m.url,
          score: m.score ?? null,
          metricLabel: m.metricLabel || null,
          metricValue: m.metricValue || null,
        }))
      : [];

  if (wantsStream) {
    return createAskSseResponse({
      env,
      ctx,
      startedAt,
      corsHeaders,
      isFollowUp,
      edgeCache,
      askCacheKey,
      mode,
      source,
      matches,
      displayMatches,
      compactMatches,
      messages,
      modelMention,
    });
  }

  let answer = '';
  let usedModel = null;
  let finishReason = null;
  try {
    const result = await runChatWithFallback(env, messages);
    answer = result.text;
    usedModel = result.model;
    finishReason = result.finishReason || null;
  } catch {
    const top = mode === 'model_advisor' ? matches[0] : null;
    if (top) {
      answer = `${top.lab}'s ${top.model}: ${top.summary}`;
    } else {
      logAskEvent({
        mode: 'error',
        cache: isFollowUp ? 'BYPASS' : 'MISS',
        exactCount: modelMention.exactMatches.length,
        untrackedCount: modelMention.untrackedMentions.length,
        latencyMs: Date.now() - startedAt,
        llmModel: null,
      });
      return json({ error: 'FRONTIER AI is temporarily unavailable.' }, 502, corsHeaders);
    }
  }

  const topCandidates = displayMatches;
  const topMatch = mode === 'model_advisor' ? detectRecommendedLab(answer, topCandidates) : null;
  const finalMode = topMatch ? mode : mode === 'model_advisor' ? 'off_topic' : mode;
  const shouldCacheJson =
    Boolean(answer) && (mode !== 'model_advisor' || Boolean(topMatch));

  const payload = {
    mode: finalMode,
    answer,
    recommendedLab: topMatch?.lab || null,
    recommendedModel: topMatch?.model || null,
    recommendedStage: topMatch?.stage ?? null,
    recommendedUrl: topMatch?.url || null,
    matches: topMatch ? compactMatches : [],
    source: topMatch ? source : 'frontier-meta',
    lastChecked: LAST_CHECKED,
    ...(finishReason === 'length' ? { truncated: true } : {}),
  };
  const serializedPayload = JSON.stringify(payload);
  let cacheStatus = isFollowUp ? 'BYPASS' : 'MISS';
  if (edgeCache && askCacheKey && shouldCacheJson) {
    cacheStatus = 'STORE';
    const cacheableJson = new Response(serializedPayload, {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': `public, max-age=${ASK_CACHE_TTL_SEC}`,
        'x-frontier-cache': 'HIT',
      },
    });
    const putPromise = edgeCache.put(askCacheKey, cacheableJson).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putPromise);
  }
  logAskEvent({
    mode: finalMode,
    cache: cacheStatus,
    exactCount: modelMention.exactMatches.length,
    untrackedCount: modelMention.untrackedMentions.length,
    latencyMs: Date.now() - startedAt,
    llmModel: usedModel,
  });
  return new Response(serializedPayload, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-frontier-cache': isFollowUp ? 'BYPASS' : 'MISS',
      ...corsHeaders,
    },
  });
}

export { handleAsk };
