import { FLAGSHIP_MODELS, LAST_CHECKED } from './flagshipModels.js';
import benchmarksData from './benchmarks.json';

/**
 * FRONTIER — Benchmark-grounded model profiles hydrated from benchmarks.json
 * and flagshipModels.js (single source of truth for names & verification date).
 */
export const BENCHMARK_SOURCES = Array.isArray(benchmarksData?.sources)
  ? benchmarksData.sources
  : [];

export const MODEL_PROFILES = (benchmarksData?.models || []).map((item) => ({
  ...item,
  model: FLAGSHIP_MODELS[item.lab] || item.model || item.lab,
  license: item.meta?.license || 'Proprietary API',
  region: item.meta?.region || (item.stage === 2 ? 'China' : 'Global'),
  lastChecked: LAST_CHECKED,
}));

export function buildProfileDocument(profile) {
  const modalities = Array.isArray(profile.meta?.modalities)
    ? profile.meta.modalities.join(', ')
    : 'text';
  const openTag = profile.meta?.openWeight ? 'Open-Weight (self-hostable)' : 'Proprietary API';

  return [
    `Lab: ${profile.lab} (${profile.region})`,
    `Flagship Model: ${profile.model}`,
    `Access: ${openTag} — ${profile.license}`,
    `Modalities: ${modalities}`,
    `Strengths: ${(profile.strengths || []).join(', ')}`,
    `Summary: ${profile.summary || ''}`,
    profile.notes ? `Trade-offs: ${profile.notes}` : '',
    `Verified: ${profile.lastChecked}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export { FLAGSHIP_MODELS, LAST_CHECKED };
export default MODEL_PROFILES;
