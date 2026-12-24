import { LAST_CHECKED } from '../src/data/modelProfiles.js';
import {
  SHARED_TEXT_ENCODER,
  ASK_CACHE_TTL_SEC,
  AI_STREAM_IDLE_TIMEOUT_MS,
} from './config.js';
import { withTimeout, logAskEvent } from './httpSecurity.js';
import { detectRecommendedLab } from './matching.js';
import { sanitizeOutputText } from './prompting.js';
import {
  extractChatText,
  openChatStreamWithFallback,
} from './aiClient.js';

function createAskSseResponse({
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
}) {
  const encoder = SHARED_TEXT_ENCODER;
  const decoder = new TextDecoder();
  const cachedFrames = askCacheKey ? [] : null;
  let activeReader = null;
  let streamClosed = false;
  let usedModel = null;

  const sseStream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event, payload) => {
        if (streamClosed) return;
        const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
        if (cachedFrames) cachedFrames.push(frame);
        try {
          controller.enqueue(encoder.encode(frame));
        } catch {
          streamClosed = true;
        }
      };

      let cacheStatus = isFollowUp ? 'BYPASS' : 'MISS';
      let finalMode = mode;

      try {
        sendEvent('meta', {
          mode,
          source,
          matches: compactMatches,
          lastChecked: LAST_CHECKED,
        });

        const { reader, firstChunk, model } = await openChatStreamWithFallback(
          env,
          messages,
          () => streamClosed
        );
        if (streamClosed) {
          reader.cancel().catch(() => {});
          return;
        }
        activeReader = reader;
        usedModel = model;
        let buffer = '';
        let fullText = '';
        let finishReason = null;
        let nextRead = firstChunk;

        while (!streamClosed) {
          let readResult;
          if (nextRead) {
            readResult = nextRead;
            nextRead = null;
          } else {
            const readPromise = activeReader.read();
            readPromise.catch(() => {});
            try {
              readResult = await withTimeout(
                readPromise,
                AI_STREAM_IDLE_TIMEOUT_MS,
                `AI stream read (${usedModel || 'unknown'})`
              );
            } catch (err) {
              if (activeReader) {
                activeReader.cancel().catch(() => {});
                activeReader = null;
              }
              throw err;
            }
          }
          const { done, value } = readResult;
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const raw = trimmed.slice(5).trim();
            if (!raw || raw === '[DONE]') continue;

            try {
              const parsed = JSON.parse(raw);
              const fr = parsed?.choices?.[0]?.finish_reason ?? parsed?.finish_reason;
              if (fr) finishReason = fr;
              const chunk = extractChatText(parsed);
              if (chunk) {
                fullText += chunk;
                sendEvent('delta', { text: chunk });
              }
            } catch {
              // Ignore partial/non-JSON SSE frames
            }
          }
        }

        buffer += decoder.decode();
        const trailing = buffer.trim();
        if (trailing.startsWith('data:')) {
          const raw = trailing.slice(5).trim();
          if (raw && raw !== '[DONE]') {
            try {
              const parsed = JSON.parse(raw);
              const fr = parsed?.choices?.[0]?.finish_reason ?? parsed?.finish_reason;
              if (fr) finishReason = fr;
              const chunk = extractChatText(parsed);
              if (chunk) {
                fullText += chunk;
                sendEvent('delta', { text: chunk });
              }
            } catch {
              // Ignore incomplete trailing SSE frame
            }
          }
        }

        const cleanFinal = sanitizeOutputText(fullText);
        const topCandidates = displayMatches;
        const topMatch =
          mode === 'model_advisor' ? detectRecommendedLab(cleanFinal, topCandidates) : null;
        finalMode = topMatch ? mode : mode === 'model_advisor' ? 'off_topic' : mode;
        const finalMatches = topMatch ? compactMatches : [];
        const shouldCache =
          Boolean(cleanFinal) && (mode !== 'model_advisor' || Boolean(topMatch));

        sendEvent('done', {
          mode: finalMode,
          answer: cleanFinal,
          recommendedLab: topMatch?.lab || null,
          recommendedModel: topMatch?.model || null,
          recommendedStage: topMatch?.stage ?? null,
          recommendedUrl: topMatch?.url || null,
          matches: finalMatches,
          source: topMatch ? source : 'frontier-meta',
          lastChecked: LAST_CHECKED,
          ...(finishReason === 'length' ? { truncated: true } : {}),
        });

        if (!streamClosed && edgeCache && askCacheKey && cachedFrames && shouldCache) {
          cacheStatus = 'STORE';
          const cacheableSse = new Response(cachedFrames.join(''), {
            status: 200,
            headers: {
              'content-type': 'text/event-stream; charset=utf-8',
              'cache-control': `public, max-age=${ASK_CACHE_TTL_SEC}`,
              'x-frontier-cache': 'HIT',
            },
          });
          const putPromise = edgeCache.put(askCacheKey, cacheableSse).catch(() => {});
          if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putPromise);
        }
      } catch {
        if (streamClosed) return;
        const fallbackText =
          mode === 'model_advisor' && matches[0]
            ? `${matches[0].lab}'s ${matches[0].model} leads this query: ${matches[0].summary}`
            : 'FRONTIER AI is temporarily unavailable. Please try again in a moment.';
        const top = mode === 'model_advisor' ? matches[0] || null : null;
        sendEvent('delta', { text: fallbackText });
        sendEvent('done', {
          mode,
          answer: fallbackText,
          recommendedLab: top?.lab || null,
          recommendedModel: top?.model || null,
          recommendedStage: top?.stage ?? null,
          recommendedUrl: top?.url || null,
          matches: top ? compactMatches : [],
          source,
          lastChecked: LAST_CHECKED,
        });
      } finally {
        if (activeReader) {
          activeReader.cancel().catch(() => {});
          activeReader = null;
        }
        logAskEvent({
          mode: finalMode,
          cache: cacheStatus,
          exactCount: modelMention.exactMatches.length,
          untrackedCount: modelMention.untrackedMentions.length,
          latencyMs: Date.now() - startedAt,
          llmModel: usedModel,
        });
        if (!streamClosed) {
          streamClosed = true;
          try {
            controller.close();
          } catch {
            // ignore if already cancelled
          }
        }
      }
    },
    cancel() {
      streamClosed = true;
      if (activeReader) {
        activeReader.cancel().catch(() => {});
        activeReader = null;
      }
    },
  });

  return new Response(sseStream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-frontier-cache': isFollowUp ? 'BYPASS' : 'MISS',
      ...corsHeaders,
    },
  });
}

export { createAskSseResponse };
