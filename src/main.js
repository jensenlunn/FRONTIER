import './styles/main.css';
import { AetherScene } from './scene/AetherScene.js';
import { InteractionEngine } from './ui/InteractionEngine.js';
import { SwarmTextMorph } from './ui/SwarmTextMorph.js';
import { MagneticScrollController } from './ui/MagneticScrollController.js';
import { FLAGSHIP_MODELS } from './data/flagshipModels.js';

// Free-flowing, unhurried autonomous rhythms (seconds)
const FORMATION_INTERVAL = 8.2;
const REALITY_HOLD = 11.5;
const BLUEPRINT_HOLD = 7.4;
const PULSE_INTERVAL = 6.8;
const FORMATION_COUNT = 6;
const INTRO_DURATION = 1.15;

const FALLBACK_BACKDROP =
  'radial-gradient(ellipse 80% 60% at 50% 42%, rgba(20, 56, 86, 0.42) 0%, rgba(7, 16, 28, 0.88) 54%, #04070c 100%)';

function smootherstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function boot() {
  const canvasHost = document.getElementById('webgl-canvas');

  const applyWebGLFallback = (active) => {
    if (!canvasHost) return;
    canvasHost.classList.toggle('is-webgl-fallback', active);
    canvasHost.style.background = active ? FALLBACK_BACKDROP : '';
  };

  let scene = null;
  if (canvasHost) {
    try {
      scene = new AetherScene(canvasHost, {
        autoStart: false,
        onContextLost: () => applyWebGLFallback(true),
        onContextRestored: () => applyWebGLFallback(false),
      });
    } catch (err) {
      console.warn('[FRONTIER] WebGL initialization failed; degrading to static backdrop.', err);
      scene = null;
      canvasHost.replaceChildren();
      applyWebGLFallback(true);
    }
  }

  const interaction = new InteractionEngine();
  const swarmText = new SwarmTextMorph(FLAGSHIP_MODELS);
  const magneticScroll = new MagneticScrollController();

  let isBlueprint = false;
  let activeFormation = 0;
  let formationTimer = 0;
  let blueprintTimer = 0;
  let pulseTimer = 2.8;
  let shaderPhase = 0;
  let lastScrollFill = -1;

  const hudScrollFill = document.getElementById('scroll-progress-fill');
  const reducedMotionMql = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;

  // Unified entrance choreography synced to the first rendered frame
  const docEl = document.documentElement;
  const skipIntro = Boolean(reducedMotionMql?.matches) || window.scrollY > 24;
  let introStarted = false;
  let introDomTriggered = false;
  let introFinished = skipIntro;
  let introElapsed = skipIntro ? INTRO_DURATION : 0;
  let introFinishTimer = 0;

  const finishDomIntro = () => {
    clearTimeout(window.__frontierIntroTimer);
    clearTimeout(introFinishTimer);
    docEl.classList.remove('is-intro', 'is-intro-ready');
    docEl.classList.add('is-intro-done');
  };

  const finishIntro = () => {
    if (introFinished) return;
    introFinished = true;
    introElapsed = INTRO_DURATION;
    finishDomIntro();
    scene?.setIntroProgress?.(1);
  };

  const triggerDomIntro = () => {
    if (introDomTriggered || introFinished) return;
    introDomTriggered = true;
    if (reducedMotionMql?.matches || window.scrollY > 24) {
      finishIntro();
      return;
    }
    requestAnimationFrame(() => {
      if (introFinished) return;
      docEl.classList.remove('is-intro');
      docEl.classList.add('is-intro-ready');
      introFinishTimer = window.setTimeout(finishDomIntro, 1050);
    });
  };

  if (skipIntro) {
    finishDomIntro();
    scene?.setIntroProgress?.(1);
  } else {
    scene?.setIntroProgress?.(0);
  }

  window.addEventListener(
    'scroll',
    () => {
      if (!introFinished && window.scrollY > 12) finishDomIntro();
    },
    { passive: true, once: true }
  );

  // Touch & click toggle support for the footer bottom-left BEYOND portal
  const beyondPortal = document.getElementById('beyond-portal');
  const beyondTrigger = document.getElementById('beyond-trigger');
  const setBeyondOpen = (open) => {
    if (!beyondPortal || !beyondTrigger) return;
    beyondPortal.classList.toggle('is-open', open);
    beyondTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  if (beyondPortal && beyondTrigger) {
    beyondTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setBeyondOpen(!beyondPortal.classList.contains('is-open'));
    });
    document.addEventListener('click', (e) => {
      if (!beyondPortal.contains(e.target)) setBeyondOpen(false);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setBeyondOpen(false);
    });
  }

  // Bidirectional scroll-linked fade-in / fade-out nodes with cached document coordinates
  // (eliminates per-frame getBoundingClientRect() layout thrashing)
  const fadeNodes = Array.from(document.querySelectorAll('[data-scroll-fade]')).map((el) => {
    const kind = el.dataset.scrollFade || 'item';
    const isHero = kind === 'hero';
    return {
      el,
      kind,
      docCenterY: 0,
      curO: isHero ? 1 : 0,
      curY: isHero ? 0 : 24,
      curBlur: isHero ? 0 : 4,
      lastO: NaN,
      lastY: NaN,
      lastBlur: NaN,
      isHidden: null,
      filterCleared: false,
    };
  });

  function measureFadeNodes() {
    const sy = window.scrollY;
    for (let i = 0; i < fadeNodes.length; i++) {
      const node = fadeNodes[i];
      if (node.kind === 'hero') continue;
      const rect = node.el.getBoundingClientRect();
      // Neutralize current translateY so cached document-space center stays jitter-free
      node.docCenterY = rect.top - node.curY + sy + rect.height * 0.5;
    }
  }

  measureFadeNodes();
  document.fonts?.ready.then(measureFadeNodes);
  if (typeof ResizeObserver !== 'undefined') {
    const fadeRo = new ResizeObserver(measureFadeNodes);
    fadeRo.observe(document.documentElement);
  }

  function updateScrollFades(dt, scrollNorm) {
    const vh = Math.max(1, window.innerHeight);
    const sy = window.scrollY;
    const damp = 1 - Math.exp(-11.0 * dt);
    const reduceMotion = Boolean(reducedMotionMql?.matches);

    for (let i = 0; i < fadeNodes.length; i++) {
      const node = fadeNodes[i];
      let targetO = 1;
      let targetY = 0;
      let targetBlur = 0;

      if (node.kind === 'hero') {
        const p = Math.max(0, Math.min(1, sy / (vh * 0.52)));
        const easeOut = smootherstep(p);
        targetO = 1 - easeOut;
        targetY = reduceMotion ? 0 : -easeOut * 34;
        targetBlur = reduceMotion ? 0 : easeOut * 5.5;
      } else {
        const cy = node.docCenterY - sy;
        const ny = cy / vh;

        if (node.kind === 'footer') {
          const enter = smootherstep((1.06 - ny) / 0.22);
          targetO = scrollNorm > 0.96 ? 1 : enter;
          targetY = reduceMotion ? 0 : (1 - targetO) * 20;
          targetBlur = reduceMotion ? 0 : (1 - targetO) * 3.5;
        } else {
          // Crisp single-stage window: fade in (0.98 -> 0.72), fade out cleanly before top (0.28 -> 0.06)
          const enter = smootherstep((0.98 - ny) / 0.26);
          const exit = smootherstep((ny - 0.06) / 0.22);
          targetO = enter * exit;
          targetY = reduceMotion ? 0 : ny > 0.5 ? (1 - enter) * 28 : -(1 - exit) * 22;
          targetBlur = reduceMotion ? 0 : (1 - targetO) * 4.2;
        }
      }

      const dO = targetO - node.curO;
      const dY = targetY - node.curY;
      const dB = targetBlur - node.curBlur;

      node.curO = Math.abs(dO) < 0.001 ? targetO : node.curO + dO * damp;
      node.curY = Math.abs(dY) < 0.02 ? targetY : node.curY + dY * damp;
      node.curBlur = Math.abs(dB) < 0.02 ? targetBlur : node.curBlur + dB * damp;

      if (Number.isNaN(node.lastO) || Math.abs(node.curO - node.lastO) >= 0.001) {
        node.el.style.setProperty('--scroll-o', node.curO.toFixed(3));
        node.lastO = node.curO;
      }

      if (Number.isNaN(node.lastY) || Math.abs(node.curY - node.lastY) >= 0.02) {
        node.el.style.setProperty('--scroll-y', `${node.curY.toFixed(2)}px`);
        node.lastY = node.curY;
      }

      if (node.curBlur < 0.05) {
        if (!node.filterCleared) {
          node.el.style.filter = 'none';
          node.filterCleared = true;
          node.lastBlur = 0;
        }
      } else {
        if (node.filterCleared) {
          node.el.style.filter = '';
          node.filterCleared = false;
        }
        if (Number.isNaN(node.lastBlur) || Math.abs(node.curBlur - node.lastBlur) >= 0.02) {
          node.el.style.setProperty('--scroll-blur', `${node.curBlur.toFixed(2)}px`);
          node.lastBlur = node.curBlur;
        }
      }

      const isHidden = node.curO < 0.08;
      if (isHidden !== node.isHidden) {
        node.el.classList.toggle('scroll-hidden', isHidden);
        node.isHidden = isHidden;
      }
    }
  }

  // Interruptible silky anchor nav aligned with the 4-stage magnetic controller
  const STAGE_ANCHOR_MAP = { vista: 0, portal: 1, horizon: 3 };
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href').slice(1);
      if (targetId in STAGE_ANCHOR_MAP) {
        e.preventDefault();
        setBeyondOpen(false);
        magneticScroll.glideToStage(STAGE_ANCHOR_MAP[targetId]);
        return;
      }
      const el = document.getElementById(targetId);
      if (el) {
        e.preventDefault();
        setBeyondOpen(false);
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });

  // Unified single-RAF frame loop — synchronizes DOM, magnetic scroll, text swarm & WebGL
  // (automatically pauses when tab is hidden via InteractionEngine's visibilitychange listener)
  interaction.onUpdate((state, dt) => {
    if (!introFinished) {
      if (!introStarted) {
        introStarted = true;
        scene?.setIntroProgress?.(0);
      } else {
        introElapsed = Math.min(INTRO_DURATION, introElapsed + dt);
        scene?.setIntroProgress?.(introElapsed / INTRO_DURATION);
        if (introElapsed >= INTRO_DURATION) {
          introFinished = true;
        }
      }
      triggerDomIntro();
    }

    magneticScroll.tick(dt);
    updateScrollFades(dt, state.scroll);
    swarmText.update(dt);

    if (hudScrollFill && Math.abs(state.scroll - lastScrollFill) > 0.0001) {
      hudScrollFill.style.transform = `scaleX(${state.scroll.toFixed(4)})`;
      lastScrollFill = state.scroll;
    }

    if (!scene) return;

    scene.setScrollProgress(state.scroll);

    shaderPhase += dt;

    if (state.pointerVelocity > 0.004) {
      scene.setPointer(state.pointer.x, state.pointer.y);
    }

    // 1. Free-flowing 6-formation particle murmuration
    formationTimer += dt;
    if (formationTimer >= FORMATION_INTERVAL) {
      formationTimer = 0;
      const count = scene.formationCount || FORMATION_COUNT;
      activeFormation = (activeFormation + 1) % count;
      scene.setFormation(activeFormation);
    }

    // 2. Organic Obsidian <-> Blueprint dissolve
    blueprintTimer += dt;
    const bpHold = isBlueprint ? BLUEPRINT_HOLD : REALITY_HOLD;
    if (blueprintTimer >= bpHold) {
      blueprintTimer = 0;
      isBlueprint = !isBlueprint;
      scene.setBlueprintMode(isBlueprint);
    }

    // 3. Soft breathing radial wave
    pulseTimer += dt;
    if (pulseTimer >= PULSE_INTERVAL) {
      pulseTimer = 0;
      scene.triggerPulse();
    }

    // 4. Continuous organic optics breathing
    scene.setParams({
      turbulence: 0.50 + Math.sin(shaderPhase * 0.32) * 0.28,
      iridescence: 1.05 + Math.cos(shaderPhase * 0.24) * 0.45,
      rippleStrength: 1.05 + Math.sin(shaderPhase * 0.20 + 1.2) * 0.38,
    });

    scene.render(dt);
  });

  window.addEventListener(
    'resize',
    () => {
      scene?.resize();
      measureFadeNodes();
    },
    { passive: true }
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
