import {
  LAST_CHECKED,
  CURRENT_AA_VERSION,
} from '../src/data/modelProfiles.js';
import {
  LAB_REGISTRY,
  inferTaskType,
} from '../src/data/labRegistry.js';
import {
  DEFAULT_CHAT_MODEL,
  FRONTIER_SITE_FACTS,
  CATALOG_CACHE_VERSION,
  GLOBAL_INDEX_LEADERS_LINE,
} from './config.js';
import { selectDisplayMatches } from './matching.js';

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

export {
  sanitizeOutputText,
  formatEvidenceBlock,
  buildMessages,
  buildAskCacheKeyInput,
};
