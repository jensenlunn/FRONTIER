import {
  MODEL_PROFILES,
  LAST_CHECKED,
} from '../src/data/modelProfiles.js';
import {
  json,
  isAllowedOrigin,
  getCorsHeaders,
} from './httpSecurity.js';
import {
  classifyPreIntent,
  analyzeQueryIntent,
  parseExclusions,
  parseTemporalIntent,
  resolveFollowUpIntent,
} from './intent.js';
import {
  detectExplicitModelMention,
  computeLexicalScores,
  selectDisplayMatches,
  detectRecommendedLab,
} from './matching.js';
import {
  formatMetricBadge,
  rankCandidates,
} from './ranking.js';
import {
  formatEvidenceBlock,
  buildMessages,
  buildAskCacheKeyInput,
} from './prompting.js';
import {
  syncQdrantIndex,
  handleSync,
} from './qdrantSync.js';
import { handleAsk } from './askHandler.js';

async function handleHealth(request, env) {
  return json(
    {
      ok: true,
      lastChecked: LAST_CHECKED,
      profilesLoaded: MODEL_PROFILES.length,
    },
    200,
    getCorsHeaders(request, env)
  );
}

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);

      if (url.pathname === '/api/health' && request.method === 'GET') {
        return await handleHealth(request, env);
      }

      if (url.pathname === '/api/sync' && request.method === 'POST') {
        return await handleSync(request, env);
      }

      if (url.pathname === '/api/ask') {
        if (request.method === 'OPTIONS') {
          return new Response(null, { status: 204, headers: getCorsHeaders(request, env) });
        }
        if (request.method === 'POST') {
          return await handleAsk(request, env, ctx);
        }
        return json({ error: 'Method not allowed' }, 405, getCorsHeaders(request, env));
      }

      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }

      if (url.pathname.startsWith('/api/')) {
        return json({ error: 'Not Found' }, 404, getCorsHeaders(request, env));
      }

      return new Response('Not Found', { status: 404 });
    } catch {
      return json({ error: 'Service temporarily unavailable' }, 500, getCorsHeaders(request, env));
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
  isAllowedOrigin,
  getCorsHeaders,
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
