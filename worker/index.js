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

const ALLOWED_EXACT_HOSTS = new Set(['loop.gv.uy', 'localhost', '127.0.0.1']);
const ALLOWED_DOMAIN_SUFFIXES = ['.loop.gv.uy'];
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const rateLimitBuckets = new Map();

const FRONTIER_SITE_FACTS = [
  'FRONTIER is an interactive 3D portal and daily-verified flagship AI model index.',
  `It curates the latest flagship models and multi-dimensional benchmark evaluations (verified ${LAST_CHECKED}) across 10 leading global and Chinese AI labs: OpenAI, Anthropic, DeepMind, xAI, Mistral, DeepSeek, Qwen, Kimi, Zhipu, and MiniMax.`,
  'Hovering any lab name reveals its current flagship model, and the portal also connects to open model hubs (Hugging Face, ModelScope, Ollama, Civitai) and the Briarhold 3D game world under BEYOND.',
  'FRONTIER AI is the built-in AI model advisor that compares flagship models across verified capability dimensions and jumps straight to the matching lab.',
].join(' ');

const SITE_META_REGEX = new RegExp(
  [
    '(这个|这|本|当前)(网站|站点|网页|页面|项目|门户|平台|系统|工具)',
    '(网站|站点|网页|frontier|oracle).{0,10}(干什么|做什么|干嘛|有什么用|是啥|是什么|怎么用|介绍|用途|功能)',
    '(你是谁|你能干什么|你能做什么|你可以做什么|你怎么用|有什么功能)',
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
    '\\b(openai|gpt|anthropic|claude|deepmind|gemini|xai|grok|mistral|deepseek|qwen|kimi|moonshot|zhipu|glm|minimax|llama|hugging\\s*face|modelscope|ollama|civitai)\\b',
    '\\b(model|models|llm|llms|ai|agent|agents|agentic|coding|code|coder|programming|software|frontend|backend|webgl|three\\.?js|3d|game\\s*dev|vision|multimodal|context|window|token|tokens|open[-\\s]?weight|open[-\\s]?source|self[-\\s]?host|local|reasoning|math|science|research|benchmark|leaderboard|elo|flagship|api|cost|cheap|cheapest|budget|value|fast|fastest|speed|latency|video|audio|image|translation|writing|creative|summarize|compare|recommend|best|strongest|top)\\b',
    '(模型|大模型|旗舰|实验室|开源|闭源|本地部署|私有化|推理|深度思考|写代码|代码|编程|开发|前端|后端|软件工程|长程|智能体|代理|上下文|长文本|多模态|视觉|识图|视频|音频|语音|写作|文案|创意|翻译|中文|总结|数学|科研|科学|金融|性价比|便宜|省钱|价格|速度快|最快|延迟|榜单|跑分|评分|推荐|对比|比较|最强|最好|哪个强|哪个好|用哪个|选哪个|适合|通义|千问|智谱|月之暗面|深度求索)',
  ].join('|'),
  'i'
);

const DIMENSION_RULES = [
  {
    key: 'coding',
    label: 'CODING',
    regex: /\b(coding|code|coder|programming|software|engineer|engineering|frontend|backend|webgl|three\.?js|3d|shader|game\s*dev|debug|refactor|typescript|python|rust)\b|(写代码|代码|编程|程序|软件工程|开发|前端|后端|重构|调试|着色器)/i,
  },
  {
    key: 'agents',
    label: 'AGENTS',
    regex: /\b(agent|agents|agentic|long[- ]?horizon|autonomous|computer\s*use|tool\s*call|workflow|workflows|automation)\b|(智能体|代理|长程|自主|工具调用|工作流|自动化)/i,
  },
  {
    key: 'reasoning',
    label: 'REASON',
    regex: /\b(reasoning|reason|think|thinking|logic|science|scientific|research|phd|gpqa|analysis|complex)\b|(推理|深度思考|逻辑|科研|科学|研究|复杂分析)/i,
  },
  {
    key: 'math',
    label: 'MATH',
    regex: /\b(math|mathematics|calculus|algebra|finance|financial|quant|quantitative|proof)\b|(数学|微积分|代数|证明|金融|量化)/i,
  },
  {
    key: 'vision',
    label: 'VISION',
    regex: /\b(vision|visual|image|images|photo|multimodal|video|audio|ocr|screenshot|diagram|design)\b|(视觉|识图|图片|图像|多模态|视频|音频|语音|截图|设计)/i,
  },
  {
    key: 'longContext',
    label: 'CTX',
    regex: /\b(long[- ]?context|context\s*window|1m|million\s*token|large\s*document|book|codebase)\b|(长上下文|长文本|百万|100万|大文档|整库)/i,
  },
  {
    key: 'chinese',
    label: 'ZH',
    regex: /\b(chinese|mandarin|bilingual|translation|translate)\b|(中文|汉语|双语|翻译|润色)/i,
  },
  {
    key: 'creative',
    label: 'WRITE',
    regex: /\b(creative|writing|story|essay|copywriting|blog|novel|marketing)\b|(写作|文案|创意|故事|小说|文章)/i,
  },
  {
    key: 'speed',
    label: 'SPEED',
    regex: /\b(fast|fastest|speed|throughput|low[- ]?latency|realtime|real[- ]?time|quick|tok\/s|tps)\b|(速度|最快|快|低延迟|实时|吞吐)/i,
  },
  {
    key: 'value',
    label: 'VALUE',
    regex: /\b(cheap|cheapest|cost|budget|affordable|value|economical|inexpensive|price|pricing|cost[- ]?effective)\b|(便宜|最便宜|性价比|省钱|低成本|价格|实惠|划算)/i,
  },
];

const RANKING_INTENT_REGEX = /\b(best|strongest|top|fastest|cheapest|highest|rank|ranking|leaderboard|benchmark|compare|vs|versus)\b|(最强|最好|第一|最快|最便宜|最高|排名|榜单|跑分|评分|对比|比较|哪个强|哪个好)/i;
const OPEN_WEIGHT_REGEX = /\b(open[- ]?weight|open[- ]?source|self[- ]?host|self[- ]?hosting|local|locally|on[- ]?prem|mit\s*license|weights)\b|(开源|开放权重|本地部署|私有化|自部署)/i;
const CHINA_REGION_REGEX = /\b(china|chinese\s+lab|chinese\s+model|domestic)\b|(国产|国内|中国模型|中国实验室)/i;
const GLOBAL_REGION_REGEX = /\b(western|us\s+lab|global\s+lab|overseas)\b|(海外|国外|欧美|美国模型)/i;
const REQUIRES_1M_REGEX = /\b(1m|1\s*million|1000k)\b|(百万|100万)/i;
const REQUIRES_VIDEO_AUDIO_REGEX = /\b(video|audio)\b|(视频|音频|语音)/i;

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

function isAllowedHostname(hostname) {
  const normalized = String(hostname || '').toLowerCase();
  if (!normalized) return false;
  if (ALLOWED_EXACT_HOSTS.has(normalized)) return true;
  return ALLOWED_DOMAIN_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

function isAllowedOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      const { hostname } = new URL(origin);
      return isAllowedHostname(hostname);
    } catch {
      return false;
    }
  }

  const referer = request.headers.get('referer');
  if (referer) {
    try {
      const { hostname } = new URL(referer);
      return isAllowedHostname(hostname);
    } catch {
      return false;
    }
  }

  return request.headers.get('sec-fetch-site') === 'same-origin';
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
    const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + RATE_LIMIT_WINDOW_MS - now) / 1000));
    rateLimitBuckets.set(ip, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateLimitBuckets.set(ip, timestamps);
  return { allowed: true, retryAfterSec: 0 };
}

function timingSafeEqual(a, b) {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(String(a || ''));
  const bufB = encoder.encode(String(b || ''));
  const len = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < len; i++) {
    diff |= (bufA[i] || 0) ^ (bufB[i] || 0);
  }
  return diff === 0;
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
  if (
    isSiteMeta &&
    /(这个|这|本)(网站|站点|网页|页面)|what\s+is\s+(this\s+)?(site|website|page|portal|frontier)/i.test(q)
  ) {
    return { mode: 'site_info', hasAiDomain };
  }
  return { mode: 'check_rag', hasAiDomain };
}

function analyzeQueryIntent(query) {
  const q = String(query || '').trim();
  const dimensions = [];

  for (const rule of DIMENSION_RULES) {
    if (rule.regex.test(q)) {
      dimensions.push({ key: rule.key, label: rule.label });
    }
  }

  const openWeightOnly = OPEN_WEIGHT_REGEX.test(q);
  const wantsChina = CHINA_REGION_REGEX.test(q);
  const wantsGlobal = GLOBAL_REGION_REGEX.test(q);
  const region = wantsChina && !wantsGlobal ? 'China' : wantsGlobal && !wantsChina ? 'Global' : null;
  const requires1M = REQUIRES_1M_REGEX.test(q);
  const requiresVideoAudio = REQUIRES_VIDEO_AUDIO_REGEX.test(q);
  const isRankingQuery = RANKING_INTENT_REGEX.test(q);

  return {
    dimensions,
    filters: {
      openWeightOnly,
      region,
      requires1M,
      requiresVideoAudio,
    },
    isRankingQuery,
  };
}

function computeLexicalScores(query) {
  const q = String(query || '').toLowerCase();
  const tokens = q.split(/[\s,，。/?？!！;；]+/).filter(Boolean);
  const scoreMap = new Map();
  let maxScore = 0;

  for (const p of MODEL_PROFILES) {
    const modalities = Array.isArray(p.meta?.modalities) ? p.meta.modalities.join(' ') : '';
    const haystack = `${p.lab} ${p.model} ${p.region} ${p.license} ${modalities} ${(p.strengths || []).join(' ')} ${p.summary || ''} ${p.notes || ''}`.toLowerCase();
    let hits = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) hits += 1;
    }
    scoreMap.set(p.lab, hits);
    if (hits > maxScore) maxScore = hits;
  }

  const normalized = new Map();
  for (const [lab, hits] of scoreMap.entries()) {
    normalized.set(lab, maxScore > 0 ? hits / maxScore : 0.5);
  }
  return { normalized, maxHits: maxScore };
}

function formatMetricBadge(profile, intent) {
  const primaryDim = intent.dimensions[0];
  const scores = profile.scores || {};
  const meta = profile.meta || {};
  const benchmarks = profile.benchmarks || {};

  if (primaryDim) {
    if (primaryDim.key === 'speed' && typeof meta.outputTokPerSec === 'number') {
      return { metricLabel: 'SPEED', metricValue: `${meta.outputTokPerSec} t/s` };
    }
    if (primaryDim.key === 'value' && typeof meta.pricePer1M === 'number') {
      const priceText = meta.pricePer1M < 1 ? `$${meta.pricePer1M.toFixed(2)}/M` : `$${Number(meta.pricePer1M.toFixed(2))}/M`;
      return { metricLabel: 'VALUE', metricValue: priceText };
    }
    if (primaryDim.key === 'longContext' && typeof meta.contextWindow === 'number') {
      const ctxLabel = meta.contextWindow >= 1000000 ? '1M CTX' : `${Math.round(meta.contextWindow / 1000)}K CTX`;
      return { metricLabel: 'CTX', metricValue: ctxLabel.replace(' CTX', '') };
    }
    if (typeof scores[primaryDim.key] === 'number') {
      return {
        metricLabel: primaryDim.label,
        metricValue: scores[primaryDim.key].toFixed(1),
      };
    }
  }

  if (typeof benchmarks.lmArenaOverallElo === 'number') {
    return { metricLabel: 'ELO', metricValue: String(benchmarks.lmArenaOverallElo) };
  }
  if (typeof benchmarks.artificialAnalysisIndex === 'number') {
    return { metricLabel: 'INDEX', metricValue: String(benchmarks.artificialAnalysisIndex) };
  }
  return { metricLabel: 'SCORE', metricValue: `${Math.round((scores.reasoning || 85))}` };
}

function rankCandidates(query, intent, qdrantScoreMap) {
  let pool = [...MODEL_PROFILES];
  const appliedFilters = [];

  if (intent.filters.openWeightOnly) {
    const filtered = pool.filter((p) => p.meta?.openWeight === true);
    if (filtered.length > 0) {
      pool = filtered;
      appliedFilters.push('open-weight only');
    }
  }
  if (intent.filters.region) {
    const filtered = pool.filter((p) => p.region === intent.filters.region);
    if (filtered.length > 0) {
      pool = filtered;
      appliedFilters.push(`${intent.filters.region} labs`);
    }
  }
  if (intent.filters.requires1M) {
    const filtered = pool.filter((p) => (p.meta?.contextWindow || 0) >= 1000000);
    if (filtered.length > 0) {
      pool = filtered;
      appliedFilters.push('1M+ context window');
    }
  }
  if (intent.filters.requiresVideoAudio) {
    const filtered = pool.filter((p) => {
      const mods = p.meta?.modalities || [];
      return mods.includes('video') || mods.includes('audio');
    });
    if (filtered.length > 0) {
      pool = filtered;
      appliedFilters.push('native audio/video input');
    }
  }

  const lex = computeLexicalScores(query);
  const hasQdrant = qdrantScoreMap && qdrantScoreMap.size > 0;
  const dims = intent.dimensions;

  const scored = pool.map((p) => {
    const semScore = hasQdrant
      ? (qdrantScoreMap.get(p.lab) ?? 0.5)
      : (lex.normalized.get(p.lab) ?? 0.5);

    const s = p.scores || {};
    let dimScore;
    if (dims.length > 0) {
      const sum = dims.reduce((acc, d) => acc + (typeof s[d.key] === 'number' ? s[d.key] : 75), 0);
      dimScore = sum / (dims.length * 100);
    } else {
      dimScore = ((s.coding || 85) + (s.agents || 85) + (s.reasoning || 85)) / 300;
    }

    let finalScore;
    if (dims.length > 0) {
      const dimWeight = intent.isRankingQuery ? 0.8 : 0.7;
      finalScore = dimWeight * dimScore + (1 - dimWeight) * semScore;
    } else {
      const dimWeight = intent.isRankingQuery ? 0.65 : 0.45;
      finalScore = dimWeight * dimScore + (1 - dimWeight) * semScore;
    }

    const badge = formatMetricBadge(p, intent);
    return {
      ...p,
      score: Number(finalScore.toFixed(4)),
      semanticScore: Number(semScore.toFixed(4)),
      metricLabel: badge.metricLabel,
      metricValue: badge.metricValue,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return { ranked: scored, appliedFilters };
}

async function embedTexts(env, texts) {
  const model = env.EMBED_MODEL || DEFAULT_EMBED_MODEL;
  const result = await env.AI.run(model, { text: texts });
  if (result && Array.isArray(result.data)) {
    return result.data;
  }
  throw new Error('Embedding response missing vector data');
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

async function searchQdrantScores(env, vector, limit = 10) {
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

  const map = new Map();
  let topScore = 0;
  for (const hit of body.result) {
    const lab = hit.payload?.lab;
    const score = typeof hit.score === 'number' ? hit.score : 0;
    if (lab) map.set(lab, score);
    if (score > topScore) topScore = score;
  }
  return { scoreMap: map, topScore };
}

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

function formatEvidenceBlock(matches, intent, appliedFilters) {
  const dimKeys = intent.dimensions.map((d) => d.key);
  const headerLines = [];
  if (dimKeys.length > 0) {
    headerLines.push(`Target evaluation dimensions: ${dimKeys.join(', ')}`);
  }
  if (appliedFilters.length > 0) {
    headerLines.push(`Applied constraints: ${appliedFilters.join(', ')}`);
  }

  const rows = matches.slice(0, 3).map((m, idx) => {
    const meta = m.meta || {};
    const b = m.benchmarks || {};
    const s = m.scores || {};

    const verifiedMetrics = [];
    if (typeof b.lmArenaOverallElo === 'number') verifiedMetrics.push(`LMArena Text Elo ${b.lmArenaOverallElo}`);
    if (typeof b.lmArenaCodingElo === 'number') verifiedMetrics.push(`LMArena Coding Elo ${b.lmArenaCodingElo}`);
    if (typeof b.artificialAnalysisIndex === 'number') verifiedMetrics.push(`AA Intelligence Index ${b.artificialAnalysisIndex}`);
    if (typeof b.gpqaDiamond === 'number') verifiedMetrics.push(`GPQA Diamond ${b.gpqaDiamond}%`);
    if (typeof b.sweBenchVerified === 'number') verifiedMetrics.push(`SWE-bench Verified ${b.sweBenchVerified}%`);
    if (typeof b.liveCodeBench === 'number') verifiedMetrics.push(`LiveCodeBench ${b.liveCodeBench}%`);
    if (typeof meta.pricePer1M === 'number') verifiedMetrics.push(`Blended Price $${meta.pricePer1M}/1M tokens`);
    if (typeof meta.outputTokPerSec === 'number') verifiedMetrics.push(`Speed ${meta.outputTokPerSec} tok/s`);
    if (typeof meta.contextWindow === 'number') {
      verifiedMetrics.push(`Context ${meta.contextWindow >= 1000000 ? '1M+' : Math.round(meta.contextWindow / 1000) + 'K'}`);
    }

    const relevantScores = (dimKeys.length > 0 ? dimKeys : ['coding', 'agents', 'reasoning', 'value'])
      .filter((k) => typeof s[k] === 'number')
      .map((k) => `${k}: ${s[k]}/100`)
      .join(', ');

    return [
      `${idx + 1}. ${m.lab} — ${m.model} (${m.region}, ${meta.openWeight ? 'Open-Weight: ' + m.license : 'Proprietary API'})`,
      `   Dimension Scores: ${relevantScores}`,
      `   Verified Metrics: ${verifiedMetrics.join(' | ')}`,
      `   Summary: ${m.summary}`,
      m.notes ? `   Caveats: ${m.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [...headerLines, '', ...rows].join('\n');
}

function buildMessages(query, mode, matches, intent, appliedFilters) {
  if (mode === 'site_info') {
    const systemPrompt = [
      'You are FRONTIER AI, the built-in semantic guide for the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      'Answer the user question about this website directly, accurately, and concisely in 2 to 3 crisp sentences (under 90 words) in the exact same language as the user question.',
      'Do NOT recommend a specific AI model unless the user asked for one.',
      'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
      'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists.',
    ].join(' ');

    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: query },
    ];
  }

  if (mode === 'off_topic') {
    const systemPrompt = [
      'You are FRONTIER AI, a specialized flagship AI model advisor embedded in the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      'The user asked a question that appears unrelated to comparing or choosing flagship AI models.',
      'Politely and concisely clarify in 1 to 2 crisp sentences (under 65 words), in the exact same language as the user question, that FRONTIER AI specializes in comparing and recommending flagship AI models tracked on this portal, and invite them to ask about a task such as coding, long-horizon agents, reasoning, speed, value, or open-weight deployment.',
      'Do NOT recommend any specific AI lab or model name.',
      'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
      'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists.',
    ].join(' ');

    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: query },
    ];
  }

  const contextBlock = formatEvidenceBlock(matches, intent, appliedFilters);

  const systemPrompt = [
    'You are FRONTIER AI, a concise, evidence-grounded flagship AI model advisor embedded in the FRONTIER portal.',
    `Portal Facts: ${FRONTIER_SITE_FACTS}`,
    `Registry verified date: ${LAST_CHECKED}.`,
    'Reply in the exact same language as the user question in 2 to 3 crisp sentences (under 110 words).',
    'The candidate models below are already ranked in order from #1 (best match) to #3 based on verified multi-dimensional benchmarks and user constraints.',
    'Start immediately with the #1 ranked lab and exact flagship model name, cite 1 to 2 concrete verified numbers from its Verified Metrics or Dimension Scores to justify why it leads, and optionally mention the #2 runner-up with a key trade-off (such as cost, speed, or open-weight access).',
    'STRICT ZERO-FABRICATION: Only cite numbers explicitly present in the provided candidate data. Never invent, extrapolate, or guess any benchmark score, Elo, price, or speed.',
    'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
    'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, numbered lists, or greetings.',
  ].join(' ');

  return [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `Ranked Frontier Flagship Candidates:\n${contextBlock}\n\nUser Question: ${query}`,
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
        max_tokens: 280,
        temperature: 0.2,
      });
      const text = sanitizeOutputText(extractChatText(res));
      if (text) {
        return { text, model };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Chat models failed');
}

async function openChatStreamWithFallback(env, messages) {
  const candidates = getCandidateModels(env);
  let lastError = null;

  for (const model of candidates) {
    try {
      const stream = await env.AI.run(model, {
        messages,
        max_tokens: 280,
        temperature: 0.2,
        stream: true,
      });
      if (stream && typeof stream.getReader === 'function') {
        return { stream, model };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Streaming models failed');
}

async function syncQdrantIndex(env) {
  if (!env.AI) {
    return { ok: false, status: 503, error: 'AI service is not configured.' };
  }
  if (!normalizeQdrantUrl(env.QDRANT_URL) || !env.QDRANT_API_KEY) {
    return { ok: false, status: 503, error: 'Index backend is not configured.' };
  }

  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const documents = MODEL_PROFILES.map(buildProfileDocument);
  const vectors = await embedTexts(env, documents);
  const vectorSize = vectors[0]?.length;

  if (!vectorSize) {
    return { ok: false, status: 500, error: 'Failed to generate embeddings.' };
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
      return { ok: false, status: 502, error: 'Failed to initialize index collection.' };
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
      meta: profile.meta || {},
      scores: profile.scores || {},
      benchmarks: profile.benchmarks || {},
      strengths: profile.strengths || [],
      summary: profile.summary || '',
      notes: profile.notes || '',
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
    return { ok: false, status: 502, error: 'Failed to update index records.' };
  }

  return {
    ok: true,
    status: 200,
    collection,
    indexed: points.length,
    vectorSize,
    lastChecked: LAST_CHECKED,
  };
}

async function handleHealth() {
  return json({
    ok: true,
    lastChecked: LAST_CHECKED,
    profilesLoaded: MODEL_PROFILES.length,
  });
}

async function handleSync(request, env) {
  const secret = String(env.SYNC_SECRET || '').trim();
  if (!secret) {
    return json({ error: 'Sync endpoint is not configured.' }, 503);
  }

  const auth = request.headers.get('authorization') || '';
  if (!timingSafeEqual(auth, `Bearer ${secret}`)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const result = await syncQdrantIndex(env);
  if (!result.ok) {
    return json({ error: result.error }, result.status || 500);
  }
  return json({
    ok: true,
    indexed: result.indexed,
    lastChecked: result.lastChecked,
  }, 200);
}

async function handleAsk(request, env) {
  if (!isAllowedOrigin(request)) {
    return json({ error: 'Forbidden origin' }, 403);
  }

  const rateLimit = checkRateLimit(request);
  if (!rateLimit.allowed) {
    return json(
      { error: 'Too many requests. Please try again shortly.' },
      429,
      { 'retry-after': String(rateLimit.retryAfterSec) }
    );
  }

  if (!env.AI) {
    return json({ error: 'FRONTIER AI is temporarily unavailable.' }, 503);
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
  const queryIntent = analyzeQueryIntent(query);
  let mode = preIntent.mode;
  let matches = [];
  let appliedFilters = [];
  let source = 'frontier-meta';

  if (mode === 'check_rag') {
    let qdrantResult = null;

    if (normalizeQdrantUrl(env.QDRANT_URL) && env.QDRANT_API_KEY) {
      try {
        const embedRes = await env.AI.run(env.EMBED_MODEL || DEFAULT_EMBED_MODEL, {
          text: [query],
        });
        const vector = extractEmbeddingVector(embedRes);
        if (vector) {
          qdrantResult = await searchQdrantScores(env, vector, 10);
        }
      } catch {
        // Fall back seamlessly to structured benchmark ranking + lexical scoring
      }
    }

    const hasDomainSignal =
      preIntent.hasAiDomain ||
      queryIntent.dimensions.length > 0 ||
      queryIntent.filters.openWeightOnly ||
      Boolean(queryIntent.filters.region);

    if (qdrantResult) {
      if (!hasDomainSignal && qdrantResult.topScore < QDRANT_MIN_TOP_SCORE) {
        mode = 'off_topic';
        source = 'frontier-guard';
        matches = [];
      } else {
        mode = 'model_advisor';
        source = 'frontier-index';
        const rankedOut = rankCandidates(query, queryIntent, qdrantResult.scoreMap);
        matches = rankedOut.ranked;
        appliedFilters = rankedOut.appliedFilters;
      }
    } else {
      const lex = computeLexicalScores(query);
      if (!hasDomainSignal && lex.maxHits === 0) {
        mode = 'off_topic';
        source = 'frontier-guard';
        matches = [];
      } else {
        mode = 'model_advisor';
        source = 'frontier-index';
        const rankedOut = rankCandidates(query, queryIntent, null);
        matches = rankedOut.ranked;
        appliedFilters = rankedOut.appliedFilters;
      }
    }
  }

  const messages = buildMessages(query, mode, matches, queryIntent, appliedFilters);
  const compactMatches =
    mode === 'model_advisor'
      ? matches.slice(0, 3).map((m) => ({
          lab: m.lab,
          model: m.model,
          region: m.region,
          stage: m.stage,
          url: m.url,
          score: m.score ?? null,
          metricLabel: m.metricLabel || null,
          metricValue: m.metricValue || null,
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

          const { stream: aiStream } = await openChatStreamWithFallback(env, messages);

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
        } catch {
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
  try {
    const result = await runChatWithFallback(env, messages);
    answer = result.text;
  } catch {
    const top = mode === 'model_advisor' ? matches[0] : null;
    if (top) {
      answer = `${top.lab}'s ${top.model}: ${top.summary}`;
    } else {
      return json({ error: 'FRONTIER AI is temporarily unavailable.' }, 502);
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
        return await handleHealth();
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
    } catch {
      return json({ error: 'Service temporarily unavailable' }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(syncQdrantIndex(env).catch(() => {}));
  },
};
