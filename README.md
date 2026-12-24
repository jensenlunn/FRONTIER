# FRONTIER

**English** | [简体中文](README.zh-CN.md)

**A zero-card, transparent AI frontier portal and grounded semantic model advisor set inside an unbounded real-time WebGL world — built with Vite 6, Three.js, custom GLSL shaders, and Cloudflare Workers.**

Live site: [loop.gv.uy](https://loop.gv.uy/)

> **Registry Snapshot:** `2026-12-24` · **42 indexed models** (`10` daily-verified flagships + `32` catalog/sibling models across `10` lab shards) · **Package version:** `1.1.0` (latest milestone tag: `v1.2.0`)

## Multilingual Overview

- **English (`en`)**: FRONTIER maps 10 leading Global and China AI labs inside a real-time obsidian mirror sea, volumetric mist, Antarctic aurora, and 28K-particle WebGL scene, paired with a streaming Cloudflare Workers AI + Qdrant semantic model advisor (`FRONTIER AI`).
- **中文 (`zh`)**: FRONTIER 在实时 WebGL 黑曜石镜海、低空体积雾、液态丝绸南极极光与 28,000 粒子星群世界中呈现全球与中国 10 大 AI 实验室旗舰模型，并内置基于 Cloudflare Workers AI 与 Qdrant 的流式语义顾问（`FRONTIER AI`）。
- **العربية (`ar`)**: بوابة ذكاء اصطناعي شفافة بلا بطاقات تستعرض أبرز 10 مختبرات عالمية وصينية داخل مشهد WebGL فوري، مع مستشار دلالي متدفق (`FRONTIER AI`) مدعوم بـ Cloudflare Workers AI وQdrant.
- **Français (`fr`)**: Portail IA transparent sans cartes réunissant 10 laboratoires mondiaux et chinois dans une scène WebGL temps réel (mer miroir, brume volumétrique, aurore australe, 28K particules), accompagné d’un conseiller sémantique en streaming (`FRONTIER AI`).
- **Русский (`ru`)**: Прозрачный AI-портал без карточек, объединяющий 10 ведущих мировых и китайских лабораторий в WebGL-сцене реального времени, со встроенным потоковым семантическим советником (`FRONTIER AI`) на базе Cloudflare Workers AI и Qdrant.
- **Español (`es`)**: Portal de IA transparente sin tarjetas que reúne 10 laboratorios globales y chinos en un mundo WebGL en tiempo real, junto con un asesor semántico en streaming (`FRONTIER AI`) impulsado por Cloudflare Workers AI y Qdrant.

## Key Features

### Real-Time 3D World (`src/scene/AetherScene.js`)
- **Endless Obsidian Mirror Sea**: `220 × 220` mirror water plane featuring reflection-ray iridescent reflections, wide-field particle bounce light, a 6-slot pointer concentric ripple buffer (`RIPPLE_SLOTS = 6`), underwater caustics, and a Blueprint architectural wireframe grid.
- **Liquid-Silk Antarctic Aurora (`Aurora Australis`)**: Autonomous `32s` periodic full-sky aurora shader with continuous tilt/orbital drift and C∞ rotated wave FBM.
- **Water-Skimming Volumetric Mist**: Three out-of-phase procedural low-altitude mist layers powered by a `256 × 256` mist noise texture (`_createMistNoiseTexture(256)`), reacting to radial light pulses and dissolving cleanly in Blueprint mode.
- **28,000-Particle GPU Swarm (`PARTICLE_COUNT = 28000`)**: GPU-driven vertex shader morphing across four formations (torus knot, double-helix tower, planetary orbital rings, wave horizon) with cursor repulsion and autonomous `8.2s` formation cycling.
- **Iridescent Liquid-Glass Monolith**: Real-time organic deformation with Fresnel chromatic dispersion synchronized with autonomous Reality (`11.5s`) ↔ Blueprint (`7.4s`) transitions and `6.8s` radial breathing pulses.
- **Renderer Calibration**: `ACESFilmicToneMapping` (`exposure: 1.12`), adaptive `antialias` (`dpr < 1.5`), and pre-compiled shaders (`renderer.compile`) executed behind the entry curtain to prevent first-frame stutter.

### Zero-Card Portal, Choreography & Typography (`index.html`, `src/ui/`, `src/styles/`)
- **Radial Flow-Light Entry Reveal (`EntryReveal.js`, `entry.css`)**: Waits for self-hosted `@fontsource/*` fonts (`1200ms` timeout) and the first two WebGL frames (`1500ms` timeout), then expands a `920ms` radial mask wave from the top-right micro-orb. Returning/refresh visits skip the curtain (`data-entry="refresh"`), and `prefers-reduced-motion` falls back to a `200ms` opacity fade.
- **Unified Top-Right Trigger (`FRONTIER` → `FRONTIER AI`)**: Right-anchored wordmark locked against layout shift (`min-width`) beside a rotating 6-stop iridescent micro-orb. Hover/focus expands `FRONTIER AI` smoothly via CSS Grid tracks; touch devices render expanded by default. Keyboard shortcuts: `/` (when closed and outside inputs), `Cmd/Ctrl + K`, and `ESC` (with focus restoration).
- **Quantum Swarm Text Morph (`SwarmTextMorph.js`)**: Lazily rasterizes lab names and flagship targets into offscreen high-DPI sprites (`MAX_MORPH_PTS = 1350`) and drives them along **Quadratic Bézier + sinusoidal swirl** trajectories with 3 color buckets, 20 ambient ember sprites, `IntersectionObserver` culling (`rootMargin: '250px 0px'`), and a `6200ms` cross-page AI arrival spotlight sweep.
- **Magnetic Scroll Choreography (`MagneticScrollController.js`)**: Non-hijacking 5-state FSM (`IDLE`, `USER_SCROLL`, `SETTLE_WAIT`, `MAGNETIC_GLIDE`, `SUSPENDED`) snapping gently after momentum settles across 4 stages:
  1. Hero Vista (`#vista`)
  2. Global AI Labs (`.stage-left`): **OpenAI, Anthropic, DeepMind, xAI, Mistral**
  3. China AI Labs (`.stage-right`): **DeepSeek, Qwen, Kimi, Zhipu, MiniMax**
  4. Horizon Footer & Model Hubs (`#horizon`): **Hugging Face, ModelScope, Ollama, Civitai**, daily verified stamp (`LAST_CHECKED`), and the `BEYOND` portal (**Briarhold**, **Exit Lens**).
- **Self-Hosted Design System (`src/styles/main.css`, `vite.config.js`)**: Zero-card transparent layout over `#04070c` using `@fontsource/syne` (700/800), `@fontsource/plus-jakarta-sans` (400/500/600), and `@fontsource/jetbrains-mono` (400/500). A custom Vite plugin (`preloadCriticalFonts`) preloads 7 `.woff2` assets and a PostCSS rule switches `@fontsource` `@font-face` declarations to `font-display: block`.

### FRONTIER AI Semantic Advisor (`src/ui/FrontierCommand.js`, `worker/index.js`)
- **Zero-Card Streaming Command Veil**: Connects to `POST /api/ask` via SSE (`text/event-stream`) with automatic JSON fallback, `AbortController` race protection, 4 preset prompts (`Coding & Agents`, `3D / WebGL`, `Open-Weight`, `1M Context`), live `10Hz` thinking telemetry, clickable vector-match signal badges, and one-click `MORPH` jumps to the recommended lab.
- **Particle-to-Glyph Condensation (`ParticleTextStream.js`)**: Streams tokens into a fixed-capacity SoA ring buffer (`MAX_ACTIVE_PARTICLES = 1600`) with a 256-entry glyph LRU cache, condensing tokens along **Quadratic Bézier + sinusoidal swirl** paths into crisp DOM text with 18 trailing head embers.
- **Borderless WebGL Edge Aura (`FrontierAura.js`)**: Apple Intelligence-style laminar perimeter glow rendered at `0.5×` CSS resolution with dual VBOs (4-edge `104px` strip in steady state; fullscreen triangle during wave transitions) and `idle` rAF sleep:
  - **Intro Wave**: `920ms` outward radial reveal from `.frontier-dot`
  - **Open Wave**: `1250ms` outward bloom from trigger origin (`mix(sCurve, quadOut, 0.58)`)
  - **Submit Wave**: `1250ms` causal shockwave emitted from the live `<input>` caret coordinates (`_caretMirror`) using the warm-ask → cool-answer palette
  - **Close Wave**: `920ms` inward retraction wave back into the micro-orb

### Edge RAG, Grounding & Security Pipeline (`worker/index.js`)
- **Workers AI Model Routing**:
  - Primary chat model: `@cf/zai-org/glm-4.7-flash` (`chat_template_kwargs: { enable_thinking: false }`, `temperature: 0`, `max_tokens: 896`)
  - Fallback chain: `@cf/meta/llama-4-scout-17b-16e-instruct` → `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
  - Embeddings: `@cf/baai/bge-m3` (`20` profiles per batch during sync)
  - Dynamic ceiling-only length prompts tailored to `site_info`, `off_topic`, single-model inquiries, 3-model comparisons, and 4–5-model rankings.
- **Qdrant Vector Search & Incremental Sync**:
  - Collection: `frontier_models` (`Cosine`, `QDRANT_MIN_TOP_SCORE = 0.54`, `with_payload: ['model']` projection).
  - Incremental SHA-256 `contentHash` sync on `POST /api/sync` (supports `?force=true` or `{ force: true }`) and daily Cron (`0 0 * * *` UTC — `08:00 CST` / `16:00 PST` / `17:00 PDT`). Only changed or new profiles are re-embedded and upserted; stale IDs are pruned safely when scroll completes.
  - **CJK Bigram Lexical Fallback**: Precomputed lowercase haystacks with Chinese 2-character bigram tokenization ensure meaningful ranking if Qdrant is unavailable.
- **Closed-World Grounding & Query Intelligence**:
  - 3-mode intent routing (`model_advisor`, `site_info`, `off_topic`) with rank-marker normalization (`#1` → `1.`) and `<think>`/Markdown stripping.
  - **11-step hard filtering & recency-aware ranking**: release year/temporal intent, labs (unified EN/ZH/product-family aliases via `src/data/labRegistry.js`), excluded labs, regions (`Global`/`China`), excluded regions, open-weight vs. proprietary, `1M+` context window, native audio/video input, embedding-specialized models, and cybersecurity-specialized models — isolating non-chat specialized models on general queries, boosting pool-relative `wantsLatest` recency while retaining the lab flagship in Top 3, and surfacing explicit `Unmet Constraints` and `Year Constraint` notices instead of silently dropping filters.
  - **Multi-match head-to-head comparisons** (`2–5` models), `untrackedMention` warnings, and precomputed `GLOBAL_INDEX_LEADERS` bounds (`speed`, `cheapestBlended`, `lmArenaText`, `aaIndexV51`).
  - **AA Intelligence Index version tagging**: Flagships default to `v5.1`; older catalog models carry explicit tags (`v5.0.1`, `v4.3`, `mid-2026`, `legacy`) to prevent invalid cross-scale comparisons.
- **Caching, Rate Limiting & Access Control**:
  - Cloudflare `caches.default` edge cache (`ASK_CACHE_TTL_SEC = 3600`), keyed by `CATALOG_CACHE_VERSION` (including `PROFILE_DOC_VERSION = 'v2'`), active chat model, language bucket (`zh`/`en`), NFKC + lab-synonym canonicalized query, and stream mode; writes are gated so ungrounded `model_advisor` replies are never cached.
  - Strict origin allowlist (`loop.gv.uy`, `.loop.gv.uy`, `localhost`, `127.0.0.1`) and sliding-window IP rate limit (`20 req / 60s`).
  - `POST /api/sync` uses constant-time `Authorization: Bearer ${SYNC_SECRET}` verification; error responses and `GET /api/health` omit internal backend details.

## Verified Model Registry (`2026-12-24`)

`src/data/modelProfiles.js` merges **`benchmarks.json` (`10` current flagships)** and **`src/data/catalog/*.json` (`32` sibling/open-weight/previous-generation models across `10` lab shards, aggregated via `src/data/catalog/index.js`)** into **42 indexed profiles**. Current homepage morph targets from `src/data/flagshipModels.js`:

| Wing | Lab | Current Flagship | AA Index (`v5.1`) | LMArena Elo | Output (`tok/s`) | Blended (`$/1M`) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: |
| Global | OpenAI | `GPT-6.3 Astra` | `61` | `1552` | `52` | `$16.00` |
| Global | Anthropic | `Claude Opus 5.6` | `65` | — | `128` | `$8.00` |
| Global | DeepMind | `Gemini 4 Carbon` | `55` | `1528` | `93` | `$8.00` |
| Global | xAI | `Grok 4.7` | `34` | `1442` | `83` | `$3.00` |
| Global | Mistral | `Mistral 5 Flash` | `37` | — | `175` | `$0.308` |
| China | DeepSeek | `DeepSeek-V4.1-Flash` | `38` | — | `246` | `$0.525` |
| China | Qwen | `Qwen4-Max` | `39` | — | `86` | `$2.12` |
| China | Kimi | `Kimi K3.1 Pro` | `43` | `1485` | `37` | `$4.00` |
| China | Zhipu | `GLM-5.4` | `37` | — | `100` | `$2.15` |
| China | MiniMax | `MiniMax M4` | `43` | `1458` | `84` | `$1.38` |

Sources tracked in `benchmarks.json`: `LMArena`, `Artificial Analysis`, `SWE-bench Verified`, `LiveCodeBench`, `GPQA Diamond`, and `Official Model Cards`.

## Project Structure

```text
.
├── index.html                        # Zero-card layout, unified FRONTIER AI trigger & dialog
├── public/
│   ├── _headers                      # Immutable asset cache & security headers
│   └── favicon.svg                   # Aether Monolith SVG favicon
├── src/
│   ├── main.js                       # App bootstrap, autonomous rhythms, scroll fades & reveal wiring
│   ├── audio/SoundEngine.js          # Optional procedural Web Audio engine (not wired by default)
│   ├── data/
│   │   ├── flagshipModels.js         # 10 homepage flagship targets & LAST_CHECKED date
│   │   ├── benchmarks.json           # Multi-dimensional flagship benchmark metrics & sources
│   │   ├── labRegistry.js            # Single-source EN/ZH/product-family lab aliases & inferTaskType
│   │   ├── catalog/                  # 10 per-lab shard JSONs (32 catalog models) + index.js barrel
│   │   └── modelProfiles.js          # Unified 42-model profile registry, AA version tags & v2 bilingual docs
│   ├── scene/AetherScene.js          # Three.js world, aurora, mist, mirror sea & 28K particle swarm
│   ├── styles/
│   │   ├── entry.css                 # Entry curtain, micro-orb breathing & layout-locked wordmark
│   │   └── main.css                  # Typography, warm/cool palette, zero-card layout & veil animations
│   └── ui/
│       ├── EntryReveal.js            # Boot/refresh state machine & radial mask reveal
│       ├── InteractionEngine.js      # Single-object damped rAF pointer & scroll loop
│       ├── MagneticScrollController.js # Non-hijacking 4-stage magnetic scroll FSM
│       ├── SwarmTextMorph.js         # Lab → flagship Bézier particle morph & spotlight sweep
│       ├── FrontierCommand.js        # FRONTIER AI dialog, SSE stream & caret shockwave
│       ├── FrontierAura.js           # 0.5× dual-VBO WebGL edge aura (intro/open/submit/close waves)
│       └── ParticleTextStream.js     # SoA ring-buffer particle-to-glyph streaming renderer
├── tests/                            # Zero-dependency Node regression & catalog integrity test suite
├── worker/                           # Modular Cloudflare Worker backend
│   ├── index.js                      # Thin router (/api/health, /api/sync, /api/ask) & cron entry
│   ├── config.js                     # Runtime constants, catalog digest & lab rules
│   ├── httpSecurity.js               # Dynamic ALLOWED_ORIGINS CORS, rate limit & sanitizers
│   ├── intent.js                     # Query intent, exclusions, temporal & follow-up resolution
│   ├── matching.js                   # Explicit model matchers, lexical scoring & lab detection
│   ├── ranking.js                    # Multi-signal benchmark ranking & metric badges
│   ├── prompting.js                  # Grounded evidence blocks, prompt builder & output sanitizer
│   ├── aiClient.js                   # Workers AI embedding & chat fallback/streaming client
│   ├── qdrantSync.js                 # Qdrant search & contentHash incremental sync (/api/sync)
│   ├── askHandler.js                 # /api/ask orchestration, Edge Cache & JSON response
│   └── askStream.js                  # SSE streaming pipeline & edge-cache frame writer
├── wrangler.jsonc                    # Cloudflare Workers Static Assets, AI binding & cron config
├── vite.config.js                    # Vite 6 build, Three.js chunking & font preload/block plugins
└── package.json                      # Dependencies (three, vite, @fontsource/*) & scripts
```

## Local Development

```bash
npm install
npm test         # runs zero-dependency regression & catalog integrity suite
npm run dev      # http://localhost:5173
npm run build    # outputs ./dist (base: './')
npm run preview
```

To test the Worker API locally with Wrangler, copy `.dev.vars.example` to `.dev.vars` and fill in your secrets:

```bash
QDRANT_URL=https://your-cluster.qdrant.io
QDRANT_API_KEY=your-qdrant-api-key
SYNC_SECRET=your-sync-bearer-secret
```

## API Endpoints

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ ok, lastChecked, profilesLoaded }` |
| `POST` | `/api/ask` | Origin allowlist + IP limit (`20/min`) | Streaming (`text/event-stream`) or JSON semantic model advisor |
| `POST` | `/api/sync` | `Authorization: Bearer ${SYNC_SECRET}` | Incremental `contentHash` Qdrant sync (`?force=true` or `{ force: true }` for full rebuild) |

## Configuration & Deployment

- **Cloudflare Workers Static Assets + Workers AI** (primary, configured in `wrangler.jsonc`, `compatibility_date: 2026-12-18`, worker name `frontier`, cron `0 0 * * *` UTC):
  - **Binding**: `AI` (Workers AI), `ASSETS` (`./dist`, SPA fallback, `run_worker_first: ["/api/*"]`)
  - **Vars**: `QDRANT_COLLECTION` (`frontier_models`), `EMBED_MODEL` (`@cf/baai/bge-m3`), `CHAT_MODEL` (`@cf/zai-org/glm-4.7-flash`), `ALLOWED_ORIGINS` (`loop.gv.uy,.loop.gv.uy` — override for custom domains; `localhost`/`127.0.0.1` always allowed)
  - **Secrets**: `QDRANT_URL`, `QDRANT_API_KEY`, `SYNC_SECRET`
  ```bash
  npm run build && npx wrangler deploy
  ```
- **Static Hosts**: `./dist` uses relative `base: './'` and `public/_headers` (`Cache-Control: public, max-age=31536000, immutable` on `/assets/*`, `must-revalidate` on HTML, plus `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`). Static-only hosting renders the full 3D portal; `/api/*` requires the Worker backend.

## Versioning & Known Notes

- Package version in `package.json`: `1.1.0`; latest milestone tag/release: `v1.2.0` (`FRONTIER AI & Bidirectional Aura`).
- `src/audio/SoundEngine.js` provides optional procedural Web Audio synthesis (drone + chimes) and is currently standalone (not mounted in `src/main.js`).
- `ParticleTextStream.js` and `SwarmTextMorph.js` check `prefers-reduced-motion` once at initialization; `EntryReveal`, `FrontierAura`, and `MagneticScrollController` respond dynamically to runtime changes.
- In `src/data/benchmarks.json`, `GPT-6.3 Astra` can benefit from adding the short alias `gpt-6.3` for strict single-token matching.

## License

Released under the [MIT License](./LICENSE).
