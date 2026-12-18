import './styles/main.css';
import { AetherScene } from './scene/AetherScene.js';
import { InteractionEngine } from './ui/InteractionEngine.js';

const WORKS = [
  {
    index: 0,
    code: '01 / NEURAL KNOT',
    title: 'Obsidian Resonance',
    category: 'WebGPU / Procedural Sculpture',
    year: '2026',
    summary:
      'Real-time 24,000-particle toroidal field reacting to cursor proximity and volumetric light shafts inside a brutalist concrete atrium.',
    metrics: ['24K GPU Particles', '60 FPS Locked', 'Zero External Textures'],
  },
  {
    index: 1,
    code: '02 / HELIX TOWER',
    title: 'Chronicle Spire',
    category: 'Spatial Architecture / GLSL',
    year: '2026',
    summary:
      'Double-helix architectural monolith transitioning seamlessly from CAD wireframe blueprints into physically lit obsidian surfaces.',
    metrics: ['Blueprint Sweep', '3/4 Cinematic Light', 'Instanced Colonnade'],
  },
  {
    index: 2,
    code: '03 / ORBITAL RING',
    title: 'Aether Satellites',
    category: 'Generative Optics / Shaders',
    year: '2025',
    summary:
      'Tilted planetary particle disk coupled with chromatic Fresnel dispersion and silk-smooth particle murmuration.',
    metrics: ['Chromatic Fresnel', 'Staggered Morph', 'Cursor Repulsion'],
  },
  {
    index: 3,
    code: '04 / WAVE TERRAIN',
    title: 'Liquid Horizon',
    category: 'Fluid Caustics / Interactive Lab',
    year: '2025',
    summary:
      'Topographic wave field hovering over a mirror-black water floor with live concentric cursor ripples and dual-layer caustics.',
    metrics: ['6-Slot Ripple Buffer', 'Dual Caustics', 'Live Shader Sliders'],
  },
];

// Silky Autonomous Choreography Cadence (seconds)
const FORMATION_INTERVAL = 7.6; // 3.6s liquid morph + 4.0s graceful hold
const REALITY_HOLD = 10.5;      // 3.6s dissolve + ~7s obsidian hold
const BLUEPRINT_HOLD = 7.2;     // 3.6s dissolve + ~3.6s blueprint hold
const PULSE_INTERVAL = 6.4;     // Soft breathing radial wave cadence

function boot() {
  const canvasHost = document.getElementById('webgl-canvas');
  if (!canvasHost) return;

  const scene = new AetherScene(canvasHost);
  const interaction = new InteractionEngine();

  // State
  let isBlueprint = false;
  let activeFormation = 0;

  // Autonomous choreography timers
  let formationTimer = 0;
  let blueprintTimer = 0;
  let pulseTimer = 2.6;
  let shaderPhase = 0;
  let idlePointerTime = 2.0;
  let autoPointerBlend = 1.0;
  let manualSliderHold = 0;
  let pulseFlashTimeout = null;

  // HUD elements
  const hudCoords = document.getElementById('hud-coords');
  const hudFps = document.getElementById('hud-fps');
  const hudScrollFill = document.getElementById('scroll-progress-fill');
  const btnBlueprint = document.getElementById('btn-blueprint');
  const blueprintLabel = document.getElementById('blueprint-label');
  const btnPulse = document.getElementById('btn-pulse');
  const workCards = Array.from(document.querySelectorAll('.work-card'));
  const formationBtns = Array.from(document.querySelectorAll('.formation-btn'));
  const modal = document.getElementById('work-modal');
  const modalCode = document.getElementById('modal-code');
  const modalTitle = document.getElementById('modal-title');
  const modalMeta = document.getElementById('modal-meta');
  const modalSummary = document.getElementById('modal-summary');
  const modalMetrics = document.getElementById('modal-metrics');
  const modalClose = document.getElementById('modal-close');
  const toastEl = document.getElementById('toast');

  // Shader lab sliders
  const slTurb = document.getElementById('sl-turbulence');
  const slIrid = document.getElementById('sl-iridescence');
  const slRipple = document.getElementById('sl-ripple');
  const valTurb = document.getElementById('val-turbulence');
  const valIrid = document.getElementById('val-iridescence');
  const valRipple = document.getElementById('val-ripple');

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 1800);
  }

  function flashPulseButton() {
    if (!btnPulse) return;
    btnPulse.classList.add('pulse-flash');
    if (pulseFlashTimeout) clearTimeout(pulseFlashTimeout);
    pulseFlashTimeout = setTimeout(() => btnPulse.classList.remove('pulse-flash'), 1200);
  }

  function firePulse() {
    scene.triggerPulse();
    flashPulseButton();
  }

  function setBlueprintState(nextBlueprint) {
    isBlueprint = Boolean(nextBlueprint);
    scene.setBlueprintMode(isBlueprint);
    if (blueprintLabel) {
      blueprintLabel.textContent = isBlueprint ? 'BLUEPRINT' : 'OBSIDIAN';
    }
    btnBlueprint?.classList.toggle('active', isBlueprint);
    blueprintTimer = 0;
  }

  function selectFormation(idx) {
    activeFormation = ((idx % 4) + 4) % 4;
    formationTimer = 0;
    scene.setFormation(activeFormation);

    formationBtns.forEach((btn) => {
      const bIdx = Number(btn.dataset.formation);
      const isActive = bIdx === activeFormation;
      btn.classList.toggle('active', isActive);
      btn.style.setProperty('--dock-progress', '0');
    });
    workCards.forEach((card) => {
      const cIdx = Number(card.dataset.formation);
      card.classList.toggle('active', cIdx === activeFormation);
    });
  }

  function openWorkModal(idx) {
    const item = WORKS[idx];
    if (!item || !modal) return;
    selectFormation(idx);
    modalCode.textContent = item.code;
    modalTitle.textContent = item.title;
    modalMeta.textContent = `${item.category} · ${item.year}`;
    modalSummary.textContent = item.summary;
    modalMetrics.innerHTML = item.metrics.map((m) => `<span>${m}</span>`).join('');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeWorkModal() {
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  // Optional direct clicks still work smoothly and simply reset the cycle timer
  btnBlueprint?.addEventListener('click', () => {
    setBlueprintState(!isBlueprint);
  });

  btnPulse?.addEventListener('click', () => {
    pulseTimer = 0;
    firePulse();
  });

  formationBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.formation);
      selectFormation(idx);
    });
  });

  workCards.forEach((card) => {
    const idx = Number(card.dataset.formation);
    card.addEventListener('click', () => openWorkModal(idx));
  });

  modalClose?.addEventListener('click', closeWorkModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeWorkModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeWorkModal();
    if (e.key === 'b' || e.key === 'B') setBlueprintState(!isBlueprint);
    if (e.key === ' ') {
      if (document.activeElement?.tagName !== 'BUTTON' && document.activeElement?.tagName !== 'INPUT') {
        pulseTimer = 0;
        firePulse();
      }
    }
  });

  // Live shader sliders (manual drag pauses auto-breathing for 10s)
  slTurb?.addEventListener('input', (e) => {
    manualSliderHold = 10.0;
    const v = parseFloat(e.target.value);
    scene.setParams({ turbulence: v });
    if (valTurb) valTurb.textContent = v.toFixed(2);
  });
  slIrid?.addEventListener('input', (e) => {
    manualSliderHold = 10.0;
    const v = parseFloat(e.target.value);
    scene.setParams({ iridescence: v });
    if (valIrid) valIrid.textContent = v.toFixed(2);
  });
  slRipple?.addEventListener('input', (e) => {
    manualSliderHold = 10.0;
    const v = parseFloat(e.target.value);
    scene.setParams({ rippleStrength: v });
    if (valRipple) valRipple.textContent = v.toFixed(2);
  });

  // Copy email button
  const btnCopyEmail = document.getElementById('btn-copy-email');
  btnCopyEmail?.addEventListener('click', () => {
    const email = 'hello@aether-monolith.dev';
    const done = () => showToast(`Copied: ${email}`);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(done).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = email;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch {}
        document.body.removeChild(ta);
        done();
      });
    } else {
      done();
    }
  });

  // Smooth anchor nav
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href').slice(1);
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        e.preventDefault();
        targetEl.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // Magnetic buttons
  interaction.bindMagnetic('.magnetic', { strength: 0.28, maxOffset: 14 });

  // Frame loop bridge + Always-On Silky Autonomous Choreography
  let hudTick = 0;
  interaction.onUpdate((state, dt) => {
    scene.setScrollProgress(state.scroll);

    // Seamless blend between live cursor and idle Lissajous orbital attractor
    if (state.pointerVelocity > 0.015) {
      idlePointerTime = 0;
    } else {
      idlePointerTime += dt;
    }
    const targetBlend = idlePointerTime > 1.2 && !modal?.classList.contains('open') ? 1.0 : 0.0;
    autoPointerBlend += (targetBlend - autoPointerBlend) * (1 - Math.exp(-1.6 * dt));

    const lissX = Math.sin(shaderPhase * 0.42) * 0.58;
    const lissY = Math.cos(shaderPhase * 0.29) * 0.34 - 0.1;
    const activePx = state.pointer.x + (lissX - state.pointer.x) * autoPointerBlend;
    const activePy = state.pointer.y + (lissY - state.pointer.y) * autoPointerBlend;
    scene.setPointer(activePx, activePy);

    if (hudScrollFill) {
      hudScrollFill.style.transform = `scaleX(${state.scroll.toFixed(4)})`;
    }

    if (!modal?.classList.contains('open')) {
      shaderPhase += dt;

      // 1. Silky continuous cycling across all 4 Aether formations
      formationTimer += dt;
      const formProgress = Math.min(1, formationTimer / FORMATION_INTERVAL);
      const activeDockBtn = formationBtns[activeFormation];
      if (activeDockBtn) {
        activeDockBtn.style.setProperty('--dock-progress', formProgress.toFixed(3));
      }
      if (formationTimer >= FORMATION_INTERVAL) {
        selectFormation((activeFormation + 1) % 4);
      }

      // 2. Silky continuous cycling between Obsidian Reality and Blueprint Wireframe
      blueprintTimer += dt;
      const bpHold = isBlueprint ? BLUEPRINT_HOLD : REALITY_HOLD;
      const bpProgress = Math.min(1, blueprintTimer / bpHold);
      btnBlueprint?.style.setProperty('--bp-progress', bpProgress.toFixed(3));
      if (blueprintTimer >= bpHold) {
        setBlueprintState(!isBlueprint);
      }

      // 3. Soft breathing radial wave pulse (decoupled from formation morph)
      pulseTimer += dt;
      if (pulseTimer >= PULSE_INTERVAL) {
        pulseTimer = 0;
        firePulse();
      }

      // 4. Organic Shader Lab breathing (unless user recently dragged a slider)
      if (manualSliderHold > 0) {
        manualSliderHold = Math.max(0, manualSliderHold - dt);
      } else {
        const autoTurb = 0.52 + Math.sin(shaderPhase * 0.35) * 0.30;
        const autoIrid = 1.05 + Math.cos(shaderPhase * 0.26) * 0.48;
        const autoRip = 1.05 + Math.sin(shaderPhase * 0.22 + 1.2) * 0.42;
        scene.setParams({
          turbulence: autoTurb,
          iridescence: autoIrid,
          rippleStrength: autoRip,
        });
        if (hudTick > 0.1) {
          if (slTurb) slTurb.value = autoTurb.toFixed(2);
          if (valTurb) valTurb.textContent = autoTurb.toFixed(2);
          if (slIrid) slIrid.value = autoIrid.toFixed(2);
          if (valIrid) valIrid.textContent = autoIrid.toFixed(2);
          if (slRipple) slRipple.value = autoRip.toFixed(2);
          if (valRipple) valRipple.textContent = autoRip.toFixed(2);
        }
      }
    }

    hudTick += dt;
    if (hudTick > 0.12) {
      hudTick = 0;
      if (hudCoords) {
        hudCoords.textContent = `X ${activePx.toFixed(2)} · Y ${activePy.toFixed(2)}`;
      }
      if (hudFps) {
        hudFps.textContent = `${scene.getFps()} FPS`;
      }
    }
  });

  window.addEventListener('resize', () => scene.resize());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
