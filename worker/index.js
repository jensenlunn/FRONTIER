import { MODEL_PROFILES, LAST_CHECKED, buildProfileDocument } from '../src/data/modelProfiles.js';

const DEFAULT_COLLECTION = 'frontier_models';
const DEFAULT_EMBED_MODEL = '@cf/baai/bge-m3';
const DEFAULT_CHAT_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const FALLBACK_CHAT_MODELS = [
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
];
const MAX_QUERY_LENGTH = 400;
const QDRANT_MIN_TOP_SCORE = 0.54;
const QDRANT_SIGNAL_FLOOR = 0.47;

const ALLOWED_HOST_SUFFIXES = ['loop.gv.uy', '.workers.dev', 'localhost', '127.0.0.1'];

const FRONTIER_SITE_FACTS = [
  'FRONTIER is an interactive 3D portal and daily-verified flagship AI model index.',
  `It curates the latest flagship models (verified ${LAST_CHECKED}) across 10 leading global and Chinese AI labs: OpenAI, Anthropic, DeepMind, xAI, Mistral, DeepSeek, Qwen, Kimi, Zhipu, and MiniMax.`,
  'Hovering any lab name reveals its current flagship model, and the portal also connects to open model hubs (Hugging Face, ModelScope, Ollama, Civitai) and the Briarhold 3D game world under BEYOND.',
  'FRONTIER Oracle is the built-in AI model advisor that helps visitors compare flagship models for specific tasks and jump straight to the matching lab.',
].join(' ');

const SITE_META_REGEX = new RegExp(
  [
    // Chinese site/portal questions
    '(这个|这|本|当前)(网站|站点|网页|页面|项目|门户|平台|系统|工具)',
    '(网站|站点|网页|frontier|oracle).{0,10}(干什么|做什么|干嘛|有什么用|是啥|是什么|怎么用|介绍|用途|功能)',
    '(你是谁|你能干什么|你能做什么|你可以做什么|你怎么用|有什么功能)',
    // English site/portal questions
    '\\bwhat\\s+is\\s+(this\\s+)?(site|website|page|portal|app|project|frontier|oracle)\\b',
    '\\bwhat\\s+(does|can)\\s+(this\\s+)?(site|website|portal|frontier|oracle)\\s+do\\b',
    '\\b(about|explain|describe)\\s+(this\\s+)?(site|website|portal|frontier)\\b',
    '\\bwho\\s+(made|built|created)\\s+(this|frontier)\\b',
    '\\bhow\\s+does\\s+(this|frontier|oracle)\\s+work\\b',
    '\\bbriarhold\\b',
  ].join('|'),
  'i'
);

const AI_DOMAIN_REGEX = new RegExp(
  [
    // Lab & model names
    '\\b(openai|gpt|anthropic|claude|deepmind|gemini|xai|grok|mistral|deepseek|qwen|kimi|moonshot|zhipu|glm|minimax|llama|hugging\\s*face|modelscope|ollama|civitai)\\b',
    // English AI / task keywords
    '\\b(model|models|llm|llms|ai|agent|agents|agentic|coding|code|coder|programming|software|frontend|backend|webgl|three\\.?js|3d|game\\s*dev|vision|multimodal|context|window|token|tokens|open[-\\s]?weight|open[-\\s]?source|self[-\\s]?host|local|reasoning|math|science|research|benchmark|flagship|api|cost|cheap|fast|latency|video|audio|image|translation|writing|summarize|compare|recommend|best|strongest|top)\\b',
    // Chinese AI / task keywords
    '(模型|大模型|旗舰|实验室|开源|闭源|本地部署|私有化|推理|深度思考|写代码|代码|编程|开发|前端|后端|软件工程|长程|智能体|代理|上下文|多模态|视觉|识图|视频|音频|语音|写作|翻译|总结|数学|科研|科学|金融|性价比|便宜|速度快|推荐|对比|比较|最强|最好|哪个强|哪个好|用哪个|选哪个|适合|通义|千问|智谱|月之暗面|深度求索)',
  ].join('|'),
  'i'
);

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

function isAllowedOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const { hostname } = new URL(origin);
    return ALLOWED_HOST_SUFFIXES.some(
      (suffix) => hostname === suffix || hostname.endsWith(suffix)
    );
  } catch {
    return false;
  }
}

function normalizeQdrantUrl(raw) {
  return String(raw || '').trim().replace(/\/+$/, '');
}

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

function extractChatText(aiResponse) {
  if (!aiResponse) return '';
  if (typeof aiResponse === 'string') return aiResponse.trim();
  if (typeof aiResponse.response === 'string') return aiResponse.response.trim();
  const choiceContent = aiResponse.choices?.[0]?.message?.content;
  if (typeof choiceContent === 'string') return choiceContent.trim();
  return '';
}

function extractDeltaText(parsed) {
  if (!parsed || typeof parsed !== 'object') return '';
  if (typeof parsed.response === 'string') return parsed.response;
  const delta = parsed.choices?.[0]?.delta?.content;
  if (typeof delta === 'string') return delta;
  return '';
}

function sanitizeOutputText(text) {
  return String(text || '')
    .replace(/^\s*#+\s*\d*\.?\s*/u, '')
    .replace(/\*\*/g, '')
    .trim();
}

function classifyPreIntent(query) {
  const q = String(query || '').trim();
  const isSiteMeta = SITE_META_REGEX.test(q);
  const hasAiDomain = AI_DOMAIN_REGEX.test(q);

  if (isSiteMeta && !hasAiDomain) {
    return { mode: 'site_info', hasAiDomain: false };
  }
  if (isSiteMeta && /(这个|这|本)(网站|站点|网页|页面)|what\s+is\s+(this\s+)?(site|website|page|portal|frontier)/i.test(q)) {
    return { mode: 'site_info', hasAiDomain };
  }
  return { mode: 'check_rag', hasAiDomain };
}

async function embedTexts(env, texts) {
  const model = env.EMBED_MODEL || DEFAULT_EMBED_MODEL;
  const result = await env.AI.run(model, { text: texts });
  if (result && Array.isArray(result.data)) {
    return result.data;
  }
  throw new Error('Workers AI embedding response missing vector data');
}

async function qdrantFetch(env, path, options = {}) {
  const baseUrl = normalizeQdrantUrl(env.QDRANT_URL);
  const apiKey = String(env.QDRANT_API_KEY || '').trim();
  if (!baseUrl || !apiKey) {
    return null;
  }

  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      'api-key': apiKey,
      ...(options.headers || {}),
    },
  });
}

async function searchQdrant(env, vector, limit = 4) {
  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const res = await qdrantFetch(env, `/collections/${encodeURIComponent(collection)}/points/search`, {
    method: 'POST',
    body: JSON.stringify({
      vector,
      limit,
      with_payload: true,
    }),
  });

  if (!res || !res.ok) {
    return null;
  }

  const body = await res.json();
  if (!body || !Array.isArray(body.result) || body.result.length === 0) {
    return null;
  }

  return body.result.map((hit) => ({
    score: typeof hit.score === 'number' ? Number(hit.score.toFixed(4)) : null,
    lab: hit.payload?.lab || '',
    model: hit.payload?.model || '',
    region: hit.payload?.region || '',
    stage: hit.payload?.stage ?? 1,
    url: hit.payload?.url || '',
    license: hit.payload?.license || '',
    strengths: Array.isArray(hit.payload?.strengths) ? hit.payload.strengths : [],
    summary: hit.payload?.summary || '',
  }));
}

function lexicalFallback(query, limit = 4) {
  const q = query.toLowerCase();
  const scored = MODEL_PROFILES.map((p) => {
    const haystack = `${p.lab} ${p.model} ${p.region} ${p.license} ${p.strengths.join(' ')} ${p.summary}`.toLowerCase();
    let score = 0;
    for (const token of q.split(/[\s,，。/?？!！;；]+/).filter(Boolean)) {
      if (haystack.includes(token)) score += 1;
    }
    return { ...p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ id, ...rest }) => rest);
}

/**
 * Pick the lab/model mentioned EARLIEST in the generated answer so the
 * primary recommendation (not a runner-up mentioned later) drives the MORPH action.
 * Returns null if the answer did not actually recommend any lab/model.
 */
function detectRecommendedLab(answerText, matches) {
  if (!Array.isArray(matches) || matches.length === 0) return null;
  const lower = String(answerText || '').toLowerCase();
  let best = null;
  let earliestIdx = Infinity;

  for (const m of matches) {
    const modelIdx = m.model ? lower.indexOf(m.model.toLowerCase()) : -1;
    const labIdx = m.lab ? lower.indexOf(m.lab.toLowerCase()) : -1;
    const candidates = [modelIdx, labIdx].filter((i) => i !== -1);
    if (!candidates.length) continue;

    const firstIdx = Math.min(...candidates);
    if (firstIdx < earliestIdx) {
      earliestIdx = firstIdx;
      best = m;
    }
  }

  return best;
}

function buildMessages(query, mode, matches) {
  if (mode === 'site_info') {
    const systemPrompt = [
      'You are FRONTIER Oracle, the built-in semantic guide for the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      'Answer the user question about this website directly, accurately, and concisely in 2 to 3 crisp sentences (under 90 words) in the exact same language as the user question.',
      'Do NOT recommend a specific AI model unless the user asked for one.',
      'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
      'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists.',
    ].join(' ');

    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: query },
    ];
  }

  if (mode === 'off_topic') {
    const systemPrompt = [
      'You are FRONTIER Oracle, a specialized semantic model advisor embedded in the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      'The user asked a question that appears unrelated to comparing or choosing flagship AI models.',
      'Politely and concisely clarify in 1 to 2 crisp sentences (under 65 words), in the exact same language as the user question, that FRONTIER Oracle specializes in comparing and recommending flagship AI models tracked on this portal, and invite them to ask about a task such as coding, long-horizon agents, 3D/WebGL, open-weight deployment, or long-context reasoning.',
      'Do NOT recommend any specific AI lab or model name.',
      'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
      'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists.',
    ].join(' ');

    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: query },
    ];
  }

  const contextBlock = matches
    .map(
      (m, i) =>
        `${i + 1}. ${m.lab} — ${m.model} (${m.region}, ${m.license})\n   Strengths: ${m.strengths.join(', ')}\n   Summary: ${m.summary}`
    )
    .join('\n');

  const systemPrompt = [
    'You are FRONTIER Oracle, a concise editorial AI model advisor embedded in the FRONTIER portal.',
    `Portal Facts: ${FRONTIER_SITE_FACTS}`,
    `Registry verified date: ${LAST_CHECKED}.`,
    'Reply in the exact same language as the user question in 2 to 3 crisp sentences (under 100 words).',
    'If the user asks about the FRONTIER website itself, answer using Portal Facts and do not recommend a model.',
    'If the user question is unrelated to AI models, labs, or technical/creative tasks (such as weather, cooking, sports, or random small talk), politely explain that FRONTIER Oracle focuses on flagship AI model selection and do NOT force a model recommendation.',
    'Otherwise, answer strictly using the retrieved Frontier flagship profiles: start immediately with the top recommended lab and exact flagship model name, explain why it fits, and optionally note one runner-up.',
    'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
    'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, numbered lists, or greetings.',
  ].join(' ');

  return [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `Retrieved Frontier Flagship Models:\n${contextBlock}\n\nUser Question: ${query}`,
    },
  ];
}

function getCandidateModels(env) {
  const preferred = env.CHAT_MODEL || DEFAULT_CHAT_MODEL;
  return [preferred, ...FALLBACK_CHAT_MODELS.filter((m) => m !== preferred)];
}

async function runChatWithFallback(env, messages) {
  const candidates = getCandidateModels(env);
  let lastError = null;

  for (const model of candidates) {
    try {
      const res = await env.AI.run(model, {
        messages,
        max_tokens: 260,
        temperature: 0.25,
      });
      const text = sanitizeOutputText(extractChatText(res));
      if (text) {
        return { text, model };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All Workers AI chat models failed');
}

async function openChatStreamWithFallback(env, messages) {
  const candidates = getCandidateModels(env);
  let lastError = null;

  for (const model of candidates) {
    try {
      const stream = await env.AI.run(model, {
        messages,
        max_tokens: 260,
        temperature: 0.25,
        stream: true,
      });
      if (stream && typeof stream.getReader === 'function') {
        return { stream, model };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All Workers AI streaming models failed');
}

async function handleHealth(env) {
  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const qdrantConfigured = Boolean(normalizeQdrantUrl(env.QDRANT_URL) && env.QDRANT_API_KEY);
  let qdrantReachable = false;
  let pointsCount = null;

  if (qdrantConfigured) {
    try {
      const res = await qdrantFetch(env, `/collections/${encodeURIComponent(collection)}`, {
        method: 'GET',
      });
      if (res && res.ok) {
        const data = await res.json();
        qdrantReachable = true;
        pointsCount = data?.result?.points_count ?? null;
      }
    } catch {
      qdrantReachable = false;
    }
  }

  return json({
    ok: true,
    collection,
    lastChecked: LAST_CHECKED,
    aiConfigured: Boolean(env.AI),
    chatModel: env.CHAT_MODEL || DEFAULT_CHAT_MODEL,
    qdrantConfigured,
    qdrantReachable,
    pointsCount,
  });
}

async function handleSync(request, env) {
  const secret = String(env.SYNC_SECRET || '').trim();
  if (!secret) {
    return json({ error: 'SYNC_SECRET is not configured on this Worker.' }, 503);
  }

  const auth = request.headers.get('authorization') || '';
  if (auth !== `Bearer ${secret}`) {
    return json({ error: 'Unauthorized' }, 401);
  }

  if (!env.AI) {
    return json({ error: 'Workers AI binding (AI) is not configured.' }, 503);
  }
  if (!normalizeQdrantUrl(env.QDRANT_URL) || !env.QDRANT_API_KEY) {
    return json({ error: 'QDRANT_URL or QDRANT_API_KEY secret is missing.' }, 503);
  }

  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const documents = MODEL_PROFILES.map(buildProfileDocument);
  const vectors = await embedTexts(env, documents);
  const vectorSize = vectors[0]?.length;

  if (!vectorSize) {
    return json({ error: 'Failed to generate embeddings.' }, 500);
  }

  const checkRes = await qdrantFetch(env, `/collections/${encodeURIComponent(collection)}`, {
    method: 'GET',
  });

  if (!checkRes || checkRes.status === 404) {
    const createRes = await qdrantFetch(env, `/collections/${encodeURIComponent(collection)}`, {
      method: 'PUT',
      body: JSON.stringify({
        vectors: {
          size: vectorSize,
          distance: 'Cosine',
        },
      }),
    });
    if (!createRes || !createRes.ok) {
      const detail = createRes ? await createRes.text() : 'no response';
      return json({ error: 'Failed to create Qdrant collection', detail }, 502);
    }
  }

  const points = MODEL_PROFILES.map((profile, idx) => ({
    id: profile.id,
    vector: vectors[idx],
    payload: {
      lab: profile.lab,
      model: profile.model,
      region: profile.region,
      stage: profile.stage,
      url: profile.url,
      license: profile.license,
      strengths: profile.strengths,
      summary: profile.summary,
      lastChecked: profile.lastChecked,
    },
  }));

  const upsertRes = await qdrantFetch(
    env,
    `/collections/${encodeURIComponent(collection)}/points?wait=true`,
    {
      method: 'PUT',
      body: JSON.stringify({ points }),
    }
  );

  if (!upsertRes || !upsertRes.ok) {
    const detail = upsertRes ? await upsertRes.text() : 'no response';
    return json({ error: 'Failed to upsert points into Qdrant', detail }, 502);
  }

  return json({
    ok: true,
    collection,
    indexed: points.length,
    vectorSize,
    lastChecked: LAST_CHECKED,
  });
}

async function handleAsk(request, env) {
  if (!isAllowedOrigin(request)) {
    return json({ error: 'Forbidden origin' }, 403);
  }

  if (!env.AI) {
    return json({ error: 'Oracle service is temporarily unavailable.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const query = String(body?.query || '').trim();
  if (!query) {
    return json({ error: 'Query is required' }, 400);
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return json({ error: `Query exceeds ${MAX_QUERY_LENGTH} characters` }, 400);
  }

  const wantsStream =
    body?.stream === true ||
    (request.headers.get('accept') || '').includes('text/event-stream');

  const preIntent = classifyPreIntent(query);
  let mode = preIntent.mode;
  let matches = [];
  let source = 'frontier-meta';

  if (mode === 'check_rag') {
    let qdrantHits = null;

    if (normalizeQdrantUrl(env.QDRANT_URL) && env.QDRANT_API_KEY) {
      try {
        const embedRes = await env.AI.run(env.EMBED_MODEL || DEFAULT_EMBED_MODEL, {
          text: [query],
        });
        const vector = extractEmbeddingVector(embedRes);
        if (vector) {
          qdrantHits = await searchQdrant(env, vector, 4);
        }
      } catch {
        // Fall back gracefully if Qdrant is temporarily unreachable
      }
    }

    if (qdrantHits && qdrantHits.length > 0) {
      const topScore = typeof qdrantHits[0].score === 'number' ? qdrantHits[0].score : 0;
      if (!preIntent.hasAiDomain && topScore < QDRANT_MIN_TOP_SCORE) {
        mode = 'off_topic';
        source = 'frontier-guard';
        matches = [];
      } else {
        mode = 'model_advisor';
        source = 'frontier-index';
        matches = qdrantHits;
      }
    } else {
      const lexHits = lexicalFallback(query, 4);
      const bestLex = lexHits[0]?.score || 0;
      if (!preIntent.hasAiDomain && bestLex === 0) {
        mode = 'off_topic';
        source = 'frontier-guard';
        matches = [];
      } else {
        mode = 'model_advisor';
        source = 'frontier-index';
        matches = lexHits;
      }
    }
  }

  const messages = buildMessages(query, mode, matches);
  const compactMatches =
    mode === 'model_advisor'
      ? matches
          .filter((m, idx) => idx === 0 || m.score === null || m.score > 1 || m.score >= QDRANT_SIGNAL_FLOOR)
          .slice(0, 3)
          .map((m) => ({
            lab: m.lab,
            model: m.model,
            region: m.region,
            stage: m.stage,
            url: m.url,
            score: m.score ?? null,
          }))
      : [];

  if (wantsStream) {
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const sseStream = new ReadableStream({
      async start(controller) {
        const sendEvent = (eventName, payload) => {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
          );
        };

        try {
          sendEvent('meta', {
            mode,
            source,
            matches: compactMatches,
            lastChecked: LAST_CHECKED,
          });

          const { stream: aiStream, model: usedModel } = await openChatStreamWithFallback(
            env,
            messages
          );

          const reader = aiStream.getReader();
          let buffer = '';
          let fullText = '';
          let leadingCleaned = false;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const payloadStr = line.slice(5).trim();
              if (!payloadStr || payloadStr === '[DONE]') continue;

              let parsed;
              try {
                parsed = JSON.parse(payloadStr);
              } catch {
                continue;
              }

              let delta = extractDeltaText(parsed);
              if (!delta) continue;

              delta = delta.replace(/\*\*/g, '');
              if (!leadingCleaned) {
                delta = delta.replace(/^\s*#+\s*\d*\.?\s*/u, '');
                if (delta.trim().length > 0) leadingCleaned = true;
              }

              if (delta) {
                fullText += delta;
                sendEvent('delta', { text: delta });
              }
            }
          }

          const cleanFinal = sanitizeOutputText(fullText);
          const topMatch = mode === 'model_advisor' ? detectRecommendedLab(cleanFinal, matches) : null;
          const finalMatches = topMatch ? compactMatches : [];

          sendEvent('done', {
            mode: topMatch ? mode : mode === 'model_advisor' ? 'off_topic' : mode,
            answer: cleanFinal,
            recommendedLab: topMatch?.lab || null,
            recommendedModel: topMatch?.model || null,
            recommendedStage: topMatch?.stage ?? null,
            recommendedUrl: topMatch?.url || null,
            matches: finalMatches,
            source: topMatch ? source : 'frontier-meta',
            lastChecked: LAST_CHECKED,
          });
        } catch (err) {
          const fallbackText =
            mode === 'model_advisor' && matches[0]
              ? `${matches[0].lab}'s ${matches[0].model} is the closest match: ${matches[0].summary}`
              : 'Oracle is temporarily unavailable. Please try again in a moment.';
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
          controller.close();
        }
      },
    });

    return new Response(sseStream, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
      },
    });
  }

  let answer = '';
  let usedModel = null;

  try {
    const result = await runChatWithFallback(env, messages);
    answer = result.text;
    usedModel = result.model;
  } catch (err) {
    const top = mode === 'model_advisor' ? matches[0] : null;
    if (top) {
      answer = `${top.lab}'s ${top.model}: ${top.summary}`;
    } else {
      return json({ error: 'Oracle is temporarily unavailable.' }, 502);
    }
  }

  const topMatch = mode === 'model_advisor' ? detectRecommendedLab(answer, matches) : null;

  return json({
    mode: topMatch ? mode : mode === 'model_advisor' ? 'off_topic' : mode,
    answer,
    recommendedLab: topMatch?.lab || null,
    recommendedModel: topMatch?.model || null,
    recommendedStage: topMatch?.stage ?? null,
    recommendedUrl: topMatch?.url || null,
    matches: topMatch ? compactMatches : [],
    source: topMatch ? source : 'frontier-meta',
    lastChecked: LAST_CHECKED,
  });
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);

      if (url.pathname === '/api/health' && request.method === 'GET') {
        return await handleHealth(env);
      }

      if (url.pathname === '/api/sync' && request.method === 'POST') {
        return await handleSync(request, env);
      }

      if (url.pathname === '/api/ask') {
        if (request.method === 'OPTIONS') {
          return new Response(null, { status: 204 });
        }
        if (request.method === 'POST') {
          return await handleAsk(request, env);
        }
        return json({ error: 'Method not allowed' }, 405);
      }

      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }

      return new Response('Not Found', { status: 404 });
    } catch (err) {
      return json(
        {
          error: 'Service temporarily unavailable',
        },
        500
      );
    }
  },
};
