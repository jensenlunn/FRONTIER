import test from 'node:test';
import assert from 'node:assert/strict';

import workerDefault, * as workerMod from '../worker/index.js';
import { MODEL_PROFILES, buildProfileDocument } from '../src/data/modelProfiles.js';

const {
  classifyPreIntent,
  analyzeQueryIntent,
  parseExclusions,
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
  isAllowedOrigin,
  getCorsHeaders,
} = workerMod;

function newestGeneralInLab(lab) {
  return MODEL_PROFILES.find((p) => p.lab === lab && p.isNewestGeneralInLab);
}

function flagshipInLab(lab) {
  return MODEL_PROFILES.find((p) => p.lab === lab && p.isFlagship);
}

function newestSpecializedInLab(lab, taskType) {
  return MODEL_PROFILES.filter((p) => p.lab === lab && p.taskType === taskType).sort((a, b) =>
    String(b.releaseDate || '').localeCompare(String(a.releaseDate || ''))
  )[0];
}

test('exports pure advisor helpers alongside default Worker fetch/scheduled handler', () => {
  assert.equal(typeof workerDefault?.fetch, 'function');
  assert.equal(typeof workerDefault?.scheduled, 'function');
  assert.equal(typeof analyzeQueryIntent, 'function');
  assert.equal(typeof rankCandidates, 'function');
  assert.equal(typeof buildAskCacheKeyInput, 'function');
  assert.equal(typeof resolveFollowUpIntent, 'function');
  assert.equal(typeof isAllowedOrigin, 'function');
  assert.equal(typeof getCorsHeaders, 'function');
});

test('LAB_RULES maps google, deepmind, and 谷歌 identically to DeepMind', () => {
  for (const q of ['google最新的模型', 'deepmind最新的模型', '谷歌最新的模型', 'Google DeepMind latest model']) {
    const intent = analyzeQueryIntent(q);
    assert.deepEqual(intent.filters.mentionedLabs, ['DeepMind'], `Failed for query: ${q}`);
    assert.equal(intent.filters.wantsLatest, true, `wantsLatest should be true for: ${q}`);
  }
});

test('LAB_RULES covers all 10 labs EN/ZH/product-family aliases without common false positives', () => {
  const positiveCases = [
    ['chatgpt 最新模型', ['OpenAI']],
    ['o5 什么时候出', ['OpenAI']],
    ['克劳德最强模型', ['Anthropic']],
    ['haiku 5.5 怎么样', ['Anthropic']],
    ['fable 5.2 评测', ['Anthropic']],
    ['gemma 3 开源吗', ['DeepMind']],
    ['双子座3.8flash', ['DeepMind']],
    ['voxtral 3.1 语音', ['Mistral']],
    ['codestral 写代码', ['Mistral']],
    ['海螺m2.7', ['MiniMax']],
    ['海螺最新模型', ['MiniMax']],
    ['稀宇最新大模型', ['MiniMax']],
    ['ds-v4-pro', ['DeepSeek']],
    ['阿里最新模型', ['Qwen']],
    ['qwq 推理', ['Qwen']],
    ['zai 最新模型', ['Zhipu']],
  ];
  for (const [q, expected] of positiveCases) {
    assert.deepEqual(analyzeQueryIntent(q).filters.mentionedLabs, expected, `Positive lab match failed: ${q}`);
  }

  const negativeCases = [
    'my opus magnum essay',
    'read a sonnet by Shakespeare',
    'deep seek truth in philosophy',
    'alibaba express shopping cart',
    'm4 macbook pro price',
    'aesop fable moral',
    'haiku poem about spring',
  ];
  for (const q of negativeCases) {
    assert.deepEqual(analyzeQueryIntent(q).filters.mentionedLabs, [], `False positive lab match: ${q}`);
  }
});

test('AI_DOMAIN_REGEX recognizes google, 谷歌, chatgpt, o3, voxtral, gemma and rejects m4 macbook / haiku poem', () => {
  for (const q of ['google', '谷歌', 'chatgpt', 'o3 vs o4', 'voxtral 3.1', 'gemma 3', '克劳德', '阿里云']) {
    assert.equal(classifyPreIntent(q).hasAiDomain, true, `Expected AI domain true: ${q}`);
  }
  for (const q of ['m4 macbook', 'm4a audio file', 'aesop fable', 'haiku poem']) {
    assert.equal(classifyPreIntent(q).hasAiDomain, false, `Expected AI domain false: ${q}`);
  }
});

test('parseExclusions handles Google, 海螺, and does not invert "no need to exclude openai"', () => {
  assert.deepEqual(parseExclusions('除了Google还有哪些模型').excludeLabs, ['DeepMind']);
  assert.deepEqual(parseExclusions('排除海螺').excludeLabs, ['MiniMax']);
  assert.deepEqual(parseExclusions('no need to exclude openai').excludeLabs, []);
});

test('detectExplicitModelMention does not split untracked "Gemini 99 Helium" and rejects bare "helium"', () => {
  const m1 = detectExplicitModelMention('Gemini 99 Helium');
  assert.equal(m1.exactMatches.length, 0);
  assert.equal(m1.untrackedMentions.length, 1);
  assert.equal(m1.untrackedMentions[0].lab, 'DeepMind');
  assert.match(m1.untrackedMentions[0].requestedModel, /gemini 99 helium/i);

  const dmNewest = newestGeneralInLab('DeepMind');
  assert.ok(dmNewest, 'DeepMind must have a newest general model');
  const m2 = detectExplicitModelMention(dmNewest.model);
  assert.equal(m2.exactMatches.length, 1);
  assert.equal(m2.exactMatches[0].model, dmNewest.model);
  assert.equal(m2.untrackedMentions.length, 0);

  // Generic word "helium" alone should not trigger an exact match
  const m3 = detectExplicitModelMention('helium balloon physics');
  assert.equal(m3.exactMatches.length, 0);
});

test('detectExplicitModelMention captures untracked Kimi Flash variants including suffix', () => {
  for (const [query, expected] of [
    ['Kimi K4 Flash', /^kimi k4 flash$/i],
    ['kimi-k9-flash', /^kimi-k9-flash$/i],
  ]) {
    const mention = detectExplicitModelMention(query);
    assert.equal(mention.exactMatches.length, 0);
    assert.equal(mention.untrackedMentions.length, 1);
    assert.equal(mention.untrackedMentions[0].lab, 'Kimi');
    assert.match(mention.untrackedMentions[0].requestedModel, expected);
  }
});

test('computeLexicalScores splits Latin/CJK boundaries and matches Chinese lab synonyms', () => {
  for (const q of ['google最新的模型', 'deepmind最新的模型', '谷歌最新的模型']) {
    const lex = computeLexicalScores(q);
    assert.ok(lex.maxHits > 0, `Expected lexical hits > 0 for: ${q}`);
  }
});

test('wantsLatest ranks DeepMind newest general model #1 identically across google/deepmind/谷歌 while keeping flagship in top 3', () => {
  const dmNewest = newestGeneralInLab('DeepMind');
  const dmFlagship = flagshipInLab('DeepMind');
  assert.ok(dmNewest && dmFlagship);

  const queries = ['google最新的模型', 'deepmind最新的模型', '谷歌最新的模型'];
  const topLists = queries.map((q) => {
    const intent = analyzeQueryIntent(q);
    const mention = detectExplicitModelMention(q);
    const { ranked } = rankCandidates(q, intent, null, mention);
    return selectDisplayMatches(ranked, mention, 3, intent).map((m) => m.model);
  });

  // All 3 synonym phrasings produce identical Top 3 order
  assert.deepEqual(topLists[0], topLists[1]);
  assert.deepEqual(topLists[1], topLists[2]);

  // #1 is DeepMind's newest general chat model (not a specialized embedding model)
  assert.equal(topLists[0][0], dmNewest.model);
  assert.equal(dmNewest.taskType, 'chat');
  // Current Flagship MUST remain in Top 3 so LLM can contrast newest vs flagship
  assert.ok(
    topLists[0].includes(dmFlagship.model),
    `Expected ${dmFlagship.model} in top 3, got ${JSON.stringify(topLists[0])}`
  );
});

test('wantsLatest surfaces newest general model across labs while isolating specialized audio/cyber/embedding models', () => {
  const kimiNewest = newestGeneralInLab('Kimi');
  const kimiFlagship = flagshipInLab('Kimi');
  const kimiIntent = analyzeQueryIntent('kimi最新模型');
  const kimiMention = detectExplicitModelMention('kimi最新模型');
  const kimiRanked = rankCandidates('kimi最新模型', kimiIntent, null, kimiMention).ranked;
  const kimiDisplay = selectDisplayMatches(kimiRanked, kimiMention, 3, kimiIntent);
  assert.equal(kimiDisplay[0].model, kimiNewest.model);
  assert.ok(kimiDisplay.some((m) => m.model === kimiFlagship.model));

  const qwenNewest = newestGeneralInLab('Qwen');
  const qwenIntent = analyzeQueryIntent('通义千问最新模型');
  const qwenRanked = rankCandidates('通义千问最新模型', qwenIntent, null, detectExplicitModelMention('通义千问最新模型')).ranked;
  assert.equal(qwenRanked[0].model, qwenNewest.model);

  const mistralIntent = analyzeQueryIntent('mistral latest model');
  const mistralRanked = rankCandidates('mistral latest model', mistralIntent, null, detectExplicitModelMention('mistral latest model')).ranked;
  assert.equal(mistralRanked[0].taskType, 'chat', 'Specialized audio model must not hijack general latest query');

  const openaiIntent = analyzeQueryIntent('openai latest model');
  const openaiRanked = rankCandidates('openai latest model', openaiIntent, null, detectExplicitModelMention('openai latest model')).ranked;
  assert.equal(openaiRanked[0].taskType, 'chat', 'Restricted cybersecurity model must not hijack general latest query');

  const dmEmb = newestSpecializedInLab('DeepMind', 'embeddings');
  if (dmEmb) {
    const embIntent = analyzeQueryIntent('google最新的embedding向量模型');
    const embRanked = rankCandidates('google最新的embedding向量模型', embIntent, null, detectExplicitModelMention('google最新的embedding向量模型')).ranked;
    assert.equal(embRanked[0].model, dmEmb.model);
  }
});

test('wantsLatest still applies recency ordering when paired with the newest release year', () => {
  const dmNewest = newestGeneralInLab('DeepMind');
  const year = String(dmNewest.releaseDate).slice(0, 4);
  const q = `${year}年谷歌最新模型`;
  const intent = analyzeQueryIntent(q);
  const { ranked } = rankCandidates(q, intent, null, detectExplicitModelMention(q));
  assert.equal(ranked[0].model, dmNewest.model);
});

test('formatMetricBadge never fabricates SCORE 82 for null-score models and formatEvidenceBlock omits empty Dimension Scores', () => {
  const nullScoreModels = MODEL_PROFILES.filter((p) => {
    const vals = Object.values(p.scores || {});
    return vals.length === 0 || vals.every((v) => typeof v !== 'number');
  });
  assert.ok(nullScoreModels.length > 0, 'Expected at least one unscored catalog model');

  const intent = analyzeQueryIntent('google最新的模型');
  for (const m of nullScoreModels) {
    const badge = formatMetricBadge(m, intent);
    assert.notEqual(badge.metricValue, '82', `Must not fabricate SCORE 82 for ${m.model}`);
    assert.notEqual(badge.metricLabel, 'SCORE', `Must not fabricate SCORE badge for ${m.model}`);
  }

  const block = formatEvidenceBlock(nullScoreModels.slice(0, 3), intent, [], null, { limit: 3 });
  assert.ok(
    !block.includes('Dimension Scores: \n') && !block.endsWith('Dimension Scores: '),
    'Must not emit empty Dimension Scores line'
  );
});

test('buildMessages includes explicit latest-vs-flagship guidance when wantsLatest is true', () => {
  const q = 'google最新的模型';
  const intent = analyzeQueryIntent(q);
  const { ranked, appliedFilters } = rankCandidates(q, intent, null, detectExplicitModelMention(q));
  const msgs = buildMessages(q, 'model_advisor', ranked, intent, appliedFilters, detectExplicitModelMention(q));
  const sys = msgs[0].content;
  assert.match(sys, /releaseDate|newest|most recently released/i);
  assert.match(sys, /flagship/i);
});

test('detectRecommendedLab recognizes Chinese lab aliases (谷歌, 智谱, 通义) to prevent false off_topic downgrade', () => {
  const dm = MODEL_PROFILES.filter((p) => p.lab === 'DeepMind').slice(0, 3);
  const found = detectRecommendedLab('谷歌近期发布了新一代模型，主打高性价比。', dm);
  assert.ok(found, 'Should recognize 谷歌 as DeepMind');
  assert.equal(found.lab, 'DeepMind');
});

test('buildAskCacheKeyInput canonicalizes google/deepmind/谷歌 to the same key while preserving language', () => {
  const k1 = buildAskCacheKeyInput('google最新的模型', 'glm-4.7-flash', true);
  const k2 = buildAskCacheKeyInput('deepmind最新的模型', 'glm-4.7-flash', true);
  const k3 = buildAskCacheKeyInput('谷歌最新的模型', 'glm-4.7-flash', true);
  const k4 = buildAskCacheKeyInput('Google 最新的模型？', 'glm-4.7-flash', true);
  const kEn = buildAskCacheKeyInput('google latest model', 'glm-4.7-flash', true);
  assert.equal(k1, k2);
  assert.equal(k2, k3);
  assert.equal(k3, k4);
  assert.notEqual(k1, kEn, 'Chinese and English queries must not collide in cache');
});

test('resolveFollowUpIntent preserves Turn-1 lab constraint when Turn-2 asks a follow-up dimension', () => {
  const history = [
    { role: 'user', content: '谷歌最新的模型' },
    { role: 'assistant', content: 'DeepMind 最新发布的通用模型是最新目录版本。' },
  ];
  const { effectiveIntent } = resolveFollowUpIntent('哪个最便宜？', history);
  assert.deepEqual(effectiveIntent.filters.mentionedLabs, ['DeepMind']);
  assert.ok(effectiveIntent.dimensions.some((d) => d.key === 'value'));
});

test('buildProfileDocument includes bilingual lab synonyms and task category for Qdrant semantic search', () => {
  const dmNewest = newestGeneralInLab('DeepMind');
  const doc = buildProfileDocument(dmNewest);
  assert.match(doc, /Google/i);
  assert.match(doc, /谷歌/);
  assert.match(doc, /Category:/i);
  if (!dmNewest.isFlagship) {
    assert.match(doc, /Release Status: Newest General Release from DeepMind/);
  }
});

test('isAllowedOrigin and getCorsHeaders preserve default loop.gv.uy and localhost origins when ALLOWED_ORIGINS is unset', () => {
  const prodReq = new Request('https://loop.gv.uy/api/ask', {
    headers: { origin: 'https://loop.gv.uy' },
  });
  const subReq = new Request('https://beta.loop.gv.uy/api/ask', {
    headers: { origin: 'https://beta.loop.gv.uy' },
  });
  const localReq = new Request('http://localhost:5173/api/ask', {
    headers: { origin: 'http://localhost:5173' },
  });
  const httpProdReq = new Request('http://loop.gv.uy/api/ask', {
    headers: { origin: 'http://loop.gv.uy' },
  });
  const evilReq = new Request('https://loop.gv.uy/api/ask', {
    headers: { origin: 'https://evil.example.com' },
  });

  assert.equal(isAllowedOrigin(prodReq, {}), true);
  assert.equal(isAllowedOrigin(subReq, {}), true);
  assert.equal(isAllowedOrigin(localReq, {}), true);
  assert.equal(isAllowedOrigin(httpProdReq, {}), false);
  assert.equal(isAllowedOrigin(evilReq, {}), false);
  assert.equal(getCorsHeaders(prodReq, {})['access-control-allow-origin'], 'https://loop.gv.uy');
  assert.deepEqual(getCorsHeaders(evilReq, {}), {});
});

test('isAllowedOrigin and getCorsHeaders honor custom env.ALLOWED_ORIGINS for forks/self-hosting', () => {
  const env = { ALLOWED_ORIGINS: 'ai.example.org, .preview.example.org' };
  const customReq = new Request('https://ai.example.org/api/ask', {
    headers: { origin: 'https://ai.example.org' },
  });
  const subReq = new Request('https://pr-42.preview.example.org/api/ask', {
    headers: { origin: 'https://pr-42.preview.example.org' },
  });
  const localReq = new Request('http://127.0.0.1:8787/api/ask', {
    headers: { origin: 'http://127.0.0.1:8787' },
  });
  const oldDefaultReq = new Request('https://ai.example.org/api/ask', {
    headers: { origin: 'https://loop.gv.uy' },
  });

  assert.equal(isAllowedOrigin(customReq, env), true);
  assert.equal(isAllowedOrigin(subReq, env), true);
  assert.equal(isAllowedOrigin(localReq, env), true);
  assert.equal(isAllowedOrigin(oldDefaultReq, env), false);
  assert.equal(
    getCorsHeaders(customReq, env)['access-control-allow-origin'],
    'https://ai.example.org'
  );
  assert.deepEqual(getCorsHeaders(oldDefaultReq, env), {});
});

test('POST /api/sync enforces timing-safe bearer auth and rejects invalid tokens cleanly', async () => {
  const unauthReq = new Request('https://loop.gv.uy/api/sync', {
    method: 'POST',
    headers: { authorization: 'Bearer wrong-token' },
  });
  const unauthRes = await workerDefault.fetch(unauthReq, { SYNC_SECRET: 'expected-secret' }, {});
  assert.equal(unauthRes.status, 401);

  const unconfiguredRes = await workerDefault.fetch(unauthReq, {}, {});
  assert.equal(unconfiguredRes.status, 503);
});
