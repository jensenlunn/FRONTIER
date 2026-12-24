import {
  DEFAULT_EMBED_MODEL,
  DEFAULT_CHAT_MODEL,
  FALLBACK_CHAT_MODELS,
  AI_CALL_TIMEOUT_MS,
  AI_TOTAL_DEADLINE_MS,
  EMBED_BATCH_SIZE,
} from './config.js';
import { withTimeout } from './httpSecurity.js';
import { sanitizeOutputText } from './prompting.js';

function extractEmbeddingVector(aiResult) {
  if (!aiResult) return null;
  if (Array.isArray(aiResult.data) && Array.isArray(aiResult.data[0])) {
    return aiResult.data[0];
  }
  if (Array.isArray(aiResult) && Array.isArray(aiResult[0])) {
    return aiResult[0];
  }
  return null;
}

function extractChatText(aiResult) {
  if (!aiResult) return '';
  if (typeof aiResult === 'string') return aiResult;
  if (typeof aiResult.response === 'string') return aiResult.response;
  const choice = aiResult.choices?.[0];
  if (typeof choice?.message?.content === 'string') return choice.message.content;
  if (typeof choice?.delta?.content === 'string') return choice.delta.content;
  return '';
}

async function embedTexts(env, texts) {
  const model = env.EMBED_MODEL || DEFAULT_EMBED_MODEL;
  const allVectors = [];

  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const result = await env.AI.run(model, { text: batch });
    if (!result || !Array.isArray(result.data)) {
      throw new Error('Embedding response missing vector data');
    }
    allVectors.push(...result.data);
  }

  return allVectors;
}

function getChatModels(env) {
  const configured = String(env.CHAT_MODEL || '').trim() || DEFAULT_CHAT_MODEL;
  return Array.from(new Set([configured, ...FALLBACK_CHAT_MODELS]));
}

function buildChatRunInput(model, messages, stream = false) {
  const input = {
    messages,
    max_tokens: 896,
    temperature: 0,
  };
  if (stream) {
    input.stream = true;
  }
  if (String(model).includes('glm-4.7')) {
    input.chat_template_kwargs = { enable_thinking: false };
  }
  return input;
}

async function runChatWithFallback(env, messages) {
  const startedAt = Date.now();
  const totalDeadline = startedAt + AI_TOTAL_DEADLINE_MS;
  let lastError = null;
  for (const model of getChatModels(env)) {
    const remainingMs = totalDeadline - Date.now();
    if (remainingMs <= 0) {
      lastError = lastError || new Error(`AI total deadline (${AI_TOTAL_DEADLINE_MS}ms) exhausted`);
      break;
    }
    const controller = new AbortController();
    try {
      // Workers AI may ignore unknown 3rd arg or honor signal in newer runtimes; always swallow late rejections.
      const aiPromise = Promise.resolve().then(() =>
        env.AI.run(model, buildChatRunInput(model, messages, false), { signal: controller.signal })
      );
      aiPromise.catch(() => {});
      const res = await withTimeout(
        aiPromise,
        Math.min(AI_CALL_TIMEOUT_MS, remainingMs),
        `AI.run (${model})`,
        controller
      );
      const text = sanitizeOutputText(extractChatText(res));
      const finishReason = res?.choices?.[0]?.finish_reason ?? res?.finish_reason ?? null;
      if (text) {
        return { text, model, finishReason };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Chat models failed');
}

async function openChatStreamWithFallback(env, messages, isCancelled = () => false) {
  const startedAt = Date.now();
  const totalDeadline = startedAt + AI_TOTAL_DEADLINE_MS;
  let lastError = null;
  for (const model of getChatModels(env)) {
    if (isCancelled()) break;
    const remainingBeforeOpen = totalDeadline - Date.now();
    if (remainingBeforeOpen <= 0) {
      lastError =
        lastError || new Error(`AI stream total deadline (${AI_TOTAL_DEADLINE_MS}ms) exhausted`);
      break;
    }
    let reader = null;
    let timedOut = false;
    const controller = new AbortController();
    try {
      // Workers AI may ignore unknown 3rd arg or honor signal in newer runtimes; cancel late streams if timed out or disconnected.
      const streamPromise = Promise.resolve().then(() =>
        env.AI.run(model, buildChatRunInput(model, messages, true), { signal: controller.signal })
      );
      streamPromise
        .then((lateStream) => {
          if ((!timedOut && !isCancelled()) || !lateStream) return;
          if (typeof lateStream.cancel === 'function') {
            lateStream.cancel().catch(() => {});
          } else if (typeof lateStream.getReader === 'function') {
            lateStream.getReader().cancel().catch(() => {});
          }
        })
        .catch(() => {});

      const stream = await withTimeout(
        streamPromise,
        Math.min(AI_CALL_TIMEOUT_MS, remainingBeforeOpen),
        `AI stream (${model})`,
        controller
      );
      if (isCancelled()) {
        if (stream && typeof stream.cancel === 'function') stream.cancel().catch(() => {});
        break;
      }
      if (!stream || typeof stream.getReader !== 'function') {
        continue;
      }
      const remainingBeforeRead = totalDeadline - Date.now();
      if (remainingBeforeRead <= 0) {
        if (typeof stream.cancel === 'function') stream.cancel().catch(() => {});
        lastError =
          lastError || new Error(`AI stream total deadline (${AI_TOTAL_DEADLINE_MS}ms) exhausted`);
        break;
      }
      reader = stream.getReader();
      if (isCancelled()) {
        reader.cancel().catch(() => {});
        break;
      }
      const readPromise = reader.read();
      readPromise.catch(() => {});
      const firstChunk = await withTimeout(
        readPromise,
        Math.min(AI_CALL_TIMEOUT_MS, remainingBeforeRead),
        `AI stream first chunk (${model})`,
        controller
      );
      if (isCancelled()) {
        reader.cancel().catch(() => {});
        break;
      }
      if (firstChunk.done || !firstChunk.value || firstChunk.value.byteLength === 0) {
        reader.cancel().catch(() => {});
        lastError = new Error(`AI stream (${model}) returned empty body`);
        continue;
      }
      return { reader, firstChunk, model };
    } catch (err) {
      timedOut = true;
      if (reader) reader.cancel().catch(() => {});
      lastError = err;
      if (isCancelled()) break;
    }
  }

  throw lastError || new Error(isCancelled() ? 'Client disconnected' : 'Streaming models failed');
}

export {
  extractEmbeddingVector,
  extractChatText,
  embedTexts,
  getChatModels,
  buildChatRunInput,
  runChatWithFallback,
  openChatStreamWithFallback,
};
