import {
  MODEL_PROFILES,
  LAST_CHECKED,
  CURRENT_AA_VERSION,
  PROFILE_DOC_VERSION,
  buildProfileDocument,
  normalizeModelKey,
} from '../src/data/modelProfiles.js';
import {
  LAB_REGISTRY,
  LAB_SYNONYMS_MAP,
  inferTaskType,
} from '../src/data/labRegistry.js';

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
    '(什么|啥)(网站|站点|网页|平台)',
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
    '(?<![a-z0-9])(?:open\\s*ai|chat\\s*gpt|gpt(?:[\\s_-]*\\d+(?:\\.\\d+)*)?|o[1345](?:[\\s_-]*(?:mini|pro))?(?!\\s+(?:test|exam|grade|visa|status))|anthropic|claude|(?:opus|sonnet|haiku|fable)[\\s_-]*\\d+(?:\\.\\d+)*|google(?:\\s*(?:deep\\s*mind|ai))?|deep\\s*mind|gemini(?:[\\s_-]*\\d+(?:\\.\\d+)*)?|embeddinggemma|gemma(?:[\\s_-]*\\d+(?:\\.\\d+)*)?|x\\.?ai|grok(?:[\\s_-]*\\d+(?:\\.\\d+)*)?|mistral|voxtral|devstral|magistral|mixtral|codestral|pixtral|ministral|deepseek(?:[\\s_-]*[vr]?\\d+(?:\\.\\d+)*)?|ds[\\s_-]*[vr]\\d+(?:\\.\\d+)*|qwen(?:[\\s_-]*\\d+(?:\\.\\d+)*)?|qwq|qvq|tongyi|kimi(?:[\\s_-]*k?\\d+(?:\\.\\d+)*)?|moonshot|zhipu|z\\.ai|zai|chat\\s*glm|glm(?:[\\s_-]*\\d+(?:\\.\\d+)*)?|mini\\s*max(?:[\\s_-]*m\\d+(?:\\.\\d+)*)?|hailuo|m2\\.[57]|llama(?:[\\s_-]*\\d+)?|hugging\\s*face|modelscope|ollama|civitai)(?![a-z0-9])',
    '\\b(model|models|llm|llms|ai|agent|agents|agentic|coding|code|coder|programming|software|frontend|backend|webgl|three\\.?js|3d|game\\s*dev|vision|multimodal|context|window|token|tokens|open[-\\s]?weight|open[-\\s]?source|self[-\\s]?host|local|reasoning|math|science|research|benchmark|leaderboard|elo|flagship|api|cost|cheap|cheapest|budget|value|fast|fastest|speed|latency|video(?!\\s+(?:file|player|cable)\\b)|audio(?!\\s+(?:file|player|cable|jack|track)\\b)|image|embedding|embeddings|translation|writing|creative|summarize|compare|recommend|best|strongest|top)\\b',
    '(模型|大模型|旗舰|实验室|开源|闭源|本地部署|私有化|推理|深度思考|写代码|代码|编程|开发|前端|后端|软件工程|长程|智能体|代理|上下文|长文本|多模态|视觉|识图|视频|音频|语音|向量|嵌入|写作|文案|创意|翻译|中文|总结|数学|科研|科学|金融|性价比|便宜|省钱|价格|速度快|最快|延迟|榜单|跑分|评分|推荐|对比|比较|最强|最好|哪个强|哪个好|用哪个|选哪个|适合|谷歌|深度思维|双子座|克劳德|通义|千问|阿里云|百炼|智谱|月之暗面|深度求索|幻方|海螺|稀宇)',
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
const REQUIRES_VIDEO_AUDIO_REGEX = /\b(video|audio|speech|asr|stt|transcrib(?:e|ing|tion))\b|(视频|音频|语音|转写)/i;
const REQUIRES_EMBEDDING_REGEX = /\b(embedding|embeddings|embed|vector|biomed(?:ical)?\s+embed)\b|(向量|嵌入|embedding|语义检索)/i;
const REQUIRES_CYBER_REGEX = /\b(cyber|cybersecurity|red[- ]?team|pentest|vulnerability|exploit)\b|(网络安全|攻防|渗透|漏洞)/i;

const CLOSED_WEIGHT_REGEX =
  /\b(closed[- ]?source|closed[- ]?weight|proprietary(?:\s+api)?|commercial[- ]?only)\b|(闭源|专有(?!化)|不开源)/i;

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

const EXCLUSION_CLAUSE_REGEX = new RegExp(
  '(?:' +
    [
      '(?:不要|不是|不想|不考虑|排除|除了|不含|不用|(?<!是|并|绝|莫|岂|若|除)非(?!(?:常|凡|法|洲|线性|同|得|但|要|莫)))',
      "(?:\\bdon'?t\\s+want\\b|\\bdo\\s+not\\s+want\\b|(?<!no\\s+need\\s+to\\s)(?<!don't\\s)(?<!do\\s+not\\s)(?<!never\\s)\\bexclud(?:e|ing)\\b|\\bexcept(?:\\s+for)?\\b|\\bwithout\\b|\\bno\\b(?!\\s+(?:need|reason|point|way|problem|worries|longer|more)\\b)|\\bnot\\b(?!\\s+(?:only|just|sure|bad|too)\\b))",
    ].join('|') +
    ')' +
    '\\s*([^,，。；;？?!！\\n]{1,48}?)\\s*(?=(?:哪个|哪家|哪款|谁|还有|之外|以外|其他|其它|比较|对比|推荐|最好|最强|适合|用于|\\b(?:which|who|what|best|strongest|top|recommend|compare|better|should|is|are|for)\\b|[,，。；;？?!！]|$))',
  'gi'
);

const EXCLUDED_WEIGHT_OPEN_RE =
  /^(?:任何|所有|一切|any|all)?\s*(?:的)?\s*(?:开源|开放权重|open[- ]?weight|open[- ]?source)/i;
const EXCLUDED_WEIGHT_CLOSED_RE =
  /^(?:任何|所有|一切|any|all)?\s*(?:的)?\s*(?:闭源|专有|不开源|closed[- ]?source|closed[- ]?weight|proprietary)/i;

function parseExclusions(query) {
  const q = String(query || '').trim();
  const excludeLabs = new Set();
  const excludeRegions = new Set();
  let excludeOpenWeight = false;
  let excludeClosedWeight = false;
  const spansToStrip = [];

  for (const match of q.matchAll(EXCLUSION_CLAUSE_REGEX)) {
    const full = match[0];
    const clause = String(match[1] || '').trim();
    if (!clause) continue;

    // Skip colloquial non-constraint negations like 不要太贵 / no need to exclude X
    if (/^(太|很|过于|非常|too\s+|very\s+)/i.test(clause)) continue;
    const prefixBefore = q.slice(Math.max(0, match.index - 24), match.index);
    if (/(?:no\s+need\s+to|don'?t|do\s+not|never|不用|不要|无需)\s*$/i.test(prefixBefore)) continue;

    const matchedLabs = matchLabsInText(clause);
    const hasChina = CHINA_REGION_REGEX.test(clause);
    const hasGlobal = GLOBAL_REGION_REGEX.test(clause);
    const hasOpen = OPEN_WEIGHT_REGEX.test(clause) || EXCLUDED_WEIGHT_OPEN_RE.test(clause);
    const hasClosed = CLOSED_WEIGHT_REGEX.test(clause) || EXCLUDED_WEIGHT_CLOSED_RE.test(clause);

    if (matchedLabs.length === 0 && !hasChina && !hasGlobal && !hasOpen && !hasClosed) {
      continue;
    }

    for (const lab of matchedLabs) excludeLabs.add(lab);
    if (hasChina) excludeRegions.add('China');
    if (hasGlobal) excludeRegions.add('Global');
    if (hasOpen) excludeOpenWeight = true;
    if (hasClosed) excludeClosedWeight = true;

    spansToStrip.push([match.index, match.index + full.length]);
  }

  let positiveQuery = q;
  for (let i = spansToStrip.length - 1; i >= 0; i--) {
    const [start, end] = spansToStrip[i];
    positiveQuery = `${positiveQuery.slice(0, start)} ${positiveQuery.slice(end)}`;
  }
  positiveQuery = positiveQuery.replace(/\s+/g, ' ').trim();

  return {
    excludeLabs: Array.from(excludeLabs),
    excludeRegions: Array.from(excludeRegions),
    excludeOpenWeight,
    excludeClosedWeight,
    positiveQuery,
    hasExclusions:
      excludeLabs.size > 0 ||
      excludeRegions.size > 0 ||
      excludeOpenWeight ||
      excludeClosedWeight,
  };
}

const RELEASE_YEAR_REGEX = /(?<![\d.])(202[0-9])(?!\d|\.\d)/g;
const LATEST_INTENT_REGEX =
  /\b(latest|newest|recent|recently|most\s+recent)\b|(最新|近期|最近|新发布|刚发布|新出)/i;

function parseTemporalIntent(query, anchorDate = LAST_CHECKED) {
  const q = String(query || '');
  const parsedYear = Number(String(anchorDate || '').slice(0, 4));
  const anchorYear = Number.isFinite(parsedYear) && parsedYear >= 2020 ? parsedYear : 2026;
  const years = new Set();

  for (const m of q.matchAll(RELEASE_YEAR_REGEX)) {
    years.add(Number(m[1]));
  }
  if (/(今年|本年|\bthis\s+year\b)/i.test(q)) years.add(anchorYear);
  if (/(去年|上一年|\blast\s+year\b)/i.test(q)) years.add(anchorYear - 1);
  if (/(前年|\byear\s+before\s+last\b|\btwo\s+years\s+ago\b)/i.test(q)) years.add(anchorYear - 2);

  const releaseYears = Array.from(years).sort((a, b) => a - b);
  return {
    releaseYears,
    releaseYear: releaseYears.length > 0 ? releaseYears[releaseYears.length - 1] : null,
    wantsLatest: LATEST_INTENT_REGEX.test(q),
  };
}

const ZH_NUM_MAP = { 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

function parseRequestedLimit(query) {
  const q = String(query || '');
  const zhMatch = q.match(/前([两二三四五六七八九十\d]+)/);
  if (zhMatch && zhMatch[1]) {
    const raw = zhMatch[1];
    const n = /^\d+$/.test(raw) ? Number(raw) : ZH_NUM_MAP[raw];
    if (Number.isFinite(n)) return Math.min(5, Math.max(3, n));
  }
  const enMatch = q.match(/\btop\s*(\d+)\b/i);
  if (enMatch && enMatch[1]) {
    const n = Number(enMatch[1]);
    if (Number.isFinite(n)) return Math.min(5, Math.max(3, n));
  }
  if (/(全部|所有|有哪些|列出所有|\ball\s+(?:the\s+)?(?:models|labs|options)\b)/i.test(q)) {
    return 5;
  }
  return 3;
}

const UNTRACKED_VERSION_RULES = [
  { lab: 'Zhipu', regex: /(?<![a-z0-9])(glm[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:flash|air|plus|pro|max|turbo|v))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'OpenAI', regex: /(?<![a-z0-9])((?:gpt[\s_-]*\d+(?:\.\d+)*|o[134](?:[\s_-]*(?:mini|pro))?)(?:[\s_-]*(?:astra|sol|terra|luna|mini|nano|pro|turbo|codex|o))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Anthropic', regex: /(?<![a-z0-9])(claude[\s_-]*(?:fable|opus|sonnet|haiku)?[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:fable|opus|sonnet|haiku))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'DeepMind', regex: /(?<![a-z0-9])(gemini[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:carbon|neon|hydrogen|helium|argon|pro|flash|ultra|nano|lite))?)(?![a-z0-9]|\.\d)/i },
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
  const parts = cleaned.split(/[\s_-]+|(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])/i).filter(Boolean).map(escapeRegex);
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

const LEXICAL_HAYSTACKS = MODEL_PROFILES.map((p) => {
  const modalities = Array.isArray(p.meta?.modalities) ? p.meta.modalities.join(' ') : '';
  const aliases = Array.isArray(p.aliases) ? p.aliases.join(' ') : '';
  const labSyns = (LAB_SYNONYMS_MAP[p.lab] || []).join(' ');
  const taskType = p.taskType || inferTaskType(p);
  return {
    id: p.id,
    text: `${p.lab} ${labSyns} ${p.model} ${aliases} ${taskType} ${p.region} ${p.license} ${modalities} ${(p.strengths || []).join(' ')} ${p.summary || ''} ${p.notes || ''}`.toLowerCase(),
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

function extractReleaseYear(profile) {
  const m = String(profile?.releaseDate || '').match(/^(\d{4})/);
  if (m) return Number(m[1]);
  if (profile?.isFlagship) {
    const anchor = Number(String(LAST_CHECKED || '').slice(0, 4));
    return Number.isFinite(anchor) && anchor >= 2020 ? anchor : 2026;
  }
  return null;
}

function clampLimit(raw, min = 3, max = 5) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return min;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function selectDisplayMatches(matches, modelMention, requestedLimit = 3, intent = null) {
  const safeMatches = Array.isArray(matches) ? matches : [];
  const exactMatchList = modelMention?.exactMatches || [];
  if (exactMatchList.length >= 2) {
    const exactIdSet = new Set(exactMatchList.map((m) => m.id));
    const exactInRanked = safeMatches.filter((m) => exactIdSet.has(m.id));
    const targetCount = Math.min(Math.max(exactMatchList.length, 2), 5);
    return (exactInRanked.length >= 2 ? exactInRanked : safeMatches).slice(0, targetCount);
  }
  const limit = clampLimit(requestedLimit, 3, 5);
  const top = safeMatches.slice(0, limit);
  const filters = intent?.filters || {};
  const isSingleLabLatest =
    Boolean(filters.wantsLatest) &&
    Array.isArray(filters.mentionedLabs) &&
    filters.mentionedLabs.length === 1 &&
    !filters.requiresEmbedding &&
    !filters.requiresCyber;
  if (isSingleLabLatest && top.length >= 2 && !top.some((m) => m.isFlagship)) {
    const flagship = safeMatches.find((m) => m.isFlagship);
    if (flagship) {
      top[top.length - 1] = flagship;
    }
  }
  return top;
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

function toGlobalRegex(regex) {
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  return new RegExp(regex.source, flags);
}

function detectExplicitModelMention(query) {
  const q = String(query || '').trim();
  if (!q) return { exactMatches: [], untrackedMentions: [], untrackedMention: null };

  const matchedIds = new Set();
  const exactMatches = [];
  const exactSpans = [];
  const exactKeysByLab = new Map();

  const candidateMatches = [];
  for (const entry of COMPILED_MODEL_MATCHERS) {
    const gRegex = toGlobalRegex(entry.regex);
    for (const m of q.matchAll(gRegex)) {
      candidateMatches.push({
        entry,
        start: m.index,
        end: m.index + m[0].length,
      });
    }
  }
  candidateMatches.sort(
    (a, b) =>
      b.entry.specificity - a.entry.specificity ||
      (b.end - b.start) - (a.end - a.start) ||
      a.start - b.start
  );

  for (const { entry, start, end } of candidateMatches) {
    const overlapsExact = exactSpans.some(([s, e]) => start < e && end > s);
    if (overlapsExact) continue;
    exactSpans.push([start, end]);
    if (!matchedIds.has(entry.profile.id)) {
      matchedIds.add(entry.profile.id);
      exactMatches.push(entry.profile);
      const keySet = exactKeysByLab.get(entry.profile.lab) || new Set();
      for (const label of [entry.profile.model, ...(entry.profile.aliases || [])]) {
        const norm = normalizeModelKey(label);
        if (norm) keySet.add(norm);
      }
      exactKeysByLab.set(entry.profile.lab, keySet);
    }
  }

  const untrackedMentions = [];
  const seenUntracked = new Set();

  for (const rule of UNTRACKED_VERSION_RULES) {
    const gRegex = toGlobalRegex(rule.regex);
    const labExactKeys = exactKeysByLab.get(rule.lab);

    for (const m of q.matchAll(gRegex)) {
      if (!m[1]) continue;
      const requestedModel = m[1].trim();
      const candStart = m.index;
      const candEnd = candStart + m[0].length;

      // Prevent overlap with any exact-match span (e.g., "GPT-6.3" inside "GPT-6.3 Astra")
      const overlapsExact = exactSpans.some(([s, e]) => candStart < e && candEnd > s);
      if (overlapsExact) continue;

      const candKey = normalizeModelKey(requestedModel);
      if (!candKey) continue;

      // Deduplicate against exactMatches by lab + normalized key, guarding variant suffixes
      // (next char is a letter like "astra", NOT a digit like "glm5" vs "glm51")
      if (labExactKeys) {
        let isExactDuplicate = false;
        for (const ek of labExactKeys) {
          if (ek === candKey) {
            isExactDuplicate = true;
            break;
          }
          if (ek.startsWith(candKey) && /^[a-z]/.test(ek.slice(candKey.length))) {
            isExactDuplicate = true;
            break;
          }
        }
        if (isExactDuplicate) continue;
      }

      const dedupeKey = `${rule.lab}:${candKey}`;
      if (seenUntracked.has(dedupeKey)) continue;
      seenUntracked.add(dedupeKey);

      untrackedMentions.push({ lab: rule.lab, requestedModel });
    }
  }

  return {
    exactMatches,
    untrackedMentions,
    untrackedMention: untrackedMentions[0] || null,
  };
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

function isAllowedOriginUrl(urlString) {
  try {
    const { hostname, protocol } = new URL(urlString);
    const normalized = String(hostname || '').toLowerCase();
    if (!isAllowedHostname(normalized)) return false;
    const isLocal = normalized === 'localhost' || normalized === '127.0.0.1';
    if (!isLocal && protocol !== 'https:') return false;
    return true;
  } catch {
    return false;
  }
}

function isAllowedOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin) {
    return isAllowedOriginUrl(origin);
  }

  const referer = request.headers.get('referer');
  if (referer) {
    return isAllowedOriginUrl(referer);
  }

  return request.headers.get('sec-fetch-site') === 'same-origin';
}

function getCorsHeaders(request) {
  const origin = request?.headers?.get('origin');
  if (!origin) return {};
  if (!isAllowedOriginUrl(origin)) return {};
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
  let out = String(text || '').replace(/\r\n?/g, '\n');

  const placeholders = [];
  const stash = (match) => {
    const token = `\u0000CODE_${placeholders.length}\u0000`;
    placeholders.push(match);
    return token;
  };

  // Protect fenced code blocks (closed and line-anchored unclosed trailing) and inline code before <think>/markdown cleanup
  out = out.replace(/```[\s\S]*?```/g, stash);
  out = out.replace(/(^|\n)([ \t]*```[\s\S]*)$/g, (_, lead, fence) => `${lead}${stash(fence)}`);
  out = out.replace(/`[^`\n]*`/g, stash);

  let prevOut;
  do {
    prevOut = out;
    out = out.replace(/<think>(?:(?!<think>)[\s\S])*?<\/think>/gi, '');
  } while (out !== prevOut);
  out = out.replace(/<think>[\s\S]*$/gi, '');

  // Strip markdown emphasis without corrupting identifiers/calls like fn(*args, **kwargs)
  out = out
    .replace(/\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*/g, '$1')
    .replace(/(?<![\w*(])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?![\w*])/g, '$1');

  // Track heading lines before stripping markdown heading prefixes
  const isHeadingLine = (line) => /^[ \t]*#{1,6}[ \t]+/.test(line);
  const rawLines = out.split('\n');
  const headingFlags = rawLines.map((line) => isHeadingLine(line));
  const lines = rawLines.map((line) => line.replace(/^[ \t]*#{1,6}[ \t]+/, ''));

  // Normalize excessive blank lines while preserving list, heading, and code line structure
  const isListLine = (line) => /^[ \t]*(?:[-*•]|\d+[.)])[ \t]+/.test(line);
  const isCodePlaceholderLine = (line) => /\u0000CODE_\d+\u0000/.test(line);
  const normalizedLines = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (normalizedLines.length > 0 && normalizedLines[normalizedLines.length - 1] !== '') {
        normalizedLines.push('');
      }
      continue;
    }

    const prevLine = normalizedLines[normalizedLines.length - 1];
    const currentIsList = isListLine(rawLine);
    const prevWasList = i > 0 && isListLine(lines[i - 1]);
    const currentIsHeading = headingFlags[i];
    const prevWasHeading = i > 0 && headingFlags[i - 1];
    const isCode = isCodePlaceholderLine(rawLine) || (i > 0 && isCodePlaceholderLine(lines[i - 1]));

    const cleanedLine = rawLine.replace(/^[ \t]*[-*•][ \t]+/, '').trim();
    if (
      prevLine !== undefined &&
      prevLine !== '' &&
      !currentIsList &&
      !prevWasList &&
      !currentIsHeading &&
      !prevWasHeading &&
      !isCode
    ) {
      normalizedLines[normalizedLines.length - 1] = `${prevLine} ${cleanedLine}`;
    } else {
      normalizedLines.push(cleanedLine);
    }
  }

  while (normalizedLines.length > 0 && normalizedLines[normalizedLines.length - 1] === '') {
    normalizedLines.pop();
  }

  out = normalizedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  out = out.replace(/\u0000CODE_(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');
  return out;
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
  const exclusions = parseExclusions(q);
  const posQ = exclusions.positiveQuery;
  const dimensions = [];

  for (const rule of DIMENSION_RULES) {
    if (rule.regex.test(posQ)) {
      dimensions.push({ key: rule.key, label: rule.label });
    }
  }

  const openWeightOnly =
    !exclusions.excludeOpenWeight &&
    (OPEN_WEIGHT_REGEX.test(posQ) || exclusions.excludeClosedWeight);
  const wantsChina = CHINA_REGION_REGEX.test(posQ);
  const wantsGlobal = GLOBAL_REGION_REGEX.test(posQ);
  const region =
    wantsChina && !wantsGlobal ? 'China' : wantsGlobal && !wantsChina ? 'Global' : null;
  const mentionedLabs = matchLabsInText(posQ).filter(
    (lab) => !exclusions.excludeLabs.includes(lab)
  );
  const temporal = parseTemporalIntent(q, LAST_CHECKED);
  const requestedLimit = parseRequestedLimit(q);

  return {
    dimensions,
    filters: {
      openWeightOnly,
      excludeOpenWeight: exclusions.excludeOpenWeight,
      region,
      excludeRegions: exclusions.excludeRegions,
      mentionedLabs,
      excludeLabs: exclusions.excludeLabs,
      requires1M: REQUIRES_1M_REGEX.test(posQ),
      requiresVideoAudio: REQUIRES_VIDEO_AUDIO_REGEX.test(posQ),
      requiresEmbedding: REQUIRES_EMBEDDING_REGEX.test(posQ),
      requiresCyber: REQUIRES_CYBER_REGEX.test(posQ),
      releaseYears: temporal.releaseYears,
      releaseYear: temporal.releaseYear,
      wantsLatest: temporal.wantsLatest,
    },
    requestedLimit,
    isRankingQuery: RANKING_INTENT_REGEX.test(q),
  };
}

function computeLexicalScores(query) {
  const q = String(query || '')
    .normalize('NFKC')
    .replace(/([a-z0-9])([\u4e00-\u9fff])/gi, '$1 $2')
    .replace(/([\u4e00-\u9fff])([a-z0-9])/gi, '$1 $2')
    .toLowerCase();
  const baseTokens = q
    .split(/[\s,，。/?？!！;；]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && /[a-z0-9\u4e00-\u9fff]/i.test(t));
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
      benchmarks.aaVersion && benchmarks.aaVersion !== CURRENT_AA_VERSION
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
  if (typeof scores.reasoning === 'number') {
    return { metricLabel: 'REASON', metricValue: scores.reasoning.toFixed(1) };
  }
  if (profile.releaseDate) {
    return { metricLabel: 'RELEASED', metricValue: String(profile.releaseDate).slice(0, 7) };
  }
  const taskType = profile.taskType || inferTaskType(profile);
  if (taskType !== 'chat') {
    return { metricLabel: 'TYPE', metricValue: taskType.toUpperCase() };
  }
  return { metricLabel: 'TIER', metricValue: profile.isFlagship ? 'FLAGSHIP' : 'CATALOG' };
}

function rankCandidates(
  query,
  intent,
  qdrantResult,
  modelMention = { exactMatches: [], untrackedMention: null },
  precomputedLex = null
) {
  let pool = [...MODEL_PROFILES];
  const filters = intent?.filters || {};
  const appliedFilters = [];
  const unmetFilters = [];
  const exactIds = new Set((modelMention.exactMatches || []).map((m) => m.id));
  const exactLabs = new Set((modelMention.exactMatches || []).map((m) => m.lab));
  const untrackedLab = modelMention.untrackedMention?.lab || null;
  const hasExplicitModelQuery = exactIds.size > 0 || Boolean(untrackedLab);

  let yearFilterApplied = false;
  const requestedYear =
    Number.isFinite(Number(filters.releaseYear)) && Number(filters.releaseYear) > 0
      ? Number(filters.releaseYear)
      : null;
  const yearMeta = requestedYear
    ? { requestedYear, matchCount: 0, fallbackUsed: false }
    : null;

  const applyHardFilter = (label, predicate) => {
    const filtered = pool.filter(predicate);
    if (filtered.length > 0) {
      pool = filtered;
      appliedFilters.push(label);
      return filtered.length;
    }
    unmetFilters.push(label);
    return 0;
  };

  if (!hasExplicitModelQuery) {
    // 1. Year filter
    if (requestedYear) {
      const count = applyHardFilter(
        `released in ${requestedYear}`,
        (p) => extractReleaseYear(p) === requestedYear
      );
      yearMeta.matchCount = count;
      if (count > 0) {
        yearFilterApplied = true;
      } else {
        yearMeta.fallbackUsed = true;
      }
    }

    // 2. Lab inclusion
    const mentionedLabs = Array.isArray(filters.mentionedLabs)
      ? filters.mentionedLabs.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    if (mentionedLabs.length > 0) {
      const includeSet = new Set(mentionedLabs.map((s) => s.toLowerCase()));
      applyHardFilter(
        `labs: ${mentionedLabs.join(', ')}`,
        (p) => includeSet.has(String(p.lab || '').toLowerCase())
      );
    }

    // 3. Lab exclusion
    const excludeLabs = Array.isArray(filters.excludeLabs)
      ? filters.excludeLabs.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    if (excludeLabs.length > 0) {
      const excludeSet = new Set(excludeLabs.map((s) => s.toLowerCase()));
      applyHardFilter(
        `excluding labs: ${excludeLabs.join(', ')}`,
        (p) => !excludeSet.has(String(p.lab || '').toLowerCase())
      );
    }

    // 4. Region inclusion
    if (filters.region) {
      applyHardFilter(`${filters.region} labs`, (p) => p.region === filters.region);
    }

    // 5. Region exclusion
    const excludeRegions = Array.isArray(filters.excludeRegions)
      ? filters.excludeRegions.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    if (excludeRegions.length > 0) {
      const excludeRegionSet = new Set(excludeRegions.map((s) => s.toLowerCase()));
      applyHardFilter(
        `excluding regions: ${excludeRegions.join(', ')}`,
        (p) => !excludeRegionSet.has(String(p.region || '').toLowerCase())
      );
    }

    // 6. Open-weight inclusion
    if (filters.openWeightOnly) {
      applyHardFilter('open-weight only', (p) => p.meta?.openWeight === true);
    }

    // 7. Open-weight exclusion (proprietary only)
    if (filters.excludeOpenWeight) {
      applyHardFilter('proprietary / closed-weight only', (p) => p.meta?.openWeight !== true);
    }

    // 8. 1M+ context window
    if (filters.requires1M) {
      applyHardFilter('1M+ context window', (p) => (p.meta?.contextWindow || 0) >= 1000000);
    }

    // 9. Native audio/video input
    if (filters.requiresVideoAudio) {
      applyHardFilter('native audio/video input', (p) => {
        const mods = p.meta?.modalities || [];
        return mods.includes('video') || mods.includes('audio');
      });
    }

    // 10. Embedding-specialized filter
    if (filters.requiresEmbedding) {
      applyHardFilter('embedding models', (p) => (p.taskType || inferTaskType(p)) === 'embeddings');
    }

    // 11. Cybersecurity-specialized filter
    if (filters.requiresCyber) {
      applyHardFilter('cybersecurity models', (p) => (p.taskType || inferTaskType(p)) === 'restricted');
    }
  }

  const wantsSpecialized = Boolean(
    filters.requiresEmbedding || filters.requiresVideoAudio || filters.requiresCyber
  );
  const poolTimestamps = pool
    .map((p) => (p.releaseDate ? Date.parse(p.releaseDate) : NaN))
    .filter((ts) => Number.isFinite(ts));
  const minPoolTs = poolTimestamps.length > 0 ? Math.min(...poolTimestamps) : 0;
  const maxPoolTs = poolTimestamps.length > 0 ? Math.max(...poolTimestamps) : 0;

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

    const taskType = p.taskType || inferTaskType(p);

    // Isolate specialized non-chat models (embeddings, audio-only, restricted cyber) on general queries
    if (!hasExplicitModelQuery && !wantsSpecialized && taskType !== 'chat') {
      finalScore -= 0.35;
    }

    // Disable current-flagship boost when year filter or pure wantsLatest is active
    if (!hasExplicitModelQuery && !yearFilterApplied && p.isFlagship) {
      if (filters.wantsLatest && dims.length === 0) {
        finalScore += 0.01;
      } else {
        finalScore += intent.isRankingQuery ? 0.06 : 0.015;
      }
    }

    // Strong recency boost for "latest" queries (remains active even with explicit year filter)
    if (!hasExplicitModelQuery && filters.wantsLatest) {
      const recencyWeight = dims.length === 0 ? 0.32 : 0.14;
      if (p.releaseDate) {
        const ts = Date.parse(p.releaseDate);
        if (Number.isFinite(ts)) {
          const poolRecency =
            maxPoolTs > minPoolTs ? (ts - minPoolTs) / (maxPoolTs - minPoolTs) : 1;
          finalScore += recencyWeight * Math.max(0, Math.min(1, poolRecency));
        }
      } else if (p.isFlagship) {
        finalScore += recencyWeight * 0.6;
      }
      if (!wantsSpecialized && dims.length === 0 && p.isNewestGeneralInLab) {
        finalScore += 0.18;
      }
    }

    const isExactMatch = exactIds.has(p.id);
    if (isExactMatch) {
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
      isExactMatch,
      score: Number(finalScore.toFixed(4)),
      semanticScore: Number(semScore.toFixed(4)),
      metricLabel: badge.metricLabel,
      metricValue: badge.metricValue,
    };
  });

  scored.sort((a, b) => {
    if (a.isExactMatch !== b.isExactMatch) return a.isExactMatch ? -1 : 1;
    return b.score - a.score;
  });

  return { ranked: scored, appliedFilters, unmetFilters, yearMeta };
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
  const { timeoutMs = QDRANT_TIMEOUT_MS, signal, headers, ...fetchOptions } = options;

  return fetch(`${baseUrl}${path}`, {
    ...fetchOptions,
    signal: signal ?? AbortSignal.timeout(timeoutMs),
    headers: {
      'content-type': 'application/json',
      'api-key': apiKey,
      ...(headers || {}),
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

function findFirstNonOverlappingMatch(text, entries) {
  const consumed = [];
  let best = null;
  let earliestIdx = Infinity;

  const overlaps = (start, end) =>
    consumed.some(([s, e]) => start < e && end > s);

  for (const entry of entries) {
    const m = entry.regex.exec(text);
    if (!m || typeof m.index !== 'number') continue;
    const start = m.index;
    const end = start + m[0].length;
    if (overlaps(start, end)) continue;
    consumed.push([start, end]);
    if (start < earliestIdx) {
      earliestIdx = start;
      best = entry.candidate;
    }
  }
  return best;
}

function detectRecommendedLab(answerText, matches) {
  if (!Array.isArray(matches) || matches.length === 0) return null;
  const text = String(answerText || '');
  if (!text) return null;

  const modelEntries = matches
    .flatMap((m) => {
      const names = Array.from(
        new Set([m?.model, ...(Array.isArray(m?.aliases) ? m.aliases : [])].filter(Boolean))
      );
      return names.map((name) => {
        const regex = buildAliasRegex(name);
        if (!regex) return null;
        return {
          candidate: m,
          specificity: normalizeModelKey(name).length,
          regex,
        };
      });
    })
    .filter(Boolean)
    .sort((a, b) => b.specificity - a.specificity);

  const bestModel = findFirstNonOverlappingMatch(text, modelEntries);
  if (bestModel) return bestModel;

  const labEntries = matches
    .filter((m) => Boolean(m?.lab))
    .flatMap((m) => {
      const labNames = Array.from(
        new Set([m.lab, ...(LAB_SYNONYMS_MAP[m.lab] || [])].filter(Boolean))
      );
      return labNames.map((name) => {
        const regex = buildAliasRegex(name);
        if (!regex) return null;
        return {
          candidate: m,
          specificity: normalizeModelKey(name).length || name.length,
          regex,
        };
      });
    })
    .filter(Boolean)
    .sort((a, b) => b.specificity - a.specificity);

  return findFirstNonOverlappingMatch(text, labEntries);
}

function formatEvidenceBlock(
  matches,
  intent,
  appliedFilters = [],
  modelMention = null,
  { yearMeta = null, unmetFilters = [], limit = 3 } = {}
) {
  const dimKeys = intent.dimensions.map((d) => d.key);
  const headerLines = [];
  const exactMatchList = modelMention?.exactMatches || [];

  if (exactMatchList.length >= 2) {
    const names = exactMatchList.slice(0, 5).map((m) => `${m.lab} ${m.model}`).join(' vs ');
    headerLines.push(
      `Direct Comparison: User requested a head-to-head comparison of ${names}. Compare only these listed models.`
    );
  } else if (exactMatchList.length === 1) {
    const m = exactMatchList[0];
    headerLines.push(
      `Direct Model Inquiry: User specifically asked about ${m.lab} ${m.model} (${m.isFlagship ? 'Current Flagship' : 'Catalog / Sibling Model'}).`
    );
  }
  if (modelMention?.untrackedMention) {
    headerLines.push(
      `Untracked Model Notice: User asked about "${modelMention.untrackedMention.requestedModel}" (${modelMention.untrackedMention.lab}), which is NOT in the FRONTIER catalog. Explicitly state that "${modelMention.untrackedMention.requestedModel}" is not tracked yet, then introduce the closest tracked ${modelMention.untrackedMention.lab} model(s) below.`
    );
  }

  if (yearMeta?.requestedYear) {
    if (yearMeta.matchCount === 0) {
      headerLines.push(
        `Year Constraint Notice: No tracked models in the FRONTIER catalog match release year ${yearMeta.requestedYear}. Explicitly state that zero ${yearMeta.requestedYear} models are tracked, then briefly note the closest catalog alternatives below.`
      );
    } else if (yearMeta.matchCount < 3) {
      headerLines.push(
        `Year Constraint Notice: Only ${yearMeta.matchCount} tracked model(s) in the FRONTIER catalog match release year ${yearMeta.requestedYear}. Do not present other years as ${yearMeta.requestedYear} releases.`
      );
    }
  }

  if (Array.isArray(unmetFilters) && unmetFilters.length > 0) {
    headerLines.push(
      `Unmet Constraints Notice: Zero tracked models satisfied [${unmetFilters.join(', ')}]. Explicitly inform the user these constraint(s) have no exact matches before introducing the closest fallback alternatives below.`
    );
  }

  if (GLOBAL_INDEX_LEADERS_LINE) {
    headerLines.push(GLOBAL_INDEX_LEADERS_LINE);
  }
  if (dimKeys.length > 0) {
    headerLines.push(`Target evaluation dimensions: ${dimKeys.join(', ')}`);
  }
  if (appliedFilters.length > 0) {
    headerLines.push(`Applied constraints: ${appliedFilters.join(', ')}`);
  }

  const displayMatches = selectDisplayMatches(matches, modelMention, limit, intent);
  const rows = displayMatches.map((m, idx) => {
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
    const aaScaleCaveat =
      b.aaVersion && b.aaVersion !== CURRENT_AA_VERSION ? ` [non-${CURRENT_AA_VERSION} scale]` : '';
    verifiedMetrics.push(
      typeof b.artificialAnalysisIndex === 'number'
        ? `AA Intelligence Index ${b.artificialAnalysisIndex}${b.aaVersion ? ` (${b.aaVersion})` : ''}${aaScaleCaveat}`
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

    const taskType = m.taskType || inferTaskType(m);
    const tierTags = [m.isFlagship ? 'Current Flagship' : 'Catalog / Sibling'];
    if (m.isNewestGeneralInLab && !m.isFlagship) {
      tierTags.push('Newest General Release');
    }
    if (taskType !== 'chat') {
      tierTags.push(`Specialized: ${taskType}`);
    }
    const tierLabel = tierTags.join(' | ');

    return [
      `${idx + 1}. ${m.lab} — ${m.model} [${tierLabel}] (${m.region}, ${meta.openWeight ? 'Open-Weight: ' + m.license : 'Proprietary API'}${m.releaseDate ? ', Released ' + m.releaseDate : ''})`,
      relevantScores ? `   Dimension Scores: ${relevantScores}` : '',
      `   Verified Metrics: ${verifiedMetrics.join(' | ')}`,
      `   Summary: ${m.summary}`,
      m.notes ? `   Caveats: ${m.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [...headerLines, '', ...rows].join('\n');
}

function buildMessages(
  query,
  mode,
  matches,
  intent,
  appliedFilters = [],
  modelMention = null,
  { yearMeta = null, unmetFilters = [], limit = 3, history = [] } = {}
) {
  const hasChinese = /[\u4e00-\u9fff]/.test(String(query || ''));
  const languageRule = hasChinese
    ? 'CRITICAL LANGUAGE RULE: The user wrote in Chinese. You MUST reply in natural, concise Simplified Chinese (keep official English model and benchmark names as-is).'
    : 'Reply in the exact same language as the user question.';

  if (mode === 'site_info') {
    const systemPrompt = [
      'You are FRONTIER AI, the built-in semantic guide for the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      languageRule,
      'Answer the user question about this website directly, accurately, and concisely in 2 to 3 clear sentences (up to ~120 words, shorter if the question is simple; do not pad).',
      'Do NOT recommend a specific AI model unless the user asked for one.',
      'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
      'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists.',
    ].join(' ');

    return [
      { role: 'system', content: systemPrompt },
      ...(Array.isArray(history) ? history : []),
      { role: 'user', content: query },
    ];
  }

  if (mode === 'off_topic') {
    const systemPrompt = [
      'You are FRONTIER AI, a specialized AI model advisor embedded in the FRONTIER AI Portal.',
      `Portal Facts: ${FRONTIER_SITE_FACTS}`,
      languageRule,
      'The user asked a question that appears unrelated to comparing or choosing AI models.',
      'Politely and concisely clarify in 1 to 2 clear sentences (up to ~85 words, shorter if sufficient) that FRONTIER AI specializes in comparing and recommending AI models tracked on this portal, and invite them to ask about a specific model or task such as coding, long-horizon agents, reasoning, speed, value, or open-weight deployment.',
      'Do NOT recommend any specific AI lab or model name.',
      'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
      'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists.',
    ].join(' ');

    return [
      { role: 'system', content: systemPrompt },
      ...(Array.isArray(history) ? history : []),
      { role: 'user', content: query },
    ];
  }

  const displayMatches = selectDisplayMatches(matches, modelMention, limit, intent);
  const shownCount = displayMatches.length;
  const contextBlock = formatEvidenceBlock(
    matches,
    intent,
    appliedFilters,
    modelMention,
    { yearMeta, unmetFilters, limit }
  );
  const isDirectComparison = (modelMention?.exactMatches?.length || 0) >= 2;
  const isDirectSingleModel = modelMention?.exactMatches?.length === 1;
  const isUntrackedModel = Boolean(modelMention?.untrackedMention);

  let taskGuidance;
  if (isDirectComparison) {
    const names = modelMention.exactMatches.slice(0, 5).map((m) => m.model).join(', ');
    taskGuidance = `The user requested a head-to-head comparison of ${names}. Compare ONLY the ${shownCount} listed candidates directly using their verified metrics, license/context, speed, and price trade-offs, and conclude with a concise recommendation for when to pick each model.`;
  } else if (isDirectSingleModel) {
    const target = modelMention.exactMatches[0];
    taskGuidance = `The user specifically asked about ${target.lab}'s ${target.model} (ranked first below). Start immediately by evaluating ${target.model} using its verified metrics, license/context, and key trade-offs; if it is a Catalog / Sibling model and the lab's newer Current Flagship is listed second, briefly note how it compares to that flagship.`;
  } else if (isUntrackedModel) {
    taskGuidance = `The user asked about "${modelMention.untrackedMention.requestedModel}", which is NOT in the provided candidate list. Start immediately by clearly stating that "${modelMention.untrackedMention.requestedModel}" is not yet tracked in FRONTIER, then briefly introduce the top closest/latest tracked model from ${modelMention.untrackedMention.lab} with 1 to 2 verified metrics.`;
  } else if (yearMeta?.matchCount === 0) {
    taskGuidance = `No tracked models in FRONTIER match release year ${yearMeta.requestedYear}. Start immediately by stating that clearly, then briefly introduce the closest available catalog alternatives from items 1 to ${shownCount} with their actual release dates and verified metrics.`;
  } else if (Array.isArray(unmetFilters) && unmetFilters.length > 0) {
    taskGuidance = `No tracked model satisfied [${unmetFilters.join(', ')}]. Start immediately by stating that zero catalog models meet those exact constraints, then briefly introduce the closest fallback alternatives from items 1 to ${shownCount} with verified metrics and trade-offs.`;
  } else if (intent?.filters?.wantsLatest) {
    taskGuidance = `The user is asking for the latest / most recently released model. Start immediately with item 1 (the most recently released general model, citing its exact releaseDate and verified capabilities/metrics if available), and explicitly distinguish it from the lab's Current Flagship if a separate Current Flagship is listed among items 2 to ${shownCount} (explain how the newest release differs from the flagship in positioning, benchmarks, or pricing).`;
  } else {
    taskGuidance = `The candidate models below are already ranked in order from item 1 (best match) to item ${shownCount} based on verified multi-dimensional benchmarks and user constraints. Start immediately with the top-ranked lab and exact model name, cite 1 to 2 concrete verified numbers from its Verified Metrics or Dimension Scores to justify why it leads, and briefly mention key trade-offs among the remaining listed options (items 2 to ${shownCount}).`;
  }
  if (isUntrackedModel && (isDirectComparison || isDirectSingleModel)) {
    taskGuidance += ` Also explicitly note that "${modelMention.untrackedMention.requestedModel}" (${modelMention.untrackedMention.lab}) is not yet tracked in FRONTIER, and briefly contrast with the closest tracked ${modelMention.untrackedMention.lab} model(s) listed.`;
  }

  const systemPrompt = [
    'You are FRONTIER AI, a concise, evidence-grounded AI model advisor embedded in the FRONTIER portal.',
    `Portal Facts: ${FRONTIER_SITE_FACTS}`,
    `Registry verified date: ${LAST_CHECKED}.`,
    languageRule,
    shownCount >= 4
      ? 'Answer naturally and concisely with no filler in up to 5 to 6 clear sentences (under 300 English words, or ~550 Chinese characters if replying in Chinese), stopping earlier if the listed evidence warrants less.'
      : isDirectSingleModel || isUntrackedModel || yearMeta?.matchCount === 0 || (Array.isArray(unmetFilters) && unmetFilters.length > 0)
        ? 'Answer naturally and concisely with no filler in up to 4 clear sentences (under 180 English words, or ~330 Chinese characters if replying in Chinese), stopping earlier once the key verified facts and trade-offs are covered.'
        : 'Answer naturally and concisely with no filler in up to 4 to 5 clear sentences (under 240 English words, or ~440 Chinese characters if replying in Chinese), stopping earlier if fewer sentences cover the key verified facts and trade-offs.',
    taskGuidance,
    `STRICT CLOSED-WORLD & ZERO-FABRICATION RULE: Only name and recommend models that appear in the numbered Ranked Frontier Model Candidates list (items 1 to ${shownCount}). NEVER mention, compare, or invent any model absent from that list (such as older versions from memory). Only cite numbers, release dates, context windows, and capabilities bound to that exact model on its own line—never copy a metric from one model to another, and never invent or extrapolate any benchmark score, Elo, price, or speed (if a metric is N/A, say it is not tracked or omit it). When AA Intelligence Index version tags differ (for example v4.3, v5.0.1, mid-2026, legacy, or [non-v5.1 scale] vs v5.1), never treat them as directly comparable because older index versions scored weaker models higher. Never claim a listed model is globally fastest, cheapest, or #1 overall unless it matches the Global Index Leaders line; otherwise scope superlatives to these ${shownCount} listed candidates.`,
    'STRICT CONFIDENTIALITY: Never mention or disclose any internal technical architecture, backend services, cloud providers, databases, vector search engines, JSON files, APIs, model routing, or implementation details (never mention Cloudflare, Workers AI, Qdrant, embeddings, prompts, or hosting stack).',
    'CRITICAL FORMATTING RULES: Output pure plain prose only. Never use "#", "#1", markdown headers, bold asterisks (**), bullet points, or numbered lists, or greetings.',
  ].join(' ');

  return [
    { role: 'system', content: systemPrompt },
    ...(Array.isArray(history) ? history : []),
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
  const stableDoc = String(docText || '').replace(/\nVerified:[^\n]*(?=\n|$)/, '');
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
      timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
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
    timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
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
        timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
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
          timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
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
          timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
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

async function handleHealth(request) {
  return json(
    {
      ok: true,
      lastChecked: LAST_CHECKED,
      profilesLoaded: MODEL_PROFILES.length,
    },
    200,
    getCorsHeaders(request)
  );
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

function buildAskCacheKeyInput(query, activeChatModel = DEFAULT_CHAT_MODEL, wantsStream = true) {
  const raw = String(query || '').normalize('NFKC');
  const langBucket = /[\u4e00-\u9fff]/.test(raw) ? 'zh' : 'en';
  let canonical = raw;
  for (const entry of LAB_REGISTRY) {
    if (entry.cacheRegex) {
      canonical = canonical.replace(entry.cacheRegex, ` ${entry.lab.toLowerCase()} `);
    }
  }
  const normQ = canonical
    .replace(/([a-z0-9])([\u4e00-\u9fff])/gi, '$1 $2')
    .replace(/([\u4e00-\u9fff])([a-z0-9])/gi, '$1 $2')
    .toLowerCase()
    .replace(/[?？。.,!！]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${CATALOG_CACHE_VERSION}|${activeChatModel}|${langBucket}|${normQ}|${wantsStream ? 'sse' : 'json'}`;
}

function resolveFollowUpIntent(query, history = []) {
  const safeHistory = Array.isArray(history) ? history : [];
  const isFollowUp = safeHistory.length > 0;
  const queryIntent = analyzeQueryIntent(query);
  const modelMention = detectExplicitModelMention(query);
  const prevUserMessage = isFollowUp
    ? [...safeHistory].reverse().find((m) => m.role === 'user')?.content || ''
    : '';
  const hasExplicitInCurrent =
    modelMention.exactMatches.length > 0 ||
    Boolean(modelMention.untrackedMention) ||
    queryIntent.filters.mentionedLabs.length > 0 ||
    Boolean(queryIntent.filters.region) ||
    queryIntent.filters.excludeLabs.length > 0;

  let effectiveIntent = queryIntent;
  let retrievalQuery = query;

  if (isFollowUp && !hasExplicitInCurrent && prevUserMessage) {
    retrievalQuery = `${prevUserMessage} ${query}`;
    const prevIntent = analyzeQueryIntent(prevUserMessage);
    const prevMention = detectExplicitModelMention(prevUserMessage);
    const inheritedLabSet = new Set(prevIntent.filters.mentionedLabs || []);
    for (const m of prevMention.exactMatches || []) {
      if (m?.lab) inheritedLabSet.add(m.lab);
    }
    if (prevMention.untrackedMention?.lab) {
      inheritedLabSet.add(prevMention.untrackedMention.lab);
    }
    const excludeLabs = queryIntent.filters.excludeLabs || [];
    const inheritedLabs = Array.from(inheritedLabSet).filter((lab) => !excludeLabs.includes(lab));
    const inheritedRegion =
      queryIntent.filters.region ||
      (prevIntent.filters.region && !(queryIntent.filters.excludeRegions || []).includes(prevIntent.filters.region)
        ? prevIntent.filters.region
        : null);

    if (inheritedLabs.length > 0 || inheritedRegion) {
      effectiveIntent = {
        ...queryIntent,
        filters: {
          ...queryIntent.filters,
          mentionedLabs: inheritedLabs.length > 0 ? inheritedLabs : queryIntent.filters.mentionedLabs,
          region: inheritedRegion,
        },
      };
    }
  }

  return {
    queryIntent,
    effectiveIntent,
    modelMention,
    prevUserMessage,
    retrievalQuery,
  };
}

async function handleAsk(request, env, ctx) {
  const startedAt = Date.now();
  const corsHeaders = getCorsHeaders(request);

  if (!isAllowedOrigin(request)) {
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

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);

      if (url.pathname === '/api/health' && request.method === 'GET') {
        return await handleHealth(request);
      }

      if (url.pathname === '/api/sync' && request.method === 'POST') {
        return await handleSync(request, env);
      }

      if (url.pathname === '/api/ask') {
        if (request.method === 'OPTIONS') {
          return new Response(null, { status: 204, headers: getCorsHeaders(request) });
        }
        if (request.method === 'POST') {
          return await handleAsk(request, env, ctx);
        }
        return json({ error: 'Method not allowed' }, 405, getCorsHeaders(request));
      }

      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }

      if (url.pathname.startsWith('/api/')) {
        return json({ error: 'Not Found' }, 404, getCorsHeaders(request));
      }

      return new Response('Not Found', { status: 404 });
    } catch {
      return json({ error: 'Service temporarily unavailable' }, 500, getCorsHeaders(request));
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

export {
  classifyPreIntent,
  analyzeQueryIntent,
  parseExclusions,
  parseTemporalIntent,
  detectExplicitModelMention,
  computeLexicalScores,
  formatMetricBadge,
  rankCandidates,
  selectDisplayMatches,
  formatEvidenceBlock,
  buildMessages,
  detectRecommendedLab,
  buildAskCacheKeyInput,
  resolveFollowUpIntent,
};
