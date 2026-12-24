import openai from './openai.json';
import anthropic from './anthropic.json';
import deepmind from './deepmind.json';
import xai from './xai.json';
import mistral from './mistral.json';
import deepseek from './deepseek.json';
import qwen from './qwen.json';
import kimi from './kimi.json';
import zhipu from './zhipu.json';
import minimax from './minimax.json';

/**
 * FRONTIER — Per-lab catalog barrel.
 * Plain static ES imports ensure identical compatibility across Vite, Node.js,
 * and Cloudflare Workers (wrangler/esbuild) without import.meta.glob.
 */
export const CATALOG_SHARDS = [
  openai,
  anthropic,
  deepmind,
  xai,
  mistral,
  deepseek,
  qwen,
  kimi,
  zhipu,
  minimax,
];

export const CATALOG_MODELS = CATALOG_SHARDS.flatMap((shard) =>
  Array.isArray(shard?.models) ? shard.models : []
).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));

export const CATALOG_UPDATED_AT = CATALOG_SHARDS.reduce((latest, shard) => {
  const d = typeof shard?.updatedAt === 'string' ? shard.updatedAt : '';
  return d > latest ? d : latest;
}, '');
