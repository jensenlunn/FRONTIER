# FRONTIER

**English** | [简体中文](README.zh-CN.md)

**A zero-card, transparent AI frontier portal and semantic model advisor set inside an unbounded real-time WebGL world — built with Vite 6, Three.js, custom GLSL shaders, and Cloudflare Workers.**

Live site: [loop.gv.uy](https://loop.gv.uy/)

## Key Features

### Real-Time 3D World (`src/scene/AetherScene.js`)
- **Endless Obsidian Mirror Sea**: `220 × 220` mirror water plane featuring reflection-ray iridescent reflections, wide-field particle bounce light, a 6-slot pointer concentric ripple buffer, underwater caustics, and a Blueprint architectural wireframe grid.
- **Water-Skimming Volumetric Mist**: Three procedural FBM low-altitude mist layers drifting out of phase for unbounded atmospheric depth, reacting to radial light pulses and fading out cleanly in Blueprint mode.
- **28,000-Particle GPU Swarm**: Fully GPU-driven vertex shader morphing with quintic smootherstep easing across four formations (torus knot, double-helix tower, planetary orbital rings, wave horizon), framed by an outer stardust shell (15% of particles) and cursor repulsion.
- **Iridescent Liquid-Glass Monolith**: Real-time 3D Simplex noise organic deformation with Fresnel chromatic dispersion, synchronized with autonomous Reality ↔ Blueprint transitions and radial breathing pulses.

### Zero-Card Portal & Typography (`index.html`, `src/ui/`)
- **Unified Top-Right Trigger (`FRONTIER` → `FRONTIER AI`)**: Right-anchored brand wordmark paired with a rotating `9px` 6-stop iridescent micro-orb. Hovering or focusing on desktop smoothly expands `FRONTIER` into `FRONTIER AI` via zero-jitter CSS Grid track motion, with a delayed `Press /` hint (touch devices render `FRONTIER AI` expanded by default). Supports `/`, `Cmd/Ctrl + K`, and `ESC` with focus restoration.
- **Quantum Swarm Text Morph (`SwarmTextMorph.js`)**: Hovering any lab name morphs its typography into its current flagship model name, accompanied by an arrival spotlight sweep when jumped to from `FRONTIER AI`.
- **Magnetic Scroll Choreography (`MagneticScrollController.js`)**: Smooth 4-stage viewport pacing connecting the Hero Vista, Global AI Labs (**OpenAI, Anthropic, DeepMind, xAI, Mistral**), China AI Labs (**DeepSeek, Qwen, Kimi, Zhipu, MiniMax**), and the centered Model Hubs row (**Hugging Face, ModelScope, Ollama, Civitai**).
- **Daily Verified Stamp & `BEYOND`**: Footer displays the verification date from `src/data/flagshipModels.js` alongside the `BEYOND` floating portal (**Briarhold**).

### FRONTIER AI Semantic Advisor (`src/ui/FrontierCommand.js`, `worker/index.js`)
- **Zero-Card Streaming Command Veil**: Real-time SSE token streaming from `/api/ask` with live `THINKING` telemetry counter, clickable vector-match signal badges, and one-click cross-page `MORPH` jump straight to the recommended lab.
- **Quantum Particle-to-Glyph Condensation (`ParticleTextStream.js`)**: Streamed text materializes through a lightweight Canvas particle condensation pass into crisp DOM typography.
- **Bidirectional WebGL Edge Aura (`FrontierAura.js`)**: Borderless, noise-free Apple Intelligence-style laminar perimeter glow calibrated in CSS pixels (`idle` / `ambient` / `active`).
  - **Open**: Origin-anchored outward radial light bloom (`1250ms`) radiating from the top-right micro-orb center.
  - **Close**: Symmetric inward radial retraction wave (`920ms`) pulling the perimeter aura back into the orb with a subtle pearlescent absorption pulse.
- **3-Mode Intent Router & Hybrid Reranking**: Routes between `model_advisor`, `site_info`, and `off_topic` queries using benchmark-grounded hybrid reranking (`src/data/benchmarks.json` + `src/data/modelProfiles.js`), plus scheduled daily cron sync (`0 0 * * *`).

## Project Structure

```text
.
├── index.html                        # Zero-card layout, unified FRONTIER AI trigger & dialog
├── src/
│   ├── main.js                       # App bootstrap, autonomous rhythms & scroll fades
│   ├── audio/SoundEngine.js          # Optional ambient audio engine
│   ├── data/
│   │   ├── flagshipModels.js         # Daily verified flagship registry & LAST_CHECKED date
│   │   ├── modelProfiles.js          # Rich model profiles for embedding & RAG
│   │   └── benchmarks.json           # Multi-dimensional benchmark metrics
│   ├── scene/AetherScene.js          # Three.js world, shaders & 28K particle swarm
│   ├── styles/main.css               # Typography, right-anchored expansion & veil transitions
│   └── ui/
│       ├── InteractionEngine.js      # Pointer velocity & normalized scroll loop
│       ├── MagneticScrollController.js # 4-stage smooth scroll controller
│       ├── SwarmTextMorph.js         # Particle-swarm lab -> flagship text morphing
│       ├── FrontierCommand.js          # FRONTIER AI dialog, SSE stream & orb absorb trigger
│       ├── FrontierAura.js             # Borderless WebGL bidirectional radial aura
│       └── ParticleTextStream.js     # Particle-to-glyph streaming text renderer
├── worker/index.js                   # Edge API (/api/health, /api/sync, /api/ask) & cron sync
├── wrangler.jsonc                    # Cloudflare Workers Static Assets & AI binding config
└── vite.config.js                    # Vite build configuration (base: './')
```

## Local Development

```bash
npm install
npm run dev
npm run build
npm run preview
```

## API Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check |
| `POST` | `/api/ask` | Streaming (`text/event-stream`) or JSON semantic model advisor |
| `POST` | `/api/sync` | Re-index flagship model profiles into the vector collection |

## Deployment

- **Cloudflare Workers Static Assets + Workers AI** (primary, configured via `wrangler.jsonc`):
  ```bash
  npm run build && npx wrangler deploy
  ```
- **Static Hosts (Vercel / GitHub Pages)**: Build outputs to `./dist` with relative `base: './'` (static mode runs the full 3D portal; `/api/*` requires the Worker backend).

## Versioning

Current package version: `1.1.0` (see Git tags/releases for milestone notes).
