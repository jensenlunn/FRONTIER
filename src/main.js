import './styles/main.css';
import { AetherScene } from './scene/AetherScene.js';
import { InteractionEngine } from './ui/InteractionEngine.js';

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

  const scene = new AetherScene(canvasHost);
  const interaction = new InteractionEngine();

  let isBlueprint = false;
  let activeFormation = 0;
  let formationTimer = 0;
  let blueprintTimer = 0;
  let pulseTimer = 2.8;
  let shaderPhase = 0;
  let idlePointerTime = 2.0;
  let autoPointerBlend = 1.0;

  const hudScrollFill = document.getElementById('scroll-progress-fill');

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

  // Gentle proximity-based magnetic scroll snap (unhurried quintic glide)
  const snapSections = Array.from(document.querySelectorAll('.vista, .portal-stage'));
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let snapIdleTimer = null;
  let snapRafId = null;
  let isProgrammaticScroll = false;
  let isTouchActive = false;
  let anchorLockUntil = 0;

  function cancelGentleSnap() {
    if (snapIdleTimer !== null) {
      clearTimeout(snapIdleTimer);
      snapIdleTimer = null;
    }
    if (snapRafId !== null) {
      window.cancelAnimationFrame(snapRafId);
      snapRafId = null;
    }
    isProgrammaticScroll = false;
  }

  function getSectionSnapTarget(section, index) {
    const vh = Math.max(1, window.innerHeight);
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
    if (index === 0) return 0;
    if (index === snapSections.length - 1) return maxScroll;
    const rect = section.getBoundingClientRect();
    const docTop = rect.top + window.scrollY;
    const target = docTop + rect.height * 0.5 - vh * 0.5;
    return Math.max(0, Math.min(maxScroll, target));
  }

  function animateScrollTo(targetY, durationMs) {
    cancelGentleSnap();
    const startY = window.scrollY;
    const delta = targetY - startY;
    if (Math.abs(delta) < 1) return;

    const startTime = performance.now();
    isProgrammaticScroll = true;

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = smootherstep(progress);
      window.scrollTo({ top: startY + delta * eased, behavior: 'instant' });

      if (progress < 1) {
        snapRafId = window.requestAnimationFrame(step);
      } else {
        snapRafId = null;
        isProgrammaticScroll = false;
      }
    };

    snapRafId = window.requestAnimationFrame(step);
  }

  function evaluateGentleSnap() {
    if (reducedMotion?.matches || isTouchActive || performance.now() < anchorLockUntil) return;
    if (!snapSections.length) return;

    const currentY = window.scrollY;
    const vh = Math.max(1, window.innerHeight);
    const proximityThreshold = vh * 0.34;

    let nearestTarget = currentY;
    let nearestDist = Infinity;

    for (let i = 0; i < snapSections.length; i++) {
      const target = getSectionSnapTarget(snapSections[i], i);
      const dist = Math.abs(currentY - target);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestTarget = target;
      }
    }

    // Only glide into center when already approaching a section's center zone
    if (nearestDist > 3 && nearestDist <= proximityThreshold) {
      const duration = Math.min(1150, Math.max(620, 560 + nearestDist * 1.55));
      animateScrollTo(nearestTarget, duration);
    }
  }

  function scheduleGentleSnap() {
    if (snapIdleTimer !== null) clearTimeout(snapIdleTimer);
    snapIdleTimer = setTimeout(() => {
      snapIdleTimer = null;
      evaluateGentleSnap();
    }, 190);
  }

  window.addEventListener('scroll', () => {
    if (isProgrammaticScroll) return;
    scheduleGentleSnap();
  }, { passive: true });

  // Immediately yield back to the user on any manual scroll input
  window.addEventListener('wheel', () => {
    if (snapRafId !== null) cancelGentleSnap();
  }, { passive: true });

  window.addEventListener('touchstart', () => {
    isTouchActive = true;
    cancelGentleSnap();
  }, { passive: true });

  window.addEventListener('touchend', () => {
    isTouchActive = false;
    scheduleGentleSnap();
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    // Cancel snap if user grabs the scrollbar or clicks during glide
    if (snapRafId !== null && !e.target.closest('a[href^="#"]')) {
      cancelGentleSnap();
    }
  }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Space', ' ', 'Home', 'End'].includes(e.key)) {
      cancelGentleSnap();
    }
  });

  // Bidirectional scroll-linked fade-in / fade-out nodes
  const fadeNodes = Array.from(document.querySelectorAll('[data-scroll-fade]')).map((el) => ({
    el,
    kind: el.dataset.scrollFade || 'item',
    curO: el.dataset.scrollFade === 'hero' ? 1 : 0,
    curY: el.dataset.scrollFade === 'hero' ? 0 : 24,
    curBlur: el.dataset.scrollFade === 'hero' ? 0 : 4,
  }));

  function updateScrollFades(dt, scrollNorm) {
    const vh = Math.max(1, window.innerHeight);
    const sy = window.scrollY;
    const damp = 1 - Math.exp(-11.0 * dt);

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
        const rect = node.el.getBoundingClientRect();
        // Neutralize current transform offset so threshold math stays jitter-free
        const cy = rect.top - node.curY + rect.height * 0.5;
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

      node.curO += (targetO - node.curO) * damp;
      node.curY += (targetY - node.curY) * damp;
      node.curBlur += (targetBlur - node.curBlur) * damp;

      node.el.style.setProperty('--scroll-o', node.curO.toFixed(3));
      node.el.style.setProperty('--scroll-y', `${node.curY.toFixed(2)}px`);
      node.el.style.setProperty('--scroll-blur', `${node.curBlur.toFixed(2)}px`);
      node.el.classList.toggle('scroll-hidden', node.curO < 0.08);
    }
  }

  // Smooth anchor nav using the same unhurried quintic glide
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href').slice(1);
      const el = document.getElementById(targetId);
      if (el) {
        e.preventDefault();
        if (beyondPortal) beyondPortal.classList.remove('is-open');
        const idx = snapSections.indexOf(el);
        const targetY = idx >= 0 ? getSectionSnapTarget(el, idx) : el.getBoundingClientRect().top + window.scrollY;
        const dist = Math.abs(targetY - window.scrollY);
        const duration = Math.min(1350, Math.max(700, 620 + dist * 0.35));
        anchorLockUntil = performance.now() + duration + 120;
        animateScrollTo(targetY, duration);
      }
    });
  });

  // Frame loop bridge — Pure, free-flowing autonomous 3D world + scroll choreography
  interaction.onUpdate((state, dt) => {
    scene.setScrollProgress(state.scroll);
    updateScrollFades(dt, state.scroll);

    if (hudScrollFill) {
      hudScrollFill.style.transform = `scaleX(${state.scroll.toFixed(4)})`;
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
    scene.setPointer(activePx, activePy);

    // 1. Free-flowing 4-formation particle murmuration
    formationTimer += dt;
    if (formationTimer >= FORMATION_INTERVAL) {
      formationTimer = 0;
      activeFormation = (activeFormation + 1) % 4;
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
  });

  window.addEventListener('resize', () => scene.resize());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
