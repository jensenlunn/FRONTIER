import {
  MODEL_PROFILES,
  LAST_CHECKED,
  normalizeModelKey,
} from '../src/data/modelProfiles.js';
import {
  LAB_SYNONYMS_MAP,
  inferTaskType,
} from '../src/data/labRegistry.js';

const UNTRACKED_VERSION_RULES = [
  { lab: 'Zhipu', regex: /(?<![a-z0-9])(glm[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:flash|air|plus|pro|max|turbo|v))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'OpenAI', regex: /(?<![a-z0-9])((?:gpt[\s_-]*\d+(?:\.\d+)*|o[134](?:[\s_-]*(?:mini|pro))?)(?:[\s_-]*(?:astra|sol|terra|luna|mini|nano|pro|turbo|codex|o))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Anthropic', regex: /(?<![a-z0-9])(claude[\s_-]*(?:fable|opus|sonnet|haiku)?[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:fable|opus|sonnet|haiku))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'DeepMind', regex: /(?<![a-z0-9])(gemini[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:carbon|neon|hydrogen|helium|argon|pro|flash|ultra|nano|lite))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'xAI', regex: /(?<![a-z0-9])(grok[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:fast|mini|heavy|code))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Mistral', regex: /(?<![a-z0-9])((?:mistral|devstral|magistral)[\s_-]*(?:large|medium|small|flash|nano)?[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:flash|nano|large|medium|small))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'DeepSeek', regex: /(?<![a-z0-9])(deepseek[\s_-]*(?:v|r)\d+(?:\.\d+)*(?:[\s_-]*(?:pro|flash|lite|zero|coder))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Qwen', regex: /(?<![a-z0-9])(qwen[\s_-]*\d+(?:\.\d+)*(?:[\s_-]*(?:max|plus|turbo|flash|coder|vl|\d+b(?:[\s_-]*a\d+b)?))?)(?![a-z0-9]|\.\d)/i },
  { lab: 'Kimi', regex: /(?<![a-z0-9])(kimi[\s_-]*k\d+(?:\.\d+)*(?:[\s_-]*(?:pro|thinking|vl|flash))?)(?![a-z0-9]|\.\d)/i },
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

export {
  UNTRACKED_VERSION_RULES,
  escapeRegex,
  buildAliasRegex,
  toGlobalRegex,
  LEXICAL_HAYSTACKS,
  COMPILED_MODEL_MATCHERS,
  extractReleaseYear,
  clampLimit,
  selectDisplayMatches,
  detectExplicitModelMention,
  computeLexicalScores,
  findFirstNonOverlappingMatch,
  detectRecommendedLab,
};
