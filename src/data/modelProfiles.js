import { FLAGSHIP_MODELS, LAST_CHECKED } from './flagshipModels.js';
import benchmarksData from './benchmarks.json';
import { CATALOG_MODELS, CATALOG_UPDATED_AT } from './catalog/index.js';

/**
 * FRONTIER — Unified model profile registry for Qdrant vector indexing & FRONTIER AI RAG.
 *
 * - `benchmarks.json` + `flagshipModels.js` remain the single source of truth for the
 *   10 daily-verified flagship models displayed on the 3D homepage.
 * - `catalog/*.json` (via `catalog/index.js`) extends the semantic search / Qdrant index with sibling,
 *   mid-tier, open-weight, and previous-generation models without affecting homepage morphs.
 */
export const BENCHMARK_SOURCES = Array.isArray(benchmarksData?.sources)
  ? benchmarksData.sources
  : [];

// Single source of truth for the active Artificial Analysis Intelligence Index scale.
export const CURRENT_AA_VERSION = 'v5.1';

// Optional fallback overrides for catalog/*.json records missing explicit aaVersion.
// All verified version tags are now persisted directly inside each per-lab shard.
const CATALOG_AA_VERSION_MAP = {};

export function normalizeModelKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
    .trim();
}

function hydrateProfile(item, isFlagship) {
  const modelName = isFlagship
    ? FLAGSHIP_MODELS[item.lab] || item.model || item.lab
    : item.model || item.lab;

  const baseAliases = Array.isArray(item.aliases) ? item.aliases : [];
  const autoAliases = [
    modelName.toLowerCase(),
    normalizeModelKey(modelName),
    `${item.lab} ${modelName}`.toLowerCase(),
  ];

  const seenNormalizedAliases = new Set();
  const dedupedAliases = [];
  for (const raw of [...baseAliases, ...autoAliases]) {
    const cleaned = String(raw || '').trim().toLowerCase();
    if (!cleaned) continue;
    const norm = normalizeModelKey(cleaned);
    if (!norm || seenNormalizedAliases.has(norm)) continue;
    seenNormalizedAliases.add(norm);
    dedupedAliases.push(cleaned);
  }

  const rawBenchmarks = item.benchmarks || {};
  const hasAaScore = typeof rawBenchmarks.artificialAnalysisIndex === 'number';
  const resolvedAaVersion = hasAaScore
    ? rawBenchmarks.aaVersion ||
      (isFlagship ? CURRENT_AA_VERSION : CATALOG_AA_VERSION_MAP[item.id] || 'legacy')
    : null;
  const benchmarks = hasAaScore
    ? { ...rawBenchmarks, aaVersion: resolvedAaVersion }
    : rawBenchmarks;

  return {
    ...item,
    model: modelName,
    isFlagship,
    benchmarks,
    aliases: dedupedAliases,
    license: item.meta?.license || item.license || 'Proprietary API',
    region: item.meta?.region || item.region || (item.stage === 2 ? 'China' : 'Global'),
    lastChecked: isFlagship ? LAST_CHECKED : item.lastChecked || CATALOG_UPDATED_AT || LAST_CHECKED,
  };
}

export const FLAGSHIP_PROFILES = (benchmarksData?.models || []).map((item) =>
  hydrateProfile(item, true)
);

const flagshipKeys = new Set(
  FLAGSHIP_PROFILES.map((p) => `${p.lab.toLowerCase()}::${normalizeModelKey(p.model)}`)
);

export const CATALOG_PROFILES = (CATALOG_MODELS)
  .map((item) => hydrateProfile(item, false))
  .filter((p) => !flagshipKeys.has(`${p.lab.toLowerCase()}::${normalizeModelKey(p.model)}`));

export const MODEL_PROFILES = [...FLAGSHIP_PROFILES, ...CATALOG_PROFILES];

export function buildProfileDocument(profile) {
  const modalities = Array.isArray(profile.meta?.modalities)
    ? profile.meta.modalities.join(', ')
    : 'text';
  const openTag = profile.meta?.openWeight ? 'Open-Weight (self-hostable)' : 'Proprietary API';
  const tierTag = profile.isFlagship ? 'Current Flagship' : 'Catalog / Sibling Model';
  const ctxWindow =
    typeof profile.meta?.contextWindow === 'number'
      ? profile.meta.contextWindow >= 1000000
        ? `${(profile.meta.contextWindow / 1000000).toFixed(2).replace(/\.00$/, '')}M tokens`
        : `${Math.round(profile.meta.contextWindow / 1000)}K tokens`
      : '';

  return [
    `Lab: ${profile.lab} (${profile.region})`,
    `Model: ${profile.model} [${tierTag}]`,
    profile.aliases?.length ? `Aliases: ${profile.aliases.join(', ')}` : '',
    profile.releaseDate ? `Released: ${profile.releaseDate}` : '',
    `Access: ${openTag} — ${profile.license}`,
    ctxWindow ? `Context Window: ${ctxWindow}` : '',
    `Modalities: ${modalities}`,
    `Strengths: ${(profile.strengths || []).join(', ')}`,
    typeof profile.benchmarks?.artificialAnalysisIndex === 'number'
      ? `AA Index: ${profile.benchmarks.artificialAnalysisIndex} (${profile.benchmarks.aaVersion || 'legacy'})`
      : '',
    `Summary: ${profile.summary || ''}`,
    profile.notes ? `Trade-offs: ${profile.notes}` : '',
    `Verified: ${profile.lastChecked}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export { FLAGSHIP_MODELS, LAST_CHECKED };
export default MODEL_PROFILES;
