import { FLAGSHIP_MODELS, LAST_CHECKED } from './flagshipModels.js';
import benchmarksData from './benchmarks.json';
import catalogData from './catalogModels.json';

/**
 * FRONTIER — Unified model profile registry for Qdrant vector indexing & FRONTIER AI RAG.
 *
 * - `benchmarks.json` + `flagshipModels.js` remain the single source of truth for the
 *   10 daily-verified flagship models displayed on the 3D homepage.
 * - `catalogModels.json` extends the semantic search / Qdrant index with sibling,
 *   mid-tier, open-weight, and previous-generation models without affecting homepage morphs.
 */
export const BENCHMARK_SOURCES = Array.isArray(benchmarksData?.sources)
  ? benchmarksData.sources
  : [];

// Verified AA Intelligence Index version tags for older catalogModels.json records
// whose raw scores predate the current v5.1 scale used by benchmarks.json flagships.
const CATALOG_AA_VERSION_MAP = {
  103: 'v4.3',     // GLM-5.3-Flash
  110: 'v4.3',     // Kimi K3
  121: 'v5.0.1',   // Gemini 4 Hydrogen
  123: 'mid-2026', // Grok 4.6
  126: 'v5.1',     // Mistral 5 Nano
};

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

  const dedupedAliases = Array.from(
    new Set(
      [...baseAliases, ...autoAliases]
        .map((a) => String(a || '').trim().toLowerCase())
        .filter(Boolean)
    )
  );

  const rawBenchmarks = item.benchmarks || {};
  const hasAaScore = typeof rawBenchmarks.artificialAnalysisIndex === 'number';
  const resolvedAaVersion = hasAaScore
    ? rawBenchmarks.aaVersion ||
      (isFlagship ? 'v5.1' : CATALOG_AA_VERSION_MAP[item.id] || 'legacy')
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
    lastChecked: isFlagship ? LAST_CHECKED : item.lastChecked || catalogData?.updatedAt || LAST_CHECKED,
  };
}

export const FLAGSHIP_PROFILES = (benchmarksData?.models || []).map((item) =>
  hydrateProfile(item, true)
);

const flagshipKeys = new Set(
  FLAGSHIP_PROFILES.map((p) => `${p.lab.toLowerCase()}::${normalizeModelKey(p.model)}`)
);

export const CATALOG_PROFILES = (catalogData?.models || [])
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
