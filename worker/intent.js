import { LAST_CHECKED } from '../src/data/modelProfiles.js';
import { matchLabsInText } from './config.js';
import { detectExplicitModelMention } from './matching.js';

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

const SITE_META_STRONG_REGEX = /(这个|这|本)(网站|站点|网页|页面)|what\s+is\s+(this\s+)?(site|website|page|portal|frontier)/i;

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

export {
  SITE_META_REGEX,
  SITE_META_STRONG_REGEX,
  AI_DOMAIN_REGEX,
  DIMENSION_RULES,
  RANKING_INTENT_REGEX,
  OPEN_WEIGHT_REGEX,
  CHINA_REGION_REGEX,
  GLOBAL_REGION_REGEX,
  REQUIRES_1M_REGEX,
  REQUIRES_VIDEO_AUDIO_REGEX,
  REQUIRES_EMBEDDING_REGEX,
  REQUIRES_CYBER_REGEX,
  CLOSED_WEIGHT_REGEX,
  parseExclusions,
  parseTemporalIntent,
  parseRequestedLimit,
  classifyPreIntent,
  analyzeQueryIntent,
  resolveFollowUpIntent,
};
