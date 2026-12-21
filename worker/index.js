import { MODEL_PROFILES, LAST_CHECKED, buildProfileDocument } from '../src/data/modelProfiles.js';

const DEFAULT_COLLECTION = 'frontier_models';
const DEFAULT_EMBED_MODEL = '@cf/baai/bge-m3';
const DEFAULT_CHAT_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const MAX_QUERY_LENGTH = 400;

const ALLOWED_HOST_SUFFIXES = ['loop.gv.uy', '.workers.dev', 'localhost', '127.0.0.1'];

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

function detectRecommendedLab(answerText, matches) {
  const lower = String(answerText || '').toLowerCase();
  for (const m of matches) {
    if (m.model && lower.includes(m.model.toLowerCase())) {
      return m;
    }
    if (m.lab && lower.includes(m.lab.toLowerCase())) {
      return m;
    }
  }
  return matches[0] || null;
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
    return json({ error: 'Workers AI binding is not configured.' }, 503);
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

  let matches = null;
  let source = 'registry-fallback';

  if (normalizeQdrantUrl(env.QDRANT_URL) && env.QDRANT_API_KEY) {
    try {
      const embedRes = await env.AI.run(env.EMBED_MODEL || DEFAULT_EMBED_MODEL, {
        text: [query],
      });
      const vector = extractEmbeddingVector(embedRes);
      if (vector) {
        const qdrantHits = await searchQdrant(env, vector, 4);
        if (qdrantHits && qdrantHits.length > 0) {
          matches = qdrantHits;
          source = 'qdrant';
        }
      }
    } catch {
      // Fall back gracefully if Qdrant is temporarily unreachable or unseeded
    }
  }

  if (!matches) {
    matches = lexicalFallback(query, 4);
  }

  const contextBlock = matches
    .map(
      (m, i) =>
        `${i + 1}. ${m.lab} — ${m.model} (${m.region}, ${m.license})\n   Strengths: ${m.strengths.join(', ')}\n   Summary: ${m.summary}`
    )
    .join('\n');

  const systemPrompt = [
    'You are FRONTIER Oracle, a concise AI model advisor embedded in the FRONTIER portal.',
    `Registry verified date: ${LAST_CHECKED}.`,
    'Answer strictly based on the provided Frontier model profiles.',
    'Reply in the same language as the user question in 2-3 crisp sentences (under 110 words).',
    'Lead directly with the #1 recommended lab and exact flagship model name, explain why it fits, and optionally mention 1 runner-up.',
    'Do not use markdown tables, bullet lists, or greetings.',
  ].join(' ');

  const chatModel = env.CHAT_MODEL || DEFAULT_CHAT_MODEL;
  const aiResponse = await env.AI.run(chatModel, {
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Retrieved Frontier Flagship Models:\n${contextBlock}\n\nUser Question: ${query}`,
      },
    ],
    max_tokens: 260,
    temperature: 0.3,
  });

  const answer = String(aiResponse?.response || '').trim();
  const topMatch = detectRecommendedLab(answer, matches);

  return json({
    answer: answer || `Top match: ${topMatch?.lab} (${topMatch?.model}).`,
    recommendedLab: topMatch?.lab || null,
    recommendedModel: topMatch?.model || null,
    recommendedStage: topMatch?.stage ?? null,
    recommendedUrl: topMatch?.url || null,
    matches: matches.slice(0, 3).map((m) => ({
      lab: m.lab,
      model: m.model,
      region: m.region,
      stage: m.stage,
      url: m.url,
      score: m.score ?? null,
    })),
    source,
    lastChecked: LAST_CHECKED,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return handleHealth(env);
    }

    if (url.pathname === '/api/sync' && request.method === 'POST') {
      return handleSync(request, env);
    }

    if (url.pathname === '/api/ask') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204 });
      }
      if (request.method === 'POST') {
        return handleAsk(request, env);
      }
      return json({ error: 'Method not allowed' }, 405);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
