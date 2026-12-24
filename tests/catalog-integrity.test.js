import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MODEL_PROFILES,
  FLAGSHIP_PROFILES,
  CATALOG_PROFILES,
  normalizeModelKey,
} from '../src/data/modelProfiles.js';

test('catalog has 10 flagship profiles and unique numeric IDs across all profiles', () => {
  assert.equal(FLAGSHIP_PROFILES.length, 10);
  assert.ok(CATALOG_PROFILES.length >= 30);
  const ids = new Set();
  for (const p of MODEL_PROFILES) {
    assert.equal(typeof p.id, 'number', `Missing numeric id on ${p.model}`);
    assert.ok(!ids.has(p.id), `Duplicate id ${p.id} on ${p.model}`);
    ids.add(p.id);
  }
});

test('all profiles have valid YYYY-MM-DD releaseDate and no bare single-word generic alias like "helium"', () => {
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const p of MODEL_PROFILES) {
    assert.match(String(p.releaseDate || ''), dateRe, `Invalid releaseDate on ${p.lab} ${p.model}`);
    assert.ok(!p.aliases.includes('helium'), `Bare generic alias "helium" must not exist on ${p.model}`);
  }
});

test('no cross-model normalized alias collisions across all profiles', () => {
  const seen = new Map();
  for (const p of MODEL_PROFILES) {
    for (const alias of p.aliases || []) {
      const key = normalizeModelKey(alias);
      if (!key) continue;
      if (seen.has(key)) {
        assert.fail(`Alias collision "${alias}" (${key}) between ${seen.get(key)} and ${p.lab} ${p.model}`);
      }
      seen.set(key, `${p.lab} ${p.model}`);
    }
  }
});
