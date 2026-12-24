import '@fontsource/syne/latin-700.css';
import '@fontsource/syne/latin-800.css';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import './styles/main.css';
import './styles/entry.css';
import './styles/interactions.css';
import { AetherScene } from './scene/AetherScene.js';
import { InteractionEngine } from './ui/InteractionEngine.js';
import { SwarmTextMorph } from './ui/SwarmTextMorph.js';
import { MagneticScrollController } from './ui/MagneticScrollController.js';
import { FrontierCommand } from './ui/FrontierCommand.js';
import { EntryReveal } from './ui/EntryReveal.js';
import { FLAGSHIP_MODELS } from './data/flagshipModels.js';

// Free-flowing, unhurried autonomous rhythms (seconds)
const FORMATION_INTERVAL = 8.2;
const REALITY_HOLD = 11.5;
const BLUEPRINT_HOLD = 7.4;
const PULSE_INTERVAL = 6.8;

function smootherstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function boot() {
  const canvasHost = document.getElementById('webgl-canvas');
  if (!canvasHost) return;

  let scene = null;
  try {
    scene = new AetherScene(canvasHost);
    // Pre-compile shaders behind the entry curtain so the reveal wave never stutters
    if (scene.renderer && scene.scene && scene.camera) {
      try {
        scene.renderer.compile(scene.scene, scene.camera);
      } catch (_) {}
    }
  } catch (_) {
    scene = null;
  }

  const interaction = new InteractionEngine();
  const swarmText = new SwarmTextMorph(FLAGSHIP_MODELS);
  const magneticScroll = new MagneticScrollController();
  let locateTimer = null;

  // Zero-card FRONTIER AI (Cloudflare Workers AI + Qdrant Cloud)
  const frontierCommand = new FrontierCommand({
    onLocate: ({ lab, model, stage }) => {
      if (locateTimer) {
        clearTimeout(locateTimer);
        locateTimer = null;
      }
      const targetStage = stage === 2 ? 2 : 1;
      magneticScroll.glideToStage(targetStage);
      if (scene) scene.triggerPulse();
      locateTimer = setTimeout(() => {
        locateTimer = null;
        if (scene) scene.triggerPulse();
        swarmText.focusLab(lab, 6200, model || null);
      }, 380);
    },
  });

  // Coordinate self-hosted font + WebGL first-frame readiness -> radial flow-light entry reveal
  const entryReveal = new EntryReveal({ hasWebGL: Boolean(scene), aura: frontierCommand.aura });
  entryReveal.start();

  let isBlueprint = false;
  let activeFormation = 0;
  let formationTimer = 0;
  let blueprintTimer = 0;
  let pulseTimer = 2.8;
  let shaderPhase = 0;
  let idlePointerTime = 2.0;
  let autoPointerBlend = 1.0;

  const hudScrollFill = document.getElementById('scroll-progress-fill');
  let lastHudScrollKey = '';

  // Hydrate bottom horizon GitHub star count (10-min sessionStorage cache; silent graceful degradation)
  const repoStarsEl = document.getElementById('horizon-repo-stars');
  const repoStarCountEl = document.getElementById('horizon-repo-star-count');
  const repoLinkEl = document.getElementById('horizon-repo');
  if (repoStarsEl && repoStarCountEl) {
    const GH_STARS_CACHE_KEY = 'frontier_gh_stars_v1';
    const GH_STARS_TTL_MS = 10 * 60 * 1000;
    const renderStars = (count) => {
      if (!Number.isFinite(count) || count <= 0) return;
      const formatted = count >= 1000
        ? `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`
        : String(Math.floor(count));
      repoStarCountEl.textContent = formatted;
      repoStarsEl.hidden = false;
      if (repoLinkEl) {
        repoLinkEl.setAttribute('aria-label', `jensenlunn/frontier on GitHub (${Math.floor(count)} stars)`);
      }
    };
    let usedFreshCache = false;
    try {
      const raw = sessionStorage.getItem(GH_STARS_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached && Number.isFinite(cached.count) && cached.count > 0 && (Date.now() - cached.ts) < GH_STARS_TTL_MS) {
          renderStars(cached.count);
          usedFreshCache = true;
        }
      }
    } catch (_) {}
    if (!usedFreshCache && typeof fetch === 'function') {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
      fetch('https://api.github.com/repos/jensenlunn/frontier', {
        headers: { Accept: 'application/vnd.github+json' },
        signal: ctrl ? ctrl.signal : undefined,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const count = data && typeof data.stargazers_count === 'number' ? data.stargazers_count : 0;
          if (count > 0) {
            renderStars(count);
            try {
              sessionStorage.setItem(GH_STARS_CACHE_KEY, JSON.stringify({ count, ts: Date.now() }));
            } catch (_) {}
          }
        })
        .catch(() => {})
        .finally(() => {
          if (timer) clearTimeout(timer);
        });
    }
  }

  // Touch & click toggle support for the footer bottom-left BEYOND portal
  const beyondPortal = document.getElementById('beyond-portal');
  const beyondTrigger = document.getElementById('beyond-trigger');
  if (beyondPortal && beyondTrigger) {
    const setOpen = (open) => {
      beyondPortal.classList.toggle('is-open', open);
      beyondTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    beyondTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!beyondPortal.classList.contains('is-open'));
    });
    document.addEventListener('click', (e) => {
      if (!beyondPortal.contains(e.target)) setOpen(false);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setOpen(false);
    });
  }

  // Bidirectional scroll-linked fade-in / fade-out nodes (zero scroll-hijacking, zero per-frame layout thrash)
  const fadeNodes = Array.from(document.querySelectorAll('[data-scroll-fade]')).map((el) => ({
    el,
    kind: el.dataset.scrollFade || 'item',
    curO: el.dataset.scrollFade === 'hero' ? 1 : 0,
    curY: el.dataset.scrollFade === 'hero' ? 0 : 24,
    curBlur: el.dataset.scrollFade === 'hero' ? 0 : 4,
    docCenterY: 0,
    wO: NaN,
    wY: NaN,
    wBlur: NaN,
    wHidden: null,
  }));

  let cachedVh = Math.max(1, window.innerHeight);
  let lastFadeSy = -1;
  let lastFadeNorm = -1;
  let fadesSettled = false;

  function measureFadeLayout() {
    cachedVh = Math.max(1, window.innerHeight);
    const sy = window.scrollY;
    for (let i = 0; i < fadeNodes.length; i++) {
      const node = fadeNodes[i];
      if (node.kind === 'hero') continue;
      const rect = node.el.getBoundingClientRect();
      // Store layout-neutral document-space vertical center so frames need 0 getBoundingClientRect() calls
      node.docCenterY = rect.top - node.curY + rect.height * 0.5 + sy;
    }
    fadesSettled = false;
  }

  measureFadeLayout();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(measureFadeLayout).catch(() => {});
  }
  if (typeof ResizeObserver === 'function' && document.body) {
    const fadeRo = new ResizeObserver(measureFadeLayout);
    fadeRo.observe(document.body);
  }

  function updateScrollFades(dt, scrollNorm) {
    const sy = window.scrollY;
    const scrollMoved = sy !== lastFadeSy || Math.abs(scrollNorm - lastFadeNorm) > 0.0001;
    if (!scrollMoved && fadesSettled) return;
    lastFadeSy = sy;
    lastFadeNorm = scrollNorm;

    const vh = cachedVh;
    const damp = 1 - Math.exp(-11.0 * dt);
    let allSettled = true;

    for (let i = 0; i < fadeNodes.length; i++) {
      const node = fadeNodes[i];
      let targetO = 1;
      let targetY = 0;
      let targetBlur = 0;

      if (node.kind === 'hero') {
        const p = Math.max(0, Math.min(1, sy / (vh * 0.52)));
        const easeOut = smootherstep(p);
        targetO = 1 - easeOut;
        targetY = -easeOut * 34;
        targetBlur = easeOut * 5.5;
      } else {
        const cy = node.docCenterY - sy;
        const ny = cy / vh;

        if (node.kind === 'footer') {
          const enter = smootherstep((1.06 - ny) / 0.22);
          targetO = scrollNorm > 0.96 ? 1 : enter;
          targetY = (1 - targetO) * 20;
          targetBlur = (1 - targetO) * 3.5;
        } else {
          // Crisp single-stage window: fade in (0.98 -> 0.72), fade out cleanly before top (0.28 -> 0.06)
          const enter = smootherstep((0.98 - ny) / 0.26);
          const exit = smootherstep((ny - 0.06) / 0.22);
          targetO = enter * exit;
          targetY = ny > 0.5 ? (1 - enter) * 28 : -(1 - exit) * 22;
          targetBlur = (1 - targetO) * 4.2;
        }
      }

      const dO = targetO - node.curO;
      const dY = targetY - node.curY;
      const dB = targetBlur - node.curBlur;
      if (Math.abs(dO) > 0.0008 || Math.abs(dY) > 0.015 || Math.abs(dB) > 0.015) {
        node.curO += dO * damp;
        node.curY += dY * damp;
        node.curBlur += dB * damp;
        allSettled = false;
      } else {
        node.curO = targetO;
        node.curY = targetY;
        node.curBlur = targetBlur;
      }

      if (Math.abs(node.curO - node.wO) > 0.0005 || Number.isNaN(node.wO)) {
        node.wO = node.curO;
        node.el.style.setProperty('--scroll-o', node.curO.toFixed(3));
        const hidden = node.curO < 0.08;
        if (hidden !== node.wHidden) {
          node.wHidden = hidden;
          node.el.classList.toggle('scroll-hidden', hidden);
        }
      }
      if (Math.abs(node.curY - node.wY) > 0.01 || Number.isNaN(node.wY)) {
        node.wY = node.curY;
        node.el.style.setProperty('--scroll-y', `${node.curY.toFixed(2)}px`);
      }
      if (Math.abs(node.curBlur - node.wBlur) > 0.01 || Number.isNaN(node.wBlur)) {
        node.wBlur = node.curBlur;
        node.el.style.setProperty('--scroll-blur', `${node.curBlur.toFixed(2)}px`);
      }
    }

    fadesSettled = allSettled;
  }

  // Interruptible silky anchor nav aligned with the 4-stage magnetic controller
  const STAGE_ANCHOR_MAP = { vista: 0, portal: 1, horizon: 3 };
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href').slice(1);
      if (targetId in STAGE_ANCHOR_MAP) {
        e.preventDefault();
        if (beyondPortal) beyondPortal.classList.remove('is-open');
        magneticScroll.glideToStage(STAGE_ANCHOR_MAP[targetId]);
        return;
      }
      const el = document.getElementById(targetId);
      if (el) {
        e.preventDefault();
        if (beyondPortal) beyondPortal.classList.remove('is-open');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });

  // Frame loop bridge — Pure, free-flowing autonomous 3D world + scroll choreography
  interaction.onUpdate((state, dt) => {
    magneticScroll.tick(dt);
    if (scene) scene.setScrollProgress(state.scroll);
    updateScrollFades(dt, state.scroll);
    swarmText.update(dt);

    if (hudScrollFill) {
      const fillKey = state.scroll.toFixed(4);
      if (fillKey !== lastHudScrollKey) {
        lastHudScrollKey = fillKey;
        hudScrollFill.style.transform = `scaleX(${fillKey})`;
      }
    }

    if (state.pointerVelocity > 0.015) {
      idlePointerTime = 0;
    } else {
      idlePointerTime += dt;
    }
    const targetBlend = idlePointerTime > 1.2 ? 1.0 : 0.0;
    autoPointerBlend += (targetBlend - autoPointerBlend) * (1 - Math.exp(-1.5 * dt));

    shaderPhase += dt;
    const lissX = Math.sin(shaderPhase * 0.38) * 0.56;
    const lissY = Math.cos(shaderPhase * 0.26) * 0.32 - 0.1;
    const activePx = state.pointer.x + (lissX - state.pointer.x) * autoPointerBlend;
    const activePy = state.pointer.y + (lissY - state.pointer.y) * autoPointerBlend;
    if (scene) scene.setPointer(activePx, activePy);

    // 1. Free-flowing 4-formation particle murmuration
    formationTimer += dt;
    if (formationTimer >= FORMATION_INTERVAL) {
      formationTimer = 0;
      activeFormation = (activeFormation + 1) % 4;
      if (scene) scene.setFormation(activeFormation);
    }

    // 2. Organic Obsidian <-> Blueprint dissolve
    blueprintTimer += dt;
    const bpHold = isBlueprint ? BLUEPRINT_HOLD : REALITY_HOLD;
    if (blueprintTimer >= bpHold) {
      blueprintTimer = 0;
      isBlueprint = !isBlueprint;
      if (scene) scene.setBlueprintMode(isBlueprint);
    }

    // 3. Soft breathing radial wave
    pulseTimer += dt;
    if (pulseTimer >= PULSE_INTERVAL) {
      pulseTimer = 0;
      if (scene) scene.triggerPulse();
    }

    // 4. Continuous organic optics breathing
    if (scene) {
      scene.setParams({
        turbulence: 0.50 + Math.sin(shaderPhase * 0.32) * 0.28,
        iridescence: 1.05 + Math.cos(shaderPhase * 0.24) * 0.45,
        rippleStrength: 1.05 + Math.sin(shaderPhase * 0.20 + 1.2) * 0.38,
      });
    }
  });

  window.addEventListener('resize', () => {
    measureFadeLayout();
    if (scene) scene.resize();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
