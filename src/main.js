import './styles/main.css';
import { AetherScene } from './scene/AetherScene.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { InteractionEngine } from './ui/InteractionEngine.js';

const WORKS = [
  { index: 0, code: '01 / NEURAL KNOT', title: 'Obsidian Resonance', category: 'WebGPU / Procedural Sculpture', year: '2026', summary: 'Real-time 24,000-particle toroidal field reacting to cursor proximity and volumetric light shafts inside a brutalist concrete atrium.', metrics: ['24K GPU Particles', '60 FPS Locked', 'Zero External Textures'] },
  { index: 1, code: '02 / HELIX TOWER', title: 'Chronicle Spire', category: 'Spatial Architecture / GLSL', year: '2026', summary: 'Double-helix architectural monolith transitioning seamlessly from CAD wireframe blueprints into physically lit obsidian surfaces.', metrics: ['Blueprint Sweep', '3/4 Cinematic Light', 'Instanced Colonnade'] },
  { index: 2, code: '03 / ORBITAL RING', title: 'Aether Satellites', category: 'Generative Optics / Audio', year: '2025', summary: 'Tilted planetary particle disk coupled with chromatic Fresnel dispersion and real-time Web Audio harmonic arpeggios.', metrics: ['Chromatic Fresnel', 'Web Audio Synth', 'Cursor Repulsion'] },
  { index: 3, code: '04 / WAVE TERRAIN', title: 'Liquid Horizon', category: 'Fluid Caustics / Interactive Lab', year: '2025', summary: 'Topographic wave field hovering over a mirror-black water floor with live concentric cursor ripples and dual-layer caustics.', metrics: ['6-Slot Ripple Buffer', 'Dual Caustics', 'Live Shader Sliders'] },
];

function boot() {
  const canvasHost = document.getElementById('webgl-canvas');
  if (!canvasHost) return;
  const scene = new AetherScene(canvasHost);
  const sound = new SoundEngine({ masterVolume: 0.22 });
  const interaction = new InteractionEngine();
  let isBlueprint = false, activeFormation = 0, toastTimer = null;

  const hudCoords = document.getElementById('hud-coords');
  const hudFps = document.getElementById('hud-fps');
  const hudScrollFill = document.getElementById('scroll-progress-fill');
  const btnBlueprint = document.getElementById('btn-blueprint');
  const btnAudio = document.getElementById('btn-audio');
  const btnPulse = document.getElementById('btn-pulse');
  const workCards = Array.from(document.querySelectorAll('.work-card'));
  const formationBtns = Array.from(document.querySelectorAll('.formation-btn'));
  const modal = document.getElementById('work-modal');
  const toastEl = document.getElementById('toast');

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2200);
  }
  function selectFormation(idx, playSound = true) {
    activeFormation = ((idx % 4) + 4) % 4;
    scene.setFormation(activeFormation); scene.triggerPulse();
    if (playSound) sound.playMorphChime(activeFormation);
    formationBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.formation) === activeFormation));
    workCards.forEach((c) => c.classList.toggle('active', Number(c.dataset.formation) === activeFormation));
  }
  function openWorkModal(idx) {
    const item = WORKS[idx]; if (!item || !modal) return;
    selectFormation(idx, true);
    document.getElementById('modal-code').textContent = item.code;
    document.getElementById('modal-title').textContent = item.title;
    document.getElementById('modal-meta').textContent = `${item.category} · ${item.year}`;
    document.getElementById('modal-summary').textContent = item.summary;
    document.getElementById('modal-metrics').innerHTML = item.metrics.map((m) => `<span>${m}</span>`).join('');
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false');
  }
  function closeWorkModal() { if (modal) { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); } }

  btnBlueprint?.addEventListener('click', () => {
    isBlueprint = !isBlueprint; scene.setBlueprintMode(isBlueprint); sound.playBlueprintToggle(isBlueprint);
    btnBlueprint.textContent = isBlueprint ? 'REALITY' : 'BLUEPRINT'; btnBlueprint.classList.toggle('active', isBlueprint);
    showToast(isBlueprint ? 'Architectural Blueprint Mode' : 'Obsidian Reality Mode');
  });
  btnAudio?.addEventListener('click', () => {
    const en = sound.toggle(); btnAudio.textContent = en ? 'SOUND ON' : 'SOUND OFF'; btnAudio.classList.toggle('active', en);
    if (en) { sound.playMorphChime(activeFormation); showToast('Procedural Web Audio Active'); } else showToast('Sound Muted');
  });
  btnPulse?.addEventListener('click', () => { scene.triggerPulse(); sound.playMorphChime(activeFormation); showToast('Radial Shockwave Triggered'); });
  formationBtns.forEach((b) => { b.addEventListener('mouseenter', () => sound.playTick()); b.addEventListener('click', () => selectFormation(Number(b.dataset.formation), true)); });
  workCards.forEach((c) => { const idx = Number(c.dataset.formation); c.addEventListener('mouseenter', () => { sound.playTick(); selectFormation(idx, false); }); c.addEventListener('click', () => openWorkModal(idx)); });
  document.getElementById('modal-close')?.addEventListener('click', closeWorkModal);
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeWorkModal(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeWorkModal(); if (e.key === 'b' || e.key === 'B') btnBlueprint?.click(); });
  document.getElementById('sl-turbulence')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); scene.setParams({ turbulence: v }); document.getElementById('val-turbulence').textContent = v.toFixed(2); });
  document.getElementById('sl-iridescence')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); scene.setParams({ iridescence: v }); document.getElementById('val-iridescence').textContent = v.toFixed(2); });
  document.getElementById('sl-ripple')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); scene.setParams({ rippleStrength: v }); document.getElementById('val-ripple').textContent = v.toFixed(2); });
  document.getElementById('btn-copy-email')?.addEventListener('click', () => {
    const email = 'hello@aether-monolith.dev';
    const done = () => { sound.playTick(); showToast(`Copied: ${email}`); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(email).then(done).catch(done); else done();
  });
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => { const el = document.getElementById(a.getAttribute('href').slice(1)); if (el) { e.preventDefault(); sound.playTick(); el.scrollIntoView({ behavior: 'smooth' }); } });
  });
  interaction.bindMagnetic('.magnetic', { strength: 0.28, maxOffset: 14 });
  let hudTick = 0;
  interaction.onUpdate((state, dt) => {
    scene.setScrollProgress(state.scroll); scene.setPointer(state.pointer.x, state.pointer.y); sound.setPointerVelocity(state.pointerVelocity);
    if (hudScrollFill) hudScrollFill.style.transform = `scaleX(${state.scroll.toFixed(4)})`;
    hudTick += dt;
    if (hudTick > 0.12) {
      hudTick = 0;
      if (hudCoords) hudCoords.textContent = `X ${state.pointer.x.toFixed(2)} · Y ${state.pointer.y.toFixed(2)}`;
      if (hudFps) hudFps.textContent = `${scene.getFps()} FPS`;
    }
  });
  window.addEventListener('resize', () => scene.resize());
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
