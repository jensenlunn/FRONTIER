/**
 * FRONTIER — Canonical Lab Registry (Single Source of Truth)
 *
 * Shared across:
 *  - `src/data/modelProfiles.js` (bilingual Qdrant document enrichment & taskType)
 *  - `worker/index.js` (LAB_RULES, AI_DOMAIN_REGEX, LEXICAL_HAYSTACKS,
 *    detectRecommendedLab, and synonym-aware cache key canonicalization)
 */

export const LAB_REGISTRY = [
  {
    lab: 'OpenAI',
    displaySynonyms: ['OpenAI', 'ChatGPT', 'GPT', '开放人工智能'],
    matchRegex:
      /(?<![a-z0-9])(?:open\s*ai|chat\s*gpt|gpt(?:[\s_-]*\d+(?:\.\d+)*)?|o[1345](?:[\s_-]*(?:mini|pro))?(?!\s+(?:test|exam|grade|visa|status)))(?![a-z0-9])|开放人工智能/i,
    cacheRegex: /(?<![a-z0-9])(?:open\s*ai|chat\s*gpt)(?![a-z0-9])|开放人工智能/gi,
  },
  {
    lab: 'Anthropic',
    displaySynonyms: ['Anthropic', 'Claude', '克劳德'],
    matchRegex:
      /(?<![a-z0-9])(?:anthropic|claude(?:[\s_-]*(?:fable|opus|sonnet|haiku)?[\s_-]*\d+(?:\.\d+)*)?|(?:opus|sonnet|haiku|fable)[\s_-]*\d+(?:\.\d+)*)(?![a-z0-9])|克劳德/i,
    cacheRegex: /(?<![a-z0-9])anthropic(?![a-z0-9])|克劳德/gi,
  },
  {
    lab: 'DeepMind',
    displaySynonyms: ['Google', 'Google DeepMind', 'DeepMind', '谷歌', '深度思维', 'Gemini', 'Gemma', '双子座'],
    matchRegex:
      /(?<![a-z0-9])(?:google(?:\s*(?:deep\s*mind|ai))?|deep\s*mind|gemini(?:[\s_-]*\d+(?:\.\d+)*)?|embeddinggemma|gemma(?:[\s_-]*\d+(?:\.\d+)*)?)(?![a-z0-9])|谷歌|深度思维|双子座/i,
    cacheRegex:
      /(?<![a-z0-9])(?:google\s*deep\s*mind|google\s*ai|deep\s*mind|google)(?![a-z0-9])|谷歌|深度思维/gi,
  },
  {
    lab: 'xAI',
    displaySynonyms: ['xAI', 'Grok', '马斯克AI'],
    matchRegex: /(?<![a-z0-9])(?:x\.?ai|grok(?:[\s_-]*\d+(?:\.\d+)*)?)(?![a-z0-9])|马斯克\s*ai/i,
    cacheRegex: /(?<![a-z0-9])x\.?ai(?![a-z0-9])|马斯克\s*ai/gi,
  },
  {
    lab: 'Mistral',
    displaySynonyms: ['Mistral', 'Voxtral', 'Codestral', 'Devstral', 'Magistral', 'Mixtral'],
    matchRegex:
      /(?<![a-z0-9])(?:mistral|voxtral|devstral|magistral|mixtral|codestral|pixtral|ministral)(?:[\s_-]*(?:large|medium|small|flash|nano)?[\s_-]*\d+(?:\.\d+)*)?(?![a-z0-9])/i,
    cacheRegex: /(?<![a-z0-9])mistral(?:\s*ai)?(?![a-z0-9])/gi,
  },
  {
    lab: 'DeepSeek',
    displaySynonyms: ['DeepSeek', '深度求索', '幻方'],
    matchRegex:
      /(?<![a-z0-9])(?:deepseek(?:[\s_-]*[vr]?\d+(?:\.\d+)*)?|ds[\s_-]*[vr]\d+(?:\.\d+)*)(?![a-z0-9])|深度求索|幻方/i,
    cacheRegex: /(?<![a-z0-9])deepseek(?![a-z0-9])|深度求索|幻方/gi,
  },
  {
    lab: 'Qwen',
    displaySynonyms: ['Qwen', 'Alibaba Cloud', 'Tongyi', '通义千问', '千问', '阿里云', '阿里', '百炼'],
    matchRegex:
      /(?<![a-z0-9])(?:qwen(?:[\s_-]*\d+(?:\.\d+)*)?|qwq(?:[\s_-]*\d+[a-z]*)?|qvq(?:[\s_-]*\d+[a-z]*)?|tongyi|alibaba(?:\s*(?:cloud|ai|qwen|model|llm)))(?![a-z0-9])|通义千问|通义|千问|阿里云|百炼|阿里(?!巴巴|速卖通|国际站)/i,
    cacheRegex:
      /(?<![a-z0-9])(?:alibaba\s*cloud|tongyi|qwen)(?![a-z0-9])|通义千问|通义|千问|阿里云|阿里(?!巴巴|速卖通|国际站)/gi,
  },
  {
    lab: 'Kimi',
    displaySynonyms: ['Kimi', 'Moonshot', 'Moonshot AI', '月之暗面'],
    matchRegex: /(?<![a-z0-9])(?:kimi(?:[\s_-]*k\d+(?:\.\d+)*)?|moonshot(?:\s*ai)?)(?![a-z0-9])|月之暗面/i,
    cacheRegex: /(?<![a-z0-9])(?:moonshot(?:\s*ai)?|kimi)(?![a-z0-9])|月之暗面/gi,
  },
  {
    lab: 'Zhipu',
    displaySynonyms: ['Zhipu', 'Zhipu AI', 'Z.ai', 'GLM', '智谱', '智谱清言'],
    matchRegex:
      /(?<![a-z0-9])(?:zhipu(?:\s*ai)?|z\.ai|zai|chat\s*glm|glm(?:[\s_-]*\d+(?:\.\d+)*)?)(?![a-z0-9])|智谱(?:清言|ai)?/i,
    cacheRegex: /(?<![a-z0-9])(?:zhipu(?:\s*ai)?|z\.ai|zai)(?![a-z0-9])|智谱(?:清言|ai)?/gi,
  },
  {
    lab: 'MiniMax',
    displaySynonyms: ['MiniMax', 'Hailuo', '海螺', '海螺AI', '稀宇'],
    matchRegex:
      /(?<![a-z0-9])(?:mini\s*max(?:[\s_-]*m\d+(?:\.\d+)*)?|hailuo(?:\s*ai)?)(?![a-z0-9])|海螺(?:[\s_-]*(?:ai|m\d+(?:\.\d+)*))?|稀宇(?:科技)?/i,
    cacheRegex: /(?<![a-z0-9])(?:mini\s*max|hailuo(?:\s*ai)?)(?![a-z0-9])|海螺(?:\s*ai)?|稀宇(?:科技)?/gi,
  },
];

export const LAB_SYNONYMS_MAP = Object.fromEntries(
  LAB_REGISTRY.map((entry) => [entry.lab, entry.displaySynonyms])
);

export function inferTaskType(profile) {
  const explicit = profile?.meta?.taskType || profile?.taskType;
  if (typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim().toLowerCase();
  }
  const mods = Array.isArray(profile?.meta?.modalities)
    ? profile.meta.modalities.map((m) => String(m || '').toLowerCase())
    : [];
  if (mods.length > 0 && mods.every((m) => m === 'embeddings' || m === 'embedding')) {
    return 'embeddings';
  }
  if (mods.length > 0 && mods.every((m) => m === 'audio' || m === 'speech')) {
    return 'audio';
  }
  const blob = `${profile?.model || ''} ${profile?.summary || ''} ${profile?.notes || ''}`.toLowerCase();
  if (/\b(cybersecurity|restricted\s+access|restricted\s+tier|defensive\s+security)\b/.test(blob)) {
    return 'restricted';
  }
  return 'chat';
}
