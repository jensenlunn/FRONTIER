import './styles/main.css';
import { AetherScene } from './scene/AetherScene.js';
import { SoundEngine } from './audio/SoundEngine.js';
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
    category: 'Generative Optics / Audio',
    year: '2025',
    summary:
      'Tilted planetary particle disk coupled with chromatic Fresnel dispersion and real-time Web Audio harmonic arpeggios.',
    metrics: ['Chromatic Fresnel', 'Web Audio Synth', 'Cursor Repulsion'],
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

// Autonomous Choreography Cadence (seconds)
const FORMATION_INTERVAL = 6.0;
const REALITY_HOLD = 9.5;
const BLUEPRINT_HOLD = 5.0;
const PULSE_INTERVAL = 4.2;

function boot() {
  const canvasHost = document.getElementById('webgl-canvas');
  if (!canvasHost) return;

  const scene = new AetherScene(canvasHost);
  const sound = new SoundEngine({ masterVolume: 0.22 });
  const interaction = new InteractionEngine();

  // State
  let isAuto = true;
  let isBlueprint = false;
  let activeFormation = 0;

  // Autonomous choreography timers
  let formationTimer = 0;
  let blueprintTimer = 0;
  let pulseTimer = 1.4;
  let shaderPhase = 0;
  let idlePointerTime = 2.0;
  let manualSliderHold = 0;
  let pulseFlashTimeout = null;

  // HUD elements
  const hudCoords = document.getElementById('hud-coords');
  const hudFps = document.getElementById('hud-fps');
  const hudScrollFill = document.getElementById('scroll-progress-fill');
  const btnAuto = document.getElementById('btn-auto');
  const autoLabel = document.getElementById('auto-label');
  const btnBlueprint = document.getElementById('btn-blueprint');
  const blueprintLabel = document.getElementById('blueprint-label');
  const btnAudio = document.getElementById('btn-audio');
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
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2000);
  }

  function flashPulseButton() {
    if (!btnPulse) return;
    btnPulse.classList.add('pulse-flash');
    if (pulseFlashTimeout) clearTimeout(pulseFlashTimeout);
    pulseFlashTimeout = setTimeout(() => btnPulse.classList.remove('pulse-flash'), 620);
  }

  function firePulse(playSound = true, toast = false) {
    scene.triggerPulse();
    flashPulseButton();
    if (playSound) sound.playMorphChime(activeFormation);
    if (toast) showToast('Radial Shockwave Triggered');
  }

  function setBlueprintState(nextBlueprint, { playSound = true, toast = false } = {}) {
    isBlueprint = Boolean(nextBlueprint);
    scene.setBlueprintMode(isBlueprint);
    if (playSound) sound.playBlueprintToggle(isBlueprint);
    if (blueprintLabel) {
      blueprintLabel.textContent = isBlueprint ? 'REALITY' : 'BLUEPRINT';
    } else if (btnBlueprint) {
      btnBlueprint.textContent = isBlueprint ? 'REALITY' : 'BLUEPRINT';
    }
    btnBlueprint?.classList.toggle('active', isBlueprint);
    blueprintTimer = 0;
    if (toast) {
      showToast(isBlueprint ? 'Architectural Blueprint Mode' : 'Obsidian Reality Mode');
    }
  }

  function selectFormation(idx, playSound = true) {
    activeFormation = ((idx % 4) + 4) % 4;
    formationTimer = 0;
    scene.setFormation(activeFormation);
    firePulse(playSound, false);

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

  function setAutoMode(enabled, toast = true) {
    isAuto = Boolean(enabled);
    btnAuto?.classList.toggle('active', isAuto);
    btnAuto?.setAttribute('aria-pressed', String(isAuto));
    if (autoLabel) autoLabel.textContent = isAuto ? 'AUTO ON' : 'AUTO PAUSED';
    if (!isAuto) {
      btnBlueprint?.style.setProperty('--bp-progress', '0');
      formationBtns.forEach((btn) => btn.style.setProperty('--dock-progress', '0'));
    }
    if (toast) {
      showToast(isAuto ? 'Autonomous Choreography Active' : 'Auto Cycle Paused');
    }
  }

  function openWorkModal(idx) {
    const item = WORKS[idx];
    if (!item || !modal) return;
    selectFormation(idx, true);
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

  // Bind controls
  btnAuto?.addEventListener('click', () => {
    sound.playTick();
    setAutoMode(!isAuto, true);
  });

  btnBlueprint?.addEventListener('click', () => {
    setBlueprintState(!isBlueprint, { playSound: true, toast: true });
  });

  btnAudio?.addEventListener('click', () => {
    const enabled = sound.toggle();
    btnAudio.textContent = enabled ? 'SOUND ON' : 'SOUND OFF';
    btnAudio.classList.toggle('active', enabled);
    if (enabled) {
      sound.playMorphChime(activeFormation);
      showToast('Procedural Web Audio Active');
    } else {
      showToast('Sound Muted');
    }
  });

  btnPulse?.addEventListener('click', () => {
    pulseTimer = 0;
    firePulse(true, true);
  });

  formationBtns.forEach((btn) => {
    btn.addEventListener('mouseenter', () => sound.playTick());
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.formation);
      selectFormation(idx, true);
    });
  });

  workCards.forEach((card) => {
    const idx = Number(card.dataset.formation);
    card.addEventListener('mouseenter', () => {
      sound.playTick();
      selectFormation(idx, false);
    });
    card.addEventListener('click', () => openWorkModal(idx));
  });

  modalClose?.addEventListener('click', closeWorkModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeWorkModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeWorkModal();
    if (e.key === 'a' || e.key === 'A') btnAuto?.click();
    if (e.key === 'b' || e.key === 'B') btnBlueprint?.click();
    if (e.key === ' ') {
      if (document.activeElement?.tagName !== 'BUTTON' && document.activeElement?.tagName !== 'INPUT') {
        pulseTimer = 0;
        firePulse(true, false);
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
    const done = () => {
      sound.playTick();
      showToast(`Copied: ${email}`);
    };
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
        sound.playTick();
        targetEl.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // Magnetic buttons
  interaction.bindMagnetic('.magnetic', { strength: 0.28, maxOffset: 14 });

  // Frame loop bridge + Autonomous Choreography Engine
  let hudTick = 0;
  interaction.onUpdate((state, dt) => {
    scene.setScrollProgress(state.scroll);
    sound.setPointerVelocity(state.pointerVelocity);

    if (state.pointerVelocity > 0.015) {
      idlePointerTime = 0;
    } else {
      idlePointerTime += dt;
    }

    let activePx = state.pointer.x;
    let activePy = state.pointer.y;

    // When AUTO is ON and cursor is idle, glide a luminous Lissajous attractor
    // to create organic camera drift, particle repulsion, and mirror water ripples
    if (isAuto && idlePointerTime > 1.4 && !modal?.classList.contains('open')) {
      activePx = Math.sin(shaderPhase * 0.48) * 0.62;
      activePy = Math.cos(shaderPhase * 0.34) * 0.38 - 0.12;
    }
    scene.setPointer(activePx, activePy);

    if (hudScrollFill) {
      hudScrollFill.style.transform = `scaleX(${state.scroll.toFixed(4)})`;
    }

    // Autonomous Choreography (4 Formations + Blueprint/Reality + Pulse + Shader Breathing)
    if (isAuto && !modal?.classList.contains('open')) {
      shaderPhase += dt;

      // 1. Cycle the 4 Aether particle formations
      formationTimer += dt;
      const formProgress = Math.min(1, formationTimer / FORMATION_INTERVAL);
      const activeDockBtn = formationBtns[activeFormation];
      if (activeDockBtn) {
        activeDockBtn.style.setProperty('--dock-progress', formProgress.toFixed(3));
      }
      if (formationTimer >= FORMATION_INTERVAL) {
        selectFormation((activeFormation + 1) % 4, true);
      }

      // 2. Cycle Top-Right Blueprint <-> Reality
      blueprintTimer += dt;
      const bpHold = isBlueprint ? BLUEPRINT_HOLD : REALITY_HOLD;
      const bpProgress = Math.min(1, blueprintTimer / bpHold);
      btnBlueprint?.style.setProperty('--bp-progress', bpProgress.toFixed(3));
      if (blueprintTimer >= bpHold) {
        setBlueprintState(!isBlueprint, { playSound: true, toast: false });
      }

      // 3. Rhythmic Radial Shockwave Pulse
      pulseTimer += dt;
      if (pulseTimer >= PULSE_INTERVAL) {
        pulseTimer = 0;
        firePulse(false, false);
      }

      // 4. Organic Shader Lab breathing (unless user recently dragged a slider)
      if (manualSliderHold > 0) {
        manualSliderHold = Math.max(0, manualSliderHold - dt);
      } else {
        const autoTurb = 0.52 + Math.sin(shaderPhase * 0.42) * 0.34;
        const autoIrid = 1.05 + Math.cos(shaderPhase * 0.31) * 0.52;
        const autoRip = 1.1 + Math.sin(shaderPhase * 0.27 + 1.2) * 0.48;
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
        const px = activePx.toFixed(2);
        const py = activePy.toFixed(2);
        hudCoords.textContent = `X ${px} · Y ${py}`;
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
