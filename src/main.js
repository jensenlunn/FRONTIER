import './styles/main.css';
import { AetherScene } from './scene/AetherScene.js';
import { InteractionEngine } from './ui/InteractionEngine.js';

// Free-flowing, unhurried autonomous rhythms (seconds) — unchanged visual choreography
const FORMATION_INTERVAL = 8.2;
const REALITY_HOLD = 11.5;
const BLUEPRINT_HOLD = 7.4;
const PULSE_INTERVAL = 6.8;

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

  // Frame loop bridge — Pure, free-flowing autonomous 3D world
  interaction.onUpdate((state, dt) => {
    scene.setScrollProgress(state.scroll);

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

    // 2. Organic Obsidian <-> Blueprint architectural dissolve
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
