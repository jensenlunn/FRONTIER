import './styles/main.css';
import { AetherScene } from './scene/AetherScene.js';
import { InteractionEngine } from './ui/InteractionEngine.js';

const WORKS = [
  {
    index: 0,
    code: '01 / MULTI-AGENT RUNTIME',
    title: 'Autonomous Swarm Studio',
    category: 'Agent Systems / Orchestration',
    year: '2026',
    summary:
      'A multi-agent execution environment designed for parallel research, code synthesis, and persistent long-term memory—automating complex multi-step workflows without drowning users in prompts.',
    metrics: ['Parallel Swarms', 'Persistent Memory', 'Deterministic Handoffs'],
  },
  {
    index: 1,
    code: '02 / LOCAL-FIRST KNOWLEDGE',
    title: 'Personal Context Engine',
    category: 'Local-First / Semantic Retrieval',
    year: '2026',
    summary:
      'An on-device personal context index that ingests documents, notes, and engineering logs into a fast hybrid vector store—keeping private knowledge completely local and instantly queryable.',
    metrics: ['Sub-50ms Retrieval', 'Zero Cloud Lock-In', 'Hybrid Embeddings'],
  },
  {
    index: 2,
    code: '03 / DATA INFRASTRUCTURE',
    title: 'Streamline Fabric',
    category: 'Distributed Systems / ETL',
    year: '2025',
    summary:
      'High-throughput data integration and transformation engine built for live operational pipelines, automatic schema evolution, and crisp visual lineage across heterogeneous data sources.',
    metrics: ['Real-Time Pipelines', 'Schema Observability', 'Edge Ready'],
  },
  {
    index: 3,
    code: '04 / INTERACTIVE GRAPHICS',
    title: 'Real-Time Spatial Web',
    category: 'WebGL / Procedural Graphics',
    year: '2025',
    summary:
      'A suite of browser-native 3D experiments and interactive showcases built directly in GLSL and Three.js—proving that zero-bloat procedural shaders can deliver cinema-grade visuals at 60 FPS.',
    metrics: ['Procedural GLSL', '60 FPS Locked', 'Zero External Textures'],
  },
];

// Free-flowing, unhurried autonomous rhythms (seconds)
const FORMATION_INTERVAL = 8.2;
const REALITY_HOLD = 11.5;
const BLUEPRINT_HOLD = 7.4;
const PULSE_INTERVAL = 6.8;

function boot() {
  const canvasHost = document.getElementById('webgl-canvas');
  if (!canvasHost) return;

  const scene = new AetherScene(canvasHost);
  const interaction = new InteractionEngine();

  // Free autonomous Aether state (no UI controls, no countdowns)
  let isBlueprint = false;
  let activeFormation = 0;
  let formationTimer = 0;
  let blueprintTimer = 0;
  let pulseTimer = 2.8;
  let shaderPhase = 0;
  let idlePointerTime = 2.0;
  let autoPointerBlend = 1.0;

  // Minimal DOM references
  const hudScrollFill = document.getElementById('scroll-progress-fill');
  const workCards = Array.from(document.querySelectorAll('.work-card'));
  const modal = document.getElementById('work-modal');
  const modalCode = document.getElementById('modal-code');
  const modalTitle = document.getElementById('modal-title');
  const modalMeta = document.getElementById('modal-meta');
  const modalSummary = document.getElementById('modal-summary');
  const modalMetrics = document.getElementById('modal-metrics');
  const modalClose = document.getElementById('modal-close');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 1800);
  }

  function openWorkModal(idx) {
    const item = WORKS[idx];
    if (!item || !modal) return;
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

  workCards.forEach((card) => {
    const idx = Number(card.dataset.work);
    card.addEventListener('click', () => openWorkModal(idx));
  });

  modalClose?.addEventListener('click', closeWorkModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeWorkModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeWorkModal();
  });

  // Copy email button
  const btnCopyEmail = document.getElementById('btn-copy-email');
  btnCopyEmail?.addEventListener('click', () => {
    const email = 'hello@jensenlunn.dev';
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
  interaction.bindMagnetic('.magnetic', { strength: 0.24, maxOffset: 12 });

  // Frame loop bridge — Pure, free-flowing autonomous Aether world
  interaction.onUpdate((state, dt) => {
    scene.setScrollProgress(state.scroll);

    if (hudScrollFill) {
      hudScrollFill.style.transform = `scaleX(${state.scroll.toFixed(4)})`;
    }

    // Seamless blend between live cursor and idle Lissajous orbital drift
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
