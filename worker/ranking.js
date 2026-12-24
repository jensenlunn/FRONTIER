import {
  MODEL_PROFILES,
  CURRENT_AA_VERSION,
  normalizeModelKey,
} from '../src/data/modelProfiles.js';
import { inferTaskType } from '../src/data/labRegistry.js';
import { extractReleaseYear, computeLexicalScores } from './matching.js';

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

export {
  formatMetricBadge,
  rankCandidates,
};
