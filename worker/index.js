import {
  MODEL_PROFILES,
  LAST_CHECKED,
  buildProfileDocument,
  normalizeModelKey,
} from '../src/data/modelProfiles.js';

const DEFAULT_COLLECTION = 'frontier_models';
const DEFAULT_EMBED_MODEL = '@cf/baai/bge-m3';
const DEFAULT_CHAT_MODEL = '@cf/zai-org/glm-4.7-flash';
const FALLBACK_CHAT_MODELS = [
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
];
const MAX_QUERY_LENGTH = 400;
const QDRANT_MIN_TOP_SCORE = 0.54;
const EMBED_BATCH_SIZE = 20;

const ALLOWED_EXACT_HOSTS = new Set(['loop.gv.uy', 'localhost', '127.0.0.1']);
const ALLOWED_DOMAIN_SUFFIXES = ['.loop.gv.uy'];
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const rateLimitBuckets = new Map();

const FRONTIER_SITE_FACTS = [
  'FRONTIER is an interactive 3D portal and daily-verified AI model index.',
  `The homepage spotlights the latest flagship models (verified ${LAST_CHECKED}) across 10 leading global and Chinese AI labs: OpenAI, Anthropic, DeepMind, xAI, Mistral, DeepSeek, Qwen, Kimi, Zhipu, and MiniMax, while FRONTIER AI also indexes sibling, mid-tier, and previous-generation models for comparison.`,
  'Hovering any lab name reveals its current flagship model, and the portal also connects to open model hubs (Hugging Face, ModelScope, Ollama, Civitai) and the Briarhold 3D game world under BEYOND.',
  'FRONTIER AI is the built-in AI model advisor that compares flagship and catalog models across verified capability dimensions and jumps straight to the matching lab.',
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
    '(?:^|[^a-z0-9])(openai|gpt[-\\s]?\\d*|anthropic|claude|opus|sonnet|haiku|fable|deepmind|gemini[-\\s]?\\d*|xai|grok[-\\s]?\\d*|mistral[-\\s]?\\d*|deepseek[-\\s]?[vr]?\\d*|qwen[-\\s]?\\d*|kimi[-\\s]?k?\\d*|moonshot|zhipu|glm[-\\s]?\\d*|minimax|m2\\.[57]|m4|llama[-\\s]?\\d*|hugging\\s*face|modelscope|ollama|civitai)',
    '\\b(model|models|llm|llms|ai|agent|agents|agentic|coding|code|coder|programming|software|frontend|backend|webgl|three\\.?js|3d|game\\s*dev|vision|multimodal|context|window|token|tokens|open[-\\s]?weight|open[-\\s]?source|self[-\\s]?host|local|reasoning|math|science|research|benchmark|leaderboard|elo|flagship|api|cost|cheap|cheapest|budget|value|fast|fastest|speed|latency|video|audio|image|translation|writing|creative|summarize|compare|recommend|best|strongest|top)\\b',
    '(模型|大模型|旗舰|实验室|开源|闭源|本地部署|私有化|推理|深度思考|写代码|代码|编程|开发|前端|后端|软件工程|长程|智能体|代理|上下文|长文本|多模态|视觉|识图|视频|音频|语音|写作|文案|创意|翻译|中文|总结|数学|科研|科学|金融|性价比|便宜|省钱|价格|速度快|最快|延迟|榜单|跑分|评分|推荐|对比|比较|最强|最好|哪个强|哪个好|用哪个|选哪个|适合|怎么样|通义|千问|智谱|月之暗面|深度求索|海螺)',
  ].join('|'),
  'i'
);

const DIMENSION_RULES = [
  {
    key: 'coding',
    label: 'CODING',
    regex:
      /\b(coding|code|coder|programming|software|engineer|engineering|frontend|backend|webgl|three\.?js|3d|shader|game\s*dev|debug|refactor|typescript|python|rust)\b|(写代码|代码|编程|程序|软件工程|开发|前端|后端|重构|调试|着色器)/i,
  },
  {
    key: 'agents',
    label: 'AGENTS',
    regex:
      /\b(agent|agents|agentic|long[- ]?horizon|autonomous|computer\s*use|tool\s*call|workflow|workflows|automation)\b|(智能体|代理|长程|自主|工具调用|工作流|自动化)/i,
  },
  {
    key: 'reasoning',
    label: 'REASON',
    regex:
      /\b(reasoning|reason|think|thinking|logic|science|scientific|research|phd|gpqa|analysis|complex)\b|(推理|深度思考|逻辑|科研|科学|研究|复杂分析)/i,
  },
  {
    key: 'math',
    label: 'MATH',
    regex:
      /\b(math|mathematics|calculus|algebra|finance|financial|quant|quantitative|proof)\b|(数学|微积分|代数|证明|金融|量化)/i,
  },
  {
    key: 'vision',
    label: 'VISION',
    regex:
      /\b(vision|visual|image|images|photo|multimodal|video|audio|ocr|screenshot|diagram|design)\b|(视觉|识图|图片|图像|多模态|视频|音频|语音|截图|设计)/i,
  },
  {
    key: 'longContext',
    label: 'CTX',
    regex:
      /\b(long[- ]?context|context\s*window|1m|million\s*token|large\s*document|book|codebase)\b|(长上下文|长文本|百万|100万|大文档|整库)/i,
  },
  {
    key: 'chinese',
    label: 'ZH',
    regex: /\b(chinese|mandarin|bilingual|translation|translate)\b|(中文|汉语|双语|翻译|润色)/i,
  },
  {
    key: 'creative',
    label: 'WRITE',
    regex:
      /\b(creative|writing|story|essay|copywriting|blog|novel|marketing)\b|(写作|文案|创意|故事|小说|文章)/i,
  },
  {
    key: 'speed',
    label: 'SPEED',
    regex:
      /\b(fast|fastest|speed|throughput|low[- ]?latency|realtime|real[- ]?time|quick|tok\/s|tps)\b|(速度|最快|快|低延迟|实时|吞吐)/i,
  },
  {
    key: 'value',
    label: 'VALUE',
    regex:
      /\b(cheap|cheapest|cost|budget|affordable|value|economical|inexpensive|price|pricing|cost[- ]?effective)\b|(便宜|最便宜|性价比|省钱|低成本|价格|实惠|划算)/i,
  },
];

const RANKING_INTENT_REGEX =
  /\b(best|strongest|top|fastest|cheapest|highest|rank|ranking|leaderboard|benchmark|compare|vs|versus)\b|(最强|最好|第一|前[二三四五六七八九十百\d]+|前几|最快|最便宜|最高|排名|榜单|跑分|评分|对比|比较|哪个强|哪个好)/i;
const OPEN_WEIGHT_REGEX =
  /\b(open[- ]?weight|open[- ]?source|self[- ]?host|self[- ]?hosting|local|locally|on[- ]?prem|mit\s*license|weights)\b|(开源|开放权重|本地部署|私有化|自部署)/i;
const CHINA_REGION_REGEX =
  /\b(china|chinese\s+(?:lab|labs|model|models|ai|llm)|domestic)\b|(国产|国内|本土|内地|中系|中国(?!语|话|字|文))/i;
const GLOBAL_REGION_REGEX =
  /\b(western|us\s+(?:lab|labs|model|models)|american|global\s+lab|overseas)\b|(海外|国外|欧美|美国(?!时间|市场)|西方)/i;
const REQUIRES_1M_REGEX = /\b(1m|1\s*million|1000k)\b|(百万|100万)/i;
const REQUIRES_VIDEO_AUDIO_REGEX = /\b(video|audio)\b|(视频|音频|语音)/i;

const UNTRACKED_VERSION_RULES = [
  { lab: 'Zhipu', regex: /(?<![a-z0-9])(glm[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:flash|air|plus|pro|max|turbo|v))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'OpenAI', regex: /(?<![a-z0-9])((?:gpt[\s_-]*\d+(?:\.\d+)*|o[134](?:[\s_-]*(?:mini|pro))?)(?:[\s_-]*(?:astra|sol|terra|luna|mini|nano|pro|turbo|codex|o))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Anthropic', regex: /(?<![a-z0-9])(claude[\s_-]*(?:fable|opus|sonnet|haiku)?[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:fable|opus|sonnet|haiku))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'DeepMind', regex: /(?<![a-z0-9])(gemini[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:carbon|neon|hydrogen|argon|pro|flash|ultra|nano))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'xAI', regex: /(?<![a-z0-9])(grok[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:fast|mini|heavy|code))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Mistral', regex: /(?<![a-z0-9])((?:mistral|devstral|magistral)[\s_-]*(?:large|medium|small|flash|nano)?[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:flash|nano|large|medium|small))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'DeepSeek', regex: /(?<![a-z0-9])(deepseek[\s_-]*(?:v|r)\d+(?:\.\d+)*(?:[\s_-]*(?:pro|flash|lite|zero|coder))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Qwen', regex: /(?<![a-z0-9])(qwen[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:max|plus|turbo|flash|coder|vl|\d+b(?:[\s_-]*a\d+b)?))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Kimi', regex: /(?<![a-z0-9])(kimi[\s_-]*k\d+(?:\.\d+)*(?:[\s_-]*(?:pro|thinking|vl))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'MiniMax', regex: /(?<![a-z0-9])(minimax[\s_-]*m\d+(?:\.\d+)*(?:[\s_-]*(?:pro|lightning|highspeed))?)(?![a-z0-9]|\.\d)/i },
];

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildAliasRegex(alias) {
  const cleaned = String(alias || '').trim().toLowerCase();
  if (!cleaned) return null;
  const parts = cleaned.split(/[\s_-]+/).filter(Boolean).map(escapeRegex);
  if (parts.length === 0) return null;
  const body = parts.join('[\\s_-]*');
  const startsAscii = /^[a-z0-9]/i.test(cleaned);
  const endsAscii = /[a-z0-9]$/i.test(cleaned);
  const prefix = startsAscii ? '(?<![a-z0-9])' : '';
  const suffix = endsAscii ? '(?![a-z0-9]|\\.\\d)' : '';
  return new RegExp(`${prefix}${body}${suffix}`, 'i');
}

const SHARED_TEXT_ENCODER = new TextEncoder();
const SITE_META_STRONG_REGEX = /(这个|这|本)(网站|站点|网页|页面)|what\s+is\s+(this\s+)?(site|website|page|portal|frontier)/i;
const ASK_CACHE_TTL_SEC = 3600;
const SCROLL_PAGE_SIZE = 256;
const SCROLL_MAX_PAGES = 100;
const UPSERT_BATCH_SIZE = 100;
const DELETE_BATCH_SIZE = 256;
const CATALOG_CACHE_VERSION = `${LAST_CHECKED}|${MODEL_PROFILES.length}|${MODEL_PROFILES.map((p) => `${p.id}:${p.lastChecked || ''}`).join(',')}`;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', SHARED_TEXT_ENCODER.encode(text));
  const bytes = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

const LEXICAL_HAYSTACKS = MODEL_PROFILES.map((p) => {
  const modalities = Array.isArray(p.meta?.modalities) ? p.meta.modalities.join(' ') : '';
  const aliases = Array.isArray(p.aliases) ? p.aliases.join(' ') : '';
  return {
    id: p.id,
    text: `${p.lab} ${p.model} ${aliases} ${p.region} ${p.license} ${modalities} ${(p.strengths || []).join(' ')} ${p.summary || ''} ${p.notes || ''}`.toLowerCase(),
  };
});

const COMPILED_MODEL_MATCHERS = MODEL_PROFILES.flatMap((profile) => {
  const candidates = Array.from(
    new Set(
      [profile.model, ...(profile.aliases || [])]
        .map((s) => String(s || '').trim().toLowerCase())
        .filter(Boolean)
    )
  );
  return candidates
    .map((alias) => {
      const regex = buildAliasRegex(alias);
      if (!regex) return null;
      return {
        profile,
        alias,
        specificity: normalizeModelKey(alias).length,
        regex,
      };
    })
    .filter(Boolean);
}).sort((a, b) => b.specificity - a.specificity);

function detectExplicitModelMention(query) {
  const q = String(query || '').trim();
  if (!q) return { exactMatches: [], untrackedMention: null };

  const matchedIds = new Set();
  const exactMatches = [];

  for (const entry of COMPILED_MODEL_MATCHERS) {
    if (matchedIds.has(entry.profile.id)) continue;
    if (entry.regex.test(q)) {
      matchedIds.add(entry.profile.id);
      exactMatches.push(entry.profile);
    }
  }

  if (exactMatches.length > 0) {
    return { exactMatches, untrackedMention: null };
  }

  for (const rule of UNTRACKED_VERSION_RULES) {
    const m = q.match(rule.regex);
    if (m && m[1]) {
      return {
        exactMatches: [],
        untrackedMention: {
          lab: rule.lab,
          requestedModel: m[1].trim(),
        },
      };
    }
  }

  return { exactMatches: [], untrackedMention: null };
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

function extractChatText(aiResult) {
  if (!aiResult) return '';
  if (typeof aiResult === 'string') return aiResult;
  if (typeof aiResult.response === 'string') return aiResult.response;
  const choice = aiResult.choices?.[0];
  if (typeof choice?.message?.content === 'string') return choice.message.content;
  if (typeof choice?.delta?.content === 'string') return choice.delta.content;
  return '';
}

function sanitizeOutputText(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(^|\n)\s*#{1,6}\s+/g, '$1')
    .replace(/#([1-9]\d*)(?=\s|$|[.,;:!?，。；：、])/g, '$1.')
    .replace(/(^|\n)\s*[-*•]\s+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyPreIntent(query) {
  const q = String(query || '').trim();
  const isSiteMeta = SITE_META_REGEX.test(q);
  const hasAiDomain = AI_DOMAIN_REGEX.test(q);

  if (isSiteMeta && !hasAiDomain) {
    return { mode: 'site_info', hasAiDomain: false };
  }
  if (isSiteMeta && SITE_META_STRONG_REGEX.test(q)) {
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
  const region =
    wantsChina && !wantsGlobal ? 'China' : wantsGlobal && !wantsChina ? 'Global' : null;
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
  const baseTokens = q.split(/[\s,，。/?？!！;；]+/).filter(Boolean);
  const cjkTokens = [];
  for (const t of baseTokens) {
    const runs = t.match(/[\u4e00-\u9fff]{2,}/g) || [];
    for (const run of runs) {
      for (let i = 0; i < run.length - 1; i++) {
        cjkTokens.push(run.slice(i, i + 2));
      }
    }
  }
  const tokens = Array.from(new Set([...baseTokens, ...cjkTokens]));
  const scoreMap = new Map();
  let maxScore = 0;

  for (let i = 0; i < LEXICAL_HAYSTACKS.length; i++) {
    const entry = LEXICAL_HAYSTACKS[i];
    const haystack = entry.text;
    let hits = 0;
    for (let j = 0; j < tokens.length; j++) {
      if (haystack.includes(tokens[j])) hits += 1;
    }
    // Exact version-safe model match is handled by COMPILED_MODEL_MATCHERS; avoid substring collisions like "glm5" matching "glm5.1"
    scoreMap.set(entry.id, hits);
    if (hits > maxScore) maxScore = hits;
  }

  const normalized = new Map();
  for (const [id, hits] of scoreMap.entries()) {
    normalized.set(id, maxScore > 0 ? hits / maxScore : 0.5);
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
      const priceText =
        meta.pricePer1M < 1
          ? `$${meta.pricePer1M.toFixed(2)}/M`
          : `$${Number(meta.pricePer1M.toFixed(2))}/M`;
      return { metricLabel: 'VALUE', metricValue: priceText };
    }
    if (primaryDim.key === 'longContext' && typeof meta.contextWindow === 'number') {
      const ctxLabel =
        meta.contextWindow >= 1000000
          ? '1M'
          : `${Math.round(meta.contextWindow / 1000)}K`;
      return { metricLabel: 'CTX', metricValue: ctxLabel };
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
    const versionSuffix =
      benchmarks.aaVersion && benchmarks.aaVersion !== 'v5.1'
        ? ` (${benchmarks.aaVersion})`
        : '';
    return {
      metricLabel: 'INDEX',
      metricValue: `${benchmarks.artificialAnalysisIndex}${versionSuffix}`,
    };
  }
  if (typeof benchmarks.gpqaDiamond === 'number') {
    return { metricLabel: 'GPQA', metricValue: `${benchmarks.gpqaDiamond}%` };
  }
  if (typeof benchmarks.sweBenchVerified === 'number') {
    return { metricLabel: 'SWE', metricValue: `${benchmarks.sweBenchVerified}%` };
  }
  if (typeof meta.pricePer1M === 'number') {
    const priceText =
      meta.pricePer1M < 1
        ? `$${meta.pricePer1M.toFixed(2)}/M`
        : `$${Number(meta.pricePer1M.toFixed(2))}/M`;
    return { metricLabel: 'PRICE', metricValue: priceText };
  }
  return { metricLabel: 'SCORE', metricValue: `${Math.round(scores.reasoning || 82)}` };
}

function rankCandidates(query, intent, qdrantResult, modelMention = { exactMatches: [], untrackedMention: null }, precomputedLex = null) {
  let pool = [...MODEL_PROFILES];
  const appliedFilters = [];
  const exactIds = new Set((modelMention.exactMatches || []).map((m) => m.id));
  const exactLabs = new Set((modelMention.exactMatches || []).map((m) => m.lab));
  const untrackedLab = modelMention.untrackedMention?.lab || null;
  const hasExplicitModelQuery = exactIds.size > 0 || Boolean(untrackedLab);

  if (!hasExplicitModelQuery) {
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
  }

  const idScoreMap = qdrantResult?.idScoreMap;
  const modelScoreMap = qdrantResult?.modelScoreMap;
  const hasQdrant = Boolean(idScoreMap && idScoreMap.size > 0);
  const lex = hasQdrant ? null : (precomputedLex || computeLexicalScores(query));
  const dims = intent.dimensions;

  const scored = pool.map((p) => {
    let semScore;
    if (hasQdrant) {
      semScore =
        idScoreMap.get(p.id) ??
        modelScoreMap?.get(normalizeModelKey(p.model)) ??
        0.45;
    } else {
      semScore = lex.normalized.get(p.id) ?? 0.5;
    }

    const s = p.scores || {};
    let dimScore;
    if (dims.length > 0) {
      const sum = dims.reduce(
        (acc, d) => acc + (typeof s[d.key] === 'number' ? s[d.key] : 75),
        0
      );
      dimScore = sum / (dims.length * 100);
    } else {
      dimScore = ((s.coding || 82) + (s.agents || 82) + (s.reasoning || 82)) / 300;
    }

    let finalScore;
    if (dims.length > 0) {
      const dimWeight = intent.isRankingQuery ? 0.8 : 0.7;
      finalScore = dimWeight * dimScore + (1 - dimWeight) * semScore;
    } else {
      const dimWeight = intent.isRankingQuery ? 0.65 : 0.45;
      finalScore = dimWeight * dimScore + (1 - dimWeight) * semScore;
    }

    if (!hasExplicitModelQuery && p.isFlagship) {
      finalScore += intent.isRankingQuery ? 0.06 : 0.015;
    }

    if (exactIds.has(p.id)) {
      finalScore += 1.25;
    } else if (exactIds.size === 1 && exactLabs.has(p.lab) && p.isFlagship) {
      finalScore += 0.45;
    } else if (exactIds.size === 1 && exactLabs.has(p.lab)) {
      finalScore += 0.2;
    } else if (untrackedLab && p.lab === untrackedLab) {
      finalScore += p.isFlagship ? 0.9 : 0.55;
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

async function searchQdrantScores(env, vector, limit = Math.max(24, MODEL_PROFILES.length)) {
  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const res = await qdrantFetch(
    env,
    `/collections/${encodeURIComponent(collection)}/points/search`,
    {
      method: 'POST',
      body: JSON.stringify({
        vector,
        limit,
        with_payload: ['model'],
      }),
    }
  );

  if (!res || !res.ok) {
    return null;
  }

  const body = await res.json();
  if (!body || !Array.isArray(body.result) || body.result.length === 0) {
    return null;
  }

  const idScoreMap = new Map();
  const modelScoreMap = new Map();
  let topScore = 0;

  for (const hit of body.result) {
    const score = typeof hit.score === 'number' ? hit.score : 0;
    if (hit.id !== undefined && hit.id !== null) {
      idScoreMap.set(Number(hit.id), score);
    }
    const modelKey = normalizeModelKey(hit.payload?.model);
    if (modelKey) {
      modelScoreMap.set(modelKey, score);
    }
    if (score > topScore) topScore = score;
  }

  return { idScoreMap, modelScoreMap, topScore };
}

function detectRecommendedLab(answerText, matches) {
  if (!Array.isArray(matches) || matches.length === 0) return null;
  const lower = String(answerText || '').toLowerCase();

  let bestModel = null;
  let earliestModelIdx = Infinity;
  for (const m of matches) {
    if (!m.model) continue;
    const idx = lower.indexOf(m.model.toLowerCase());
    if (idx !== -1 && idx < earliestModelIdx) {
      earliestModelIdx = idx;
      bestModel = m;
    }
  }
  if (bestModel) return bestModel;

  let bestLab = null;
  let earliestLabIdx = Infinity;
  for (const m of matches) {
    if (!m.lab) continue;
    const idx = lower.indexOf(m.lab.toLowerCase());
    if (idx !== -1 && idx < earliestLabIdx) {
      earliestLabIdx = idx;
      bestLab = m;
    }
  }
  return bestLab;
}

function formatEvidenceBlock(matches, intent, appliedFilters, modelMention) {
  const dimKeys = intent.dimensions.map((d) => d.key);
  const headerLines = [];

  if (modelMention?.exactMatches?.length === 1) {
    const m = modelMention.exactMatches[0];
    headerLines.push(
      `Direct Model Inquiry: User specifically asked about ${m.lab} ${m.model} (${m.isFlagship ? 'Current Flagship' : 'Catalog / Sibling Model'}).`
    );
  } else if (modelMention?.untrackedMention) {
    headerLines.push(
      `Untracked Model Notice: User asked about "${modelMention.untrackedMention.requestedModel}" (${modelMention.untrackedMention.lab}), which is NOT in the FRONTIER catalog. Explicitly state that "${modelMention.untrackedMention.requestedModel}" is not tracked yet, then introduce the closest tracked ${modelMention.untrackedMention.lab} model(s) below.`
    );
  }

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
    verifiedMetrics.push(
      typeof b.lmArenaOverallElo === 'number'
        ? `LMArena Text Elo ${b.lmArenaOverallElo}`
        : 'LMArena Text Elo N/A'
    );
    if (typeof b.lmArenaCodingElo === 'number')
      verifiedMetrics.push(`LMArena Coding Elo ${b.lmArenaCodingElo}`);
    verifiedMetrics.push(
      typeof b.artificialAnalysisIndex === 'number'
        ? `AA Intelligence Index ${b.artificialAnalysisIndex}${b.aaVersion ? ` (${b.aaVersion})` : ''}`
        : 'AA Intelligence Index N/A'
    );
    if (typeof b.gpqaDiamond === 'number')
      verifiedMetrics.push(`GPQA Diamond ${b.gpqaDiamond}%`);
    if (typeof b.sweBenchVerified === 'number')
      verifiedMetrics.push(`SWE-bench Verified ${b.sweBenchVerified}%`);
    if (typeof b.liveCodeBench === 'number')
      verifiedMetrics.push(`LiveCodeBench ${b.liveCodeBench}%`);
    if (typeof meta.pricePer1M === 'number')
      verifiedMetrics.push(`Blended Price $${meta.pricePer1M}/1M tokens`);
    if (typeof meta.outputTokPerSec === 'number')
      verifiedMetrics.push(`Speed ${meta.outputTokPerSec} tok/s`);
    if (typeof meta.contextWindow === 'number') {
      verifiedMetrics.push(
        `Context ${meta.contextWindow >= 1000000 ? '1M+' : Math.round(meta.contextWindow / 1000) + 'K'}`
      );
    }

    const relevantScores = (dimKeys.length > 0 ? dimKeys : ['coding', 'agents', 'reasoning', 'value'])
      .filter((k) => typeof s[k] === 'number')
      .map((k) => `${k}: ${s[k]}/100`)
      .join(', ');

    const tierLabel = m.isFlagship ? 'Current Flagship' : 'Catalog / Sibling';

    return [
      `${idx + 1}. ${m.lab} — ${m.model} [${tierLabel}] (${m.region}, ${meta.openWeight ? 'Open-Weight: ' + m.license : 'Proprietary API'}${m.releaseDate ? ', Released ' + m.releaseDate : ''})`,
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

function buildMessages(query, mode, matches, intent, appliedFilters, modelMention) {
  const hasChinese = /[\u4e00-\u9fff]/.test(String(query || ''));
  const languageRule = hasChinese
    ? 'CRITICAL LANGUAGE RULE: The user wrote in Chinese. You MUST reply in natural, concise Simplified Chinese (keep official English model and benchmark names as-is).'
    : 'Reply in the exact same language as the user question.';

  if (mode === 'site_info') {
    const systemPrompt = [
      'You are FRONTIER AI, the built-in semantic guide for the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      languageRule,
      'Answer the user question about this website directly, accurately, and concisely in 2 to 3 crisp sentences (under 90 words).',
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
      'You are FRONTIER AI, a specialized AI model advisor embedded in the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      languageRule,
      'The user asked a question that appears unrelated to comparing or choosing AI models.',
      'Politely and concisely clarify in 1 to 2 crisp sentences (under 65 words) that FRONTIER AI specializes in comparing and recommending AI models tracked on this portal, and invite them to ask about a specific model or task such as coding, long-horizon agents, reasoning, speed, value, or open-weight deployment.',
      'Do NOT recommend any specific AI lab or model name.',
      'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
      'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists.',
    ].join(' ');

    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: query },
    ];
  }

  const contextBlock = formatEvidenceBlock(matches, intent, appliedFilters, modelMention);
  const isDirectSingleModel = modelMention?.exactMatches?.length === 1;
  const isUntrackedModel = Boolean(modelMention?.untrackedMention);

  let taskGuidance;
  if (isDirectSingleModel) {
    const target = modelMention.exactMatches[0];
    taskGuidance = `The user specifically asked about ${target.lab}'s ${target.model} (ranked first below). Start immediately by evaluating ${target.model} using its verified metrics, license/context, and key trade-offs; if it is a Catalog / Sibling model and the lab's newer Current Flagship is listed second, briefly note how it compares to that flagship.`;
  } else if (isUntrackedModel) {
    taskGuidance = `The user asked about "${modelMention.untrackedMention.requestedModel}", which is NOT in the provided candidate list. Start immediately by clearly stating that "${modelMention.untrackedMention.requestedModel}" is not yet tracked in FRONTIER, then briefly introduce the top closest/latest tracked model from ${modelMention.untrackedMention.lab} with 1 to 2 verified metrics.`;
  } else {
    taskGuidance =
      'The candidate models below are already ranked in order from first (best match) to third based on verified multi-dimensional benchmarks and user constraints. Start immediately with the top-ranked lab and exact model name, cite 1 to 2 concrete verified numbers from its Verified Metrics or Dimension Scores to justify why it leads, and optionally mention the runner-up and third option with key trade-offs (such as cost, speed, or open-weight access).';
  }

  const systemPrompt = [
    'You are FRONTIER AI, a concise, evidence-grounded AI model advisor embedded in the FRONTIER portal.',
    `Portal Facts: ${FRONTIER_SITE_FACTS}`,
    `Registry verified date: ${LAST_CHECKED}.`,
    languageRule,
    'Answer in 2 to 4 crisp sentences (under 150 words).',
    taskGuidance,
    'STRICT CLOSED-WORLD & ZERO-FABRICATION RULE: Only name and recommend models that appear in the numbered Ranked Frontier Model Candidates list (items 1 to 3). NEVER mention, compare, or invent any model absent from that list (such as older versions from memory). Only cite numbers, release dates, context windows, and capabilities bound to that exact model on its own line—never copy a metric from one model to another, and never invent or extrapolate any benchmark score, Elo, price, or speed (if a metric is N/A, say it is not tracked or omit it). When AA Intelligence Index version tags differ (for example v4.3, v5.0.1, mid-2026, or legacy vs v5.1), never treat them as directly comparable because older index versions scored weaker models higher. Always scope superlatives such as fastest, cheapest, or highest-scoring to these three listed candidates rather than implying a global claim across all models.',
    'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
    'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists, or greetings.',
  ].join(' ');

  return [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `Ranked Frontier Model Candidates:\n${contextBlock}\n\nUser Question: ${query}`,
    },
  ];
}

function getChatModels(env) {
  const configured = String(env.CHAT_MODEL || '').trim() || DEFAULT_CHAT_MODEL;
  return Array.from(new Set([configured, ...FALLBACK_CHAT_MODELS]));
}

function buildChatRunInput(model, messages, stream = false) {
  const input = {
    messages,
    max_tokens: 480,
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
  let lastError = null;
  for (const model of getChatModels(env)) {
    try {
      const res = await env.AI.run(model, buildChatRunInput(model, messages, false));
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
  let lastError = null;
  for (const model of getChatModels(env)) {
    try {
      const stream = await env.AI.run(model, buildChatRunInput(model, messages, true));
      if (stream && typeof stream.getReader === 'function') {
        return { stream, model };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Streaming models failed');
}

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

function buildPointPayload(profile, contentHash) {
  return {
    id: profile.id,
    lab: profile.lab,
    model: profile.model,
    isFlagship: Boolean(profile.isFlagship),
    aliases: profile.aliases || [],
    releaseDate: profile.releaseDate || null,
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
    ...(contentHash ? { contentHash } : {}),
  };
}

async function computePointContentHash(profile, docText, embedModel) {
  // Exclude volatile lastChecked so daily date bumps do not invalidate unchanged models
  const stableDoc = String(docText || '').replace(/\nVerified:.*$/, '');
  const stablePayload = buildPointPayload(profile);
  delete stablePayload.lastChecked;
  delete stablePayload.contentHash;
  const canonical = JSON.stringify(
    canonicalizeForHash({ embedModel, doc: stableDoc, payload: stablePayload })
  );
  return sha256Hex(canonical);
}

async function scrollExistingHashes(env, collection) {
  const hashMap = new Map();
  let offset = undefined;
  const encodedCollection = encodeURIComponent(collection);

  for (let page = 0; page < SCROLL_MAX_PAGES; page++) {
    const reqBody = {
      limit: SCROLL_PAGE_SIZE,
      with_payload: ['contentHash'],
      with_vector: false,
    };
    if (offset !== undefined && offset !== null) {
      reqBody.offset = offset;
    }

    const res = await qdrantFetch(env, `/collections/${encodedCollection}/points/scroll`, {
      method: 'POST',
      body: JSON.stringify(reqBody),
    });
    if (!res || !res.ok) {
      return { ok: false, hashMap, complete: false, status: res?.status || 502 };
    }

    const body = await res.json();
    const pts = body?.result?.points;
    if (!Array.isArray(pts)) {
      return { ok: false, hashMap, complete: false, status: 502 };
    }

    for (const pt of pts) {
      const numId = Number(pt.id);
      if (!Number.isFinite(numId)) continue;
      const existingHash =
        typeof pt.payload?.contentHash === 'string' ? pt.payload.contentHash : null;
      hashMap.set(numId, existingHash);
    }

    offset = body?.result?.next_page_offset;
    if (offset === null || offset === undefined) {
      return { ok: true, hashMap, complete: true };
    }
  }

  return { ok: false, hashMap, complete: false, status: 500 };
}

async function syncQdrantIndex(env, { force = false } = {}) {
  if (!env.AI) {
    return { ok: false, status: 503, error: 'AI service is not configured.' };
  }
  if (!normalizeQdrantUrl(env.QDRANT_URL) || !env.QDRANT_API_KEY) {
    return { ok: false, status: 503, error: 'Index backend is not configured.' };
  }

  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const encodedCollection = encodeURIComponent(collection);
  const embedModel = env.EMBED_MODEL || DEFAULT_EMBED_MODEL;

  // Step 1: Inspect collection BEFORE calling Workers AI so Qdrant errors never waste embeddings
  const checkRes = await qdrantFetch(env, `/collections/${encodedCollection}`, {
    method: 'GET',
  });
  let collectionExisted = true;
  if (!checkRes) {
    return { ok: false, status: 502, error: 'Failed to inspect index collection.' };
  }
  if (checkRes.status === 404) {
    collectionExisted = false;
  } else if (!checkRes.ok) {
    return { ok: false, status: 502, error: 'Failed to inspect index collection.' };
  }

  // Step 2: Scroll existing point IDs + contentHash for incremental diff (skipped on force or new collection)
  let existingHashes = new Map();
  let scrollComplete = false;
  if (collectionExisted && !force) {
    const scroll = await scrollExistingHashes(env, collection);
    if (!scroll.ok) {
      return { ok: false, status: scroll.status || 502, error: 'Failed to read existing index state.' };
    }
    existingHashes = scroll.hashMap;
    scrollComplete = scroll.complete;
  } else if (collectionExisted && force) {
    // Even on force, scroll IDs to allow stale-ID cleanup if scroll succeeds
    const scroll = await scrollExistingHashes(env, collection);
    if (scroll.ok) {
      existingHashes = scroll.hashMap;
      scrollComplete = scroll.complete;
    }
  }

  // Step 3: Compute deterministic content hashes and partition into changed vs skipped
  const prepared = await Promise.all(
    MODEL_PROFILES.map(async (profile) => {
      const doc = buildProfileDocument(profile);
      const contentHash = await computePointContentHash(profile, doc, embedModel);
      return { profile, doc, contentHash };
    })
  );

  const toUpsert = prepared.filter(
    ({ profile, contentHash }) =>
      force || !collectionExisted || existingHashes.get(Number(profile.id)) !== contentHash
  );
  const skipped = prepared.length - toUpsert.length;

  const incomingIds = new Set(prepared.map(({ profile }) => Number(profile.id)));
  const staleIds =
    collectionExisted && scrollComplete && incomingIds.size > 0
      ? Array.from(existingHashes.keys()).filter((id) => !incomingIds.has(id))
      : [];

  // Step 4: Embed & upsert ONLY new or modified points
  let vectorSize = null;
  if (toUpsert.length > 0) {
    const vectors = await embedTexts(
      env,
      toUpsert.map((item) => item.doc)
    );
    vectorSize = vectors[0]?.length || null;

    if (!vectorSize || vectors.length !== toUpsert.length) {
      return { ok: false, status: 500, error: 'Failed to generate embeddings.' };
    }

    if (!collectionExisted) {
      const createRes = await qdrantFetch(env, `/collections/${encodedCollection}`, {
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
      collectionExisted = true;
    }

    const points = toUpsert.map((item, idx) => ({
      id: item.profile.id,
      vector: vectors[idx],
      payload: buildPointPayload(item.profile, item.contentHash),
    }));

    for (let i = 0; i < points.length; i += UPSERT_BATCH_SIZE) {
      const batch = points.slice(i, i + UPSERT_BATCH_SIZE);
      const upsertRes = await qdrantFetch(
        env,
        `/collections/${encodedCollection}/points?wait=true`,
        {
          method: 'PUT',
          body: JSON.stringify({ points: batch }),
        }
      );
      if (!upsertRes || !upsertRes.ok) {
        return { ok: false, status: 502, error: 'Failed to update index records.' };
      }
    }
  }

  // Step 5: Delete stale points removed from catalog (guarded by scroll completion & sanity cap)
  let deleted = 0;
  const safeToDelete =
    staleIds.length > 0 && (force || staleIds.length <= Math.max(10, incomingIds.size));
  if (safeToDelete) {
    for (let i = 0; i < staleIds.length; i += DELETE_BATCH_SIZE) {
      const batch = staleIds.slice(i, i + DELETE_BATCH_SIZE);
      const delRes = await qdrantFetch(
        env,
        `/collections/${encodedCollection}/points/delete?wait=true`,
        {
          method: 'POST',
          body: JSON.stringify({ points: batch }),
        }
      );
      if (!delRes || !delRes.ok) {
        return { ok: false, status: 502, error: 'Failed to prune stale index records.' };
      }
      deleted += batch.length;
    }
  }

  return {
    ok: true,
    status: 200,
    collection,
    indexed: MODEL_PROFILES.length,
    updated: toUpsert.length,
    skipped,
    deleted,
    forced: Boolean(force),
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

  const url = new URL(request.url);
  let force = url.searchParams.get('force') === 'true';
  if (!force && (request.headers.get('content-type') || '').includes('application/json')) {
    try {
      const body = await request.json();
      if (body?.force === true) force = true;
    } catch {
      // ignore empty/invalid optional body
    }
  }

  const result = await syncQdrantIndex(env, { force });
  if (!result.ok) {
    return json({ error: result.error }, result.status || 500);
  }
  return json(
    {
      ok: true,
      indexed: result.indexed,
      updated: result.updated,
      skipped: result.skipped,
      deleted: result.deleted,
      forced: result.forced,
      lastChecked: result.lastChecked,
    },
    200
  );
}

async function handleAsk(request, env, ctx) {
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

  // Edge Cache lookup (Cloudflare caches.default): 20x-60x faster warm TTFB with exact LAST_CHECKED key
  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const activeChatModel = String(env.CHAT_MODEL || '').trim() || DEFAULT_CHAT_MODEL;
  let askCacheKey = null;
  if (edgeCache) {
    try {
      const normQ = query.toLowerCase().replace(/\s+/g, ' ').trim();
      const keyHash = await sha256Hex(`${CATALOG_CACHE_VERSION}|${activeChatModel}|${normQ}|${wantsStream ? 'sse' : 'json'}`);
      askCacheKey = new Request(`https://frontier-cache.internal/api/ask/${keyHash}`, { method: 'GET' });
      const cachedRes = await edgeCache.match(askCacheKey);
      if (cachedRes) return cachedRes;
    } catch {
      askCacheKey = null;
    }
  }

  const preIntent = classifyPreIntent(query);
  const queryIntent = analyzeQueryIntent(query);
  const modelMention = detectExplicitModelMention(query);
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

    const hasDomainSignal =
      preIntent.hasAiDomain ||
      modelMention.exactMatches.length > 0 ||
      Boolean(modelMention.untrackedMention) ||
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
        const rankedOut = rankCandidates(query, queryIntent, qdrantResult, modelMention);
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
        const rankedOut = rankCandidates(query, queryIntent, null, modelMention, lex);
        matches = rankedOut.ranked;
        appliedFilters = rankedOut.appliedFilters;
      }
    }
  }

  const messages = buildMessages(
    query,
    mode,
    matches,
    queryIntent,
    appliedFilters,
    modelMention
  );
  const compactMatches =
    mode === 'model_advisor'
      ? matches.slice(0, 3).map((m) => ({
          lab: m.lab,
          model: m.model,
          isFlagship: Boolean(m.isFlagship),
          region: m.region,
          stage: m.stage,
          url: m.url,
          score: m.score ?? null,
          metricLabel: m.metricLabel || null,
          metricValue: m.metricValue || null,
        }))
      : [];

  if (wantsStream) {
    const encoder = SHARED_TEXT_ENCODER;
    const decoder = new TextDecoder();
    const cachedFrames = askCacheKey ? [] : null;

    const sseStream = new ReadableStream({
      async start(controller) {
        const sendEvent = (event, payload) => {
          const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
          if (cachedFrames) cachedFrames.push(frame);
          controller.enqueue(encoder.encode(frame));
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

          while (true) {
            const { done, value } = await reader.read();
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
          const topCandidates = matches.slice(0, 3);
          const topMatch =
            mode === 'model_advisor' ? detectRecommendedLab(cleanFinal, topCandidates) : null;
          const finalMatches = topMatch ? compactMatches : [];
          const shouldCache =
            Boolean(cleanFinal) && (mode !== 'model_advisor' || Boolean(topMatch));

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

          if (edgeCache && askCacheKey && cachedFrames && shouldCache) {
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
        'x-frontier-cache': 'MISS',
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

  const topCandidates = matches.slice(0, 3);
  const topMatch = mode === 'model_advisor' ? detectRecommendedLab(answer, topCandidates) : null;
  const shouldCacheJson =
    Boolean(answer) && (mode !== 'model_advisor' || Boolean(topMatch));

  const payload = {
    mode: topMatch ? mode : mode === 'model_advisor' ? 'off_topic' : mode,
    answer,
    recommendedLab: topMatch?.lab || null,
    recommendedModel: topMatch?.model || null,
    recommendedStage: topMatch?.stage ?? null,
    recommendedUrl: topMatch?.url || null,
    matches: topMatch ? compactMatches : [],
    source: topMatch ? source : 'frontier-meta',
    lastChecked: LAST_CHECKED,
  };
  const serializedPayload = JSON.stringify(payload);
  if (edgeCache && askCacheKey && shouldCacheJson) {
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
  return new Response(serializedPayload, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-frontier-cache': 'MISS',
    },
  });
}

export default {
  async fetch(request, env, ctx) {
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
          return await handleAsk(request, env, ctx);
        }
        return json({ error: 'Method not allowed' }, 405);
      }

      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }

      return new Response('Not Found', { status: 404 });
    } catch {
      return json({ error: 'Service temporarily unavailable' }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      syncQdrantIndex(env)
        .then((res) => {
          if (!res?.ok) {
            console.error('[frontier-sync] scheduled sync failed:', res?.status, res?.error);
          } else {
            console.log(
              `[frontier-sync] ok indexed=${res.indexed} updated=${res.updated} skipped=${res.skipped} deleted=${res.deleted}`
            );
          }
        })
        .catch((err) => {
          console.error('[frontier-sync] scheduled sync threw:', err?.message || err);
        })
    );
  },
};
