import {
  MODEL_PROFILES,
  LAST_CHECKED,
  buildProfileDocument,
  normalizeModelKey,
} from '../src/data/modelProfiles.js';
import {
  DEFAULT_COLLECTION,
  DEFAULT_EMBED_MODEL,
  QDRANT_TIMEOUT_MS,
  QDRANT_SYNC_TIMEOUT_MS,
  SCROLL_PAGE_SIZE,
  SCROLL_MAX_PAGES,
  UPSERT_BATCH_SIZE,
  DELETE_BATCH_SIZE,
  sha256Hex,
  canonicalizeForHash,
} from './config.js';
import {
  json,
  timingSafeEqual,
} from './httpSecurity.js';
import { embedTexts } from './aiClient.js';

function normalizeQdrantUrl(raw) {
  return String(raw || '').trim().replace(/\/+$/, '');
}

async function qdrantFetch(env, path, options = {}) {
  const baseUrl = normalizeQdrantUrl(env.QDRANT_URL);
  const apiKey = String(env.QDRANT_API_KEY || '').trim();
  if (!baseUrl || !apiKey) {
    return null;
  }
  const { timeoutMs = QDRANT_TIMEOUT_MS, signal, headers, ...fetchOptions } = options;

  return fetch(`${baseUrl}${path}`, {
    ...fetchOptions,
    signal: signal ?? AbortSignal.timeout(timeoutMs),
    headers: {
      'content-type': 'application/json',
      'api-key': apiKey,
      ...(headers || {}),
    },
  });
}

async function searchQdrantScores(env, vector, limit = Math.max(24, MODEL_PROFILES.length)) {
  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const res = await qdrantFetch(
    env,
    `/collections/${encodeURIComponent(collection)}/points/search`,
    {
      method: 'POST',
      body: JSON.stringify({
        vector,
        limit,
        with_payload: ['model'],
      }),
    }
  );

  if (!res || !res.ok) {
    return null;
  }

  const body = await res.json();
  if (!body || !Array.isArray(body.result) || body.result.length === 0) {
    return null;
  }

  const idScoreMap = new Map();
  const modelScoreMap = new Map();
  let topScore = 0;

  for (const hit of body.result) {
    const score = typeof hit.score === 'number' ? hit.score : 0;
    if (hit.id !== undefined && hit.id !== null) {
      idScoreMap.set(Number(hit.id), score);
    }
    const modelKey = normalizeModelKey(hit.payload?.model);
    if (modelKey) {
      modelScoreMap.set(modelKey, score);
    }
    if (score > topScore) topScore = score;
  }

  return { idScoreMap, modelScoreMap, topScore };
}

function buildPointPayload(profile, contentHash) {
  return {
    id: profile.id,
    lab: profile.lab,
    model: profile.model,
    isFlagship: Boolean(profile.isFlagship),
    aliases: profile.aliases || [],
    releaseDate: profile.releaseDate || null,
    region: profile.region,
    stage: profile.stage,
    url: profile.url,
    license: profile.license,
    meta: profile.meta || {},
    scores: profile.scores || {},
    benchmarks: profile.benchmarks || {},
    strengths: profile.strengths || [],
    summary: profile.summary || '',
    notes: profile.notes || '',
    lastChecked: profile.lastChecked,
    ...(contentHash ? { contentHash } : {}),
  };
}

async function computePointContentHash(profile, docText, embedModel) {
  // Exclude volatile lastChecked so daily date bumps do not invalidate unchanged models
  const stableDoc = String(docText || '').replace(/\nVerified:[^\n]*(?=\n|$)/, '');
  const stablePayload = buildPointPayload(profile);
  delete stablePayload.lastChecked;
  delete stablePayload.contentHash;
  const canonical = JSON.stringify(
    canonicalizeForHash({ embedModel, doc: stableDoc, payload: stablePayload })
  );
  return sha256Hex(canonical);
}

async function scrollExistingHashes(env, collection) {
  const hashMap = new Map();
  let offset = undefined;
  const encodedCollection = encodeURIComponent(collection);

  for (let page = 0; page < SCROLL_MAX_PAGES; page++) {
    const reqBody = {
      limit: SCROLL_PAGE_SIZE,
      with_payload: ['contentHash'],
      with_vector: false,
    };
    if (offset !== undefined && offset !== null) {
      reqBody.offset = offset;
    }

    const res = await qdrantFetch(env, `/collections/${encodedCollection}/points/scroll`, {
      method: 'POST',
      timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
      body: JSON.stringify(reqBody),
    });
    if (!res || !res.ok) {
      return { ok: false, hashMap, complete: false, status: res?.status || 502 };
    }

    const body = await res.json();
    const pts = body?.result?.points;
    if (!Array.isArray(pts)) {
      return { ok: false, hashMap, complete: false, status: 502 };
    }

    for (const pt of pts) {
      const numId = Number(pt.id);
      if (!Number.isFinite(numId)) continue;
      const existingHash =
        typeof pt.payload?.contentHash === 'string' ? pt.payload.contentHash : null;
      hashMap.set(numId, existingHash);
    }

    offset = body?.result?.next_page_offset;
    if (offset === null || offset === undefined) {
      return { ok: true, hashMap, complete: true };
    }
  }

  return { ok: false, hashMap, complete: false, status: 500 };
}

async function syncQdrantIndex(env, { force = false } = {}) {
  if (!env.AI) {
    return { ok: false, status: 503, error: 'AI service is not configured.' };
  }
  if (!normalizeQdrantUrl(env.QDRANT_URL) || !env.QDRANT_API_KEY) {
    return { ok: false, status: 503, error: 'Index backend is not configured.' };
  }

  const collection = env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
  const encodedCollection = encodeURIComponent(collection);
  const embedModel = env.EMBED_MODEL || DEFAULT_EMBED_MODEL;

  // Step 1: Inspect collection BEFORE calling Workers AI so Qdrant errors never waste embeddings
  const checkRes = await qdrantFetch(env, `/collections/${encodedCollection}`, {
    method: 'GET',
    timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
  });
  let collectionExisted = true;
  if (!checkRes) {
    return { ok: false, status: 502, error: 'Failed to inspect index collection.' };
  }
  if (checkRes.status === 404) {
    collectionExisted = false;
  } else if (!checkRes.ok) {
    return { ok: false, status: 502, error: 'Failed to inspect index collection.' };
  }

  // Step 2: Scroll existing point IDs + contentHash for incremental diff (skipped on force or new collection)
  let existingHashes = new Map();
  let scrollComplete = false;
  if (collectionExisted && !force) {
    const scroll = await scrollExistingHashes(env, collection);
    if (!scroll.ok) {
      return { ok: false, status: scroll.status || 502, error: 'Failed to read existing index state.' };
    }
    existingHashes = scroll.hashMap;
    scrollComplete = scroll.complete;
  } else if (collectionExisted && force) {
    // Even on force, scroll IDs to allow stale-ID cleanup if scroll succeeds
    const scroll = await scrollExistingHashes(env, collection);
    if (scroll.ok) {
      existingHashes = scroll.hashMap;
      scrollComplete = scroll.complete;
    }
  }

  // Step 3: Compute deterministic content hashes and partition into changed vs skipped
  const prepared = await Promise.all(
    MODEL_PROFILES.map(async (profile) => {
      const doc = buildProfileDocument(profile);
      const contentHash = await computePointContentHash(profile, doc, embedModel);
      return { profile, doc, contentHash };
    })
  );

  const toUpsert = prepared.filter(
    ({ profile, contentHash }) =>
      force || !collectionExisted || existingHashes.get(Number(profile.id)) !== contentHash
  );
  const skipped = prepared.length - toUpsert.length;

  const incomingIds = new Set(prepared.map(({ profile }) => Number(profile.id)));
  const staleIds =
    collectionExisted && scrollComplete && incomingIds.size > 0
      ? Array.from(existingHashes.keys()).filter((id) => !incomingIds.has(id))
      : [];

  // Step 4: Embed & upsert ONLY new or modified points
  let vectorSize = null;
  if (toUpsert.length > 0) {
    const vectors = await embedTexts(
      env,
      toUpsert.map((item) => item.doc)
    );
    vectorSize = vectors[0]?.length || null;

    if (!vectorSize || vectors.length !== toUpsert.length) {
      return { ok: false, status: 500, error: 'Failed to generate embeddings.' };
    }

    if (!collectionExisted) {
      const createRes = await qdrantFetch(env, `/collections/${encodedCollection}`, {
        method: 'PUT',
        timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
        body: JSON.stringify({
          vectors: {
            size: vectorSize,
            distance: 'Cosine',
          },
        }),
      });
      if (!createRes || !createRes.ok) {
        return { ok: false, status: 502, error: 'Failed to initialize index collection.' };
      }
      collectionExisted = true;
    }

    const points = toUpsert.map((item, idx) => ({
      id: item.profile.id,
      vector: vectors[idx],
      payload: buildPointPayload(item.profile, item.contentHash),
    }));

    for (let i = 0; i < points.length; i += UPSERT_BATCH_SIZE) {
      const batch = points.slice(i, i + UPSERT_BATCH_SIZE);
      const upsertRes = await qdrantFetch(
        env,
        `/collections/${encodedCollection}/points?wait=true`,
        {
          method: 'PUT',
          timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
          body: JSON.stringify({ points: batch }),
        }
      );
      if (!upsertRes || !upsertRes.ok) {
        return { ok: false, status: 502, error: 'Failed to update index records.' };
      }
    }
  }

  // Step 5: Delete stale points removed from catalog (guarded by scroll completion & sanity cap)
  let deleted = 0;
  const safeToDelete =
    staleIds.length > 0 && (force || staleIds.length <= Math.max(10, incomingIds.size));
  if (safeToDelete) {
    for (let i = 0; i < staleIds.length; i += DELETE_BATCH_SIZE) {
      const batch = staleIds.slice(i, i + DELETE_BATCH_SIZE);
      const delRes = await qdrantFetch(
        env,
        `/collections/${encodedCollection}/points/delete?wait=true`,
        {
          method: 'POST',
          timeoutMs: QDRANT_SYNC_TIMEOUT_MS,
          body: JSON.stringify({ points: batch }),
        }
      );
      if (!delRes || !delRes.ok) {
        return { ok: false, status: 502, error: 'Failed to prune stale index records.' };
      }
      deleted += batch.length;
    }
  }

  return {
    ok: true,
    status: 200,
    collection,
    indexed: MODEL_PROFILES.length,
    updated: toUpsert.length,
    skipped,
    deleted,
    forced: Boolean(force),
    vectorSize,
    lastChecked: LAST_CHECKED,
  };
}

async function handleSync(request, env) {
  const secret = String(env.SYNC_SECRET || '').trim();
  if (!secret) {
    return json({ error: 'Sync endpoint is not configured.' }, 503);
  }

  const auth = request.headers.get('authorization') || '';
  if (!timingSafeEqual(auth, `Bearer ${secret}`)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const url = new URL(request.url);
  let force = url.searchParams.get('force') === 'true';
  if (!force && (request.headers.get('content-type') || '').includes('application/json')) {
    try {
      const body = await request.json();
      if (body?.force === true) force = true;
    } catch {
      // ignore empty/invalid optional body
    }
  }

  const result = await syncQdrantIndex(env, { force });
  if (!result.ok) {
    return json({ error: result.error }, result.status || 500);
  }
  return json(
    {
      ok: true,
      indexed: result.indexed,
      updated: result.updated,
      skipped: result.skipped,
      deleted: result.deleted,
      forced: result.forced,
      lastChecked: result.lastChecked,
    },
    200
  );
}

export {
  normalizeQdrantUrl,
  qdrantFetch,
  searchQdrantScores,
  canonicalizeForHash,
  buildPointPayload,
  computePointContentHash,
  scrollExistingHashes,
  syncQdrantIndex,
  handleSync,
};
