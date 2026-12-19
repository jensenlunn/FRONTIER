import * as THREE from 'three';

// ============================================================
// FRONTIER — 3D Volumetric Particle Engine (Three.js ^0.170.0)
// Drop-in replacement for src/scene/AetherScene.js
// 7 Autonomous Volumetric Formations | 186,000 + 60,000 Particles
// Exact FRONTIER 3-Color Luxury Optical Palette & 4-Stage Camera
// ============================================================

const WATER_Y = -5.8;
const RIPPLE_SLOTS = 6;
const PARTICLE_COUNT = 186000;
const REFLECTION_COUNT = 60000;
const NUM_FORMATIONS = 7;
const STAGE_FRAMES = 6;
const CHUNK_SIZE = PARTICLE_COUNT / STAGE_FRAMES; // 31,000 / frame
const MORPH_DURATION = 3.5;

const DNA_TILT = 0.36;
const RIPPLE_PITCH = 0.90;
const GALAXY_PITCH = 1.08;
const GALAXY_ROLL = -0.22;
const SING_PITCH = 0.28;
const SING_ROLL = -0.16;

const DENSITY_ATTENS = [0.78, 0.84, 0.82, 0.72, 0.76, 0.66, 0.62];

// ============================================================
// 1. DETERMINISTIC VOLUMETRIC FORMATION GENERATORS
// ============================================================

function createRNG(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(6.283185307179586 * u2);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function rotX(x, y, z, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x, y * c - z * s, y * s + z * c];
}

function rotZ(x, y, z, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c, z];
}

// ---- Formation 0: Monumental Volumetric DNA Double Helix ----
function sampleDNAHelix(rng, out) {
  const pick = rng();
  const cx = 0.0;
  const cy = 1.65;
  const cz = -0.4;
  const radius = 3.75;
  const halfLen = 14.2;
  const turns = 1.95;
  const numRungs = 20;
  const rTubeCore = 0.40;
  const rTubeOuter = 0.68;
  const rRung = 0.22;
  const rNuc = 0.50;
  const kHelix = (turns * Math.PI) / halfLen;
  const rk = radius * kHelix;
  const invTL = 1.0 / Math.hypot(1.0, rk);
  const TWO_PI = Math.PI * 2.0;

  let lx = 0;
  let ly = 0;
  let lz = 0;
  let tier = 0;
  let role = 0.0;
  let accent = 0.5;
  let phase = 0.5;
  let wavePhase = 0.5;

  if (pick < 0.60) {
    const isCore = pick < 0.46;
    const strand = rng() < 0.5 ? 0 : 1;
    const u = rng() * 2.0 - 1.0;
    const s = u * halfLen;
    const theta = u * turns * Math.PI + (strand === 0 ? 0.0 : Math.PI);
    const cTh = Math.cos(theta);
    const sTh = Math.sin(theta);

    const phi = rng() * TWO_PI;
    const cPh = Math.cos(phi);
    const sPh = Math.sin(phi);
    let rLocal;
    if (isCore) {
      rLocal = rTubeCore * Math.pow(rng(), 0.58);
      tier = rng() < 0.90 ? 0 : 1;
      role = 0.0;
      accent = strand === 0 ? 0.18 + 0.22 * rng() : 0.62 + 0.22 * rng();
      wavePhase = 0.68;
    } else {
      const tShell = rng();
      const rMin = rTubeCore * 0.86;
      rLocal = rMin + (rTubeOuter - rMin) * Math.pow(tShell, 0.78);
      tier = rng() < 0.35 ? 0 : 1;
      role = 0.45;
      accent = strand === 0 ? 0.24 + 0.20 * rng() : 0.68 + 0.20 * rng();
      wavePhase = 0.36;
    }
    const rn = rLocal * cPh;
    const rb = rLocal * sPh;
    lx = s + rb * (-rk * invTL);
    ly = radius * cTh + rn * cTh + rb * (-sTh * invTL);
    lz = radius * sTh + rn * sTh + rb * (cTh * invTL);
    phase = u * 0.5 + 0.5;
  } else if (pick < 0.78) {
    const rungIdx = Math.floor(rng() * numRungs);
    const u = ((rungIdx + 0.5) / numRungs) * 2.0 - 1.0;
    const s = u * (halfLen * 0.96);
    const theta = u * turns * Math.PI;
    const cTh = Math.cos(theta);
    const sTh = Math.sin(theta);

    const t = rng() * 2.0 - 1.0;
    const rScale = 0.92 + 0.16 * t * t;
    const rLocal = rRung * rScale * Math.pow(rng(), 0.72);
    const phi = rng() * TWO_PI;
    const cPh = Math.cos(phi);
    const sPh = Math.sin(phi);
    const rAxial = t * (radius - rNuc * 0.28);

    lx = s + rLocal * cPh;
    ly = rAxial * cTh + rLocal * sPh * -sTh;
    lz = rAxial * sTh + rLocal * sPh * cTh;
    tier = rng() < 0.82 ? 0 : 1;
    role = 0.0;
    accent = 0.42 + 0.16 * (1.0 - Math.abs(t));
    phase = u * 0.5 + 0.5;
    wavePhase = 0.56;
  } else if (pick < 0.94) {
    const rungIdx = Math.floor(rng() * numRungs);
    const strand = rng() < 0.5 ? 0 : 1;
    const u = ((rungIdx + 0.5) / numRungs) * 2.0 - 1.0;
    const s = u * (halfLen * 0.96);
    const theta = u * turns * Math.PI + (strand === 0 ? 0.0 : Math.PI);

    const cosPhi = rng() * 2.0 - 1.0;
    const sinPhi = Math.sqrt(Math.max(0.0, 1.0 - cosPhi * cosPhi));
    const az = rng() * TWO_PI;
    const rLocal = rNuc * Math.pow(rng(), 0.44);

    lx = s + rLocal * sinPhi * Math.cos(az);
    ly = radius * Math.cos(theta) + rLocal * sinPhi * Math.sin(az);
    lz = radius * Math.sin(theta) + rLocal * cosPhi;
    tier = rng() < 0.88 ? 0 : 1;
    role = 0.0;
    accent = 0.78 + 0.22 * rng();
    phase = u * 0.5 + 0.5;
    wavePhase = 0.78;
  } else {
    const u = rng() * 2.0 - 1.0;
    const s = u * halfLen;
    const strand = rng() < 0.5 ? 0 : 1;
    const theta = u * turns * Math.PI + (strand === 0 ? 0.0 : Math.PI);
    const cosPhi = rng() * 2.0 - 1.0;
    const sinPhi = Math.sqrt(Math.max(0.0, 1.0 - cosPhi * cosPhi));
    const az = rng() * TWO_PI;
    const rLocal = rTubeOuter + rng() * 1.15;

    lx = s + rLocal * sinPhi * Math.cos(az);
    ly = radius * Math.cos(theta) + rLocal * sinPhi * Math.sin(az);
    lz = radius * Math.sin(theta) + rLocal * cosPhi;
    tier = rng() < 0.35 ? 1 : 2;
    role = 0.92;
    accent = rng();
    phase = u * 0.5 + 0.5;
    wavePhase = 0.12;
  }

  const r = rotZ(lx, ly, lz, DNA_TILT);
  out.x = cx + r[0];
  out.y = cy + r[1];
  out.z = cz + r[2];
  out.tier = tier;
  out.role = role;
  out.phase = clamp(phase, 0, 1);
  out.accent = accent;
  out.wavePhase = wavePhase;
}

// ---- Formation 1: Silicon-Based Crystalline Intelligence ----
const PHI_G = (1 + Math.sqrt(5)) / 2;
const ICO_VERTS = [
  [-1, PHI_G, 0], [1, PHI_G, 0], [-1, -PHI_G, 0], [1, -PHI_G, 0],
  [0, -1, PHI_G], [0, 1, PHI_G], [0, -1, -PHI_G], [0, 1, -PHI_G],
  [PHI_G, 0, -1], [PHI_G, 0, 1], [-PHI_G, 0, -1], [-PHI_G, 0, 1],
].map((v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
});

const ICO_EDGES = (() => {
  const edges = [];
  for (let a = 0; a < ICO_VERTS.length; a++) {
    for (let b = a + 1; b < ICO_VERTS.length; b++) {
      const d = Math.hypot(
        ICO_VERTS[a][0] - ICO_VERTS[b][0],
        ICO_VERTS[a][1] - ICO_VERTS[b][1],
        ICO_VERTS[a][2] - ICO_VERTS[b][2]
      );
      if (d < 1.15) edges.push([a, b]);
    }
  }
  return edges;
})();

function sampleSiliconLifeform(rng, out) {
  const u = rng();
  const cx = 0;
  const cy = 2.0;
  const cz = -0.6;
  let x;
  let y;
  let z;
  let tier;
  let role;
  let accent;
  let wavePhase;

  if (u < 0.24) {
    if (rng() < 0.55) {
      const r = Math.pow(rng(), 1.8) * 1.45;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      x = r * Math.sin(ph) * Math.cos(th);
      y = r * Math.cos(ph);
      z = r * Math.sin(ph) * Math.sin(th);
      tier = rng() < 0.65 ? 0 : 1;
      role = 0.0;
      accent = 0.88 + rng() * 0.12;
      wavePhase = 0.72;
    } else {
      const v = ICO_VERTS[Math.floor(rng() * ICO_VERTS.length)];
      const s = 1.4 + rng() * 3.1;
      const isCore = rng() < 0.62;
      tier = isCore ? 0 : 1;
      role = isCore ? 0.0 : 0.45;
      const sig = isCore ? 0.08 : 0.24;
      x = v[0] * s + gauss(rng) * sig;
      y = v[1] * s + gauss(rng) * sig;
      z = v[2] * s + gauss(rng) * sig;
      accent = 0.65 + (s / 4.5) * 0.32;
      wavePhase = 0.48;
    }
  } else if (u < 0.58) {
    const edge = ICO_EDGES[Math.floor(rng() * ICO_EDGES.length)];
    const va = ICO_VERTS[edge[0]];
    const vb = ICO_VERTS[edge[1]];
    const t = rng();
    const rad = rng() < 0.45 ? 3.15 : 4.85;
    const isCore = rng() < 0.58;
    tier = isCore ? 0 : 1;
    role = isCore ? 0.0 : 0.45;
    const sig = isCore ? 0.095 : 0.28;
    x = (va[0] + (vb[0] - va[0]) * t) * rad + gauss(rng) * sig;
    y = (va[1] + (vb[1] - va[1]) * t) * rad + gauss(rng) * sig;
    z = (va[2] + (vb[2] - va[2]) * t) * rad + gauss(rng) * sig;
    accent = rad < 4.0 ? 0.72 + rng() * 0.25 : 0.34 + rng() * 0.36;
    wavePhase = isCore ? 0.50 : 0.24;
  } else if (u < 0.84) {
    const ringIdx = Math.floor(rng() * 3);
    const R = [6.4, 8.4, 10.6][ringIdx];
    const tiltX = [0.42, -0.58, 0.22][ringIdx];
    const tiltZ = [0.24, -0.30, -0.18][ringIdx];
    const ang = rng() * Math.PI * 2;
    const isCore = rng() < 0.56;
    tier = isCore ? 0 : 1;
    role = isCore ? 0.0 : 0.45;
    const sigR = isCore ? 0.14 : 0.42;
    const sigY = isCore ? 0.08 : 0.22;
    const rx = Math.cos(ang) * (R + gauss(rng) * sigR);
    const ry = gauss(rng) * sigY;
    const rz = Math.sin(ang) * (R + gauss(rng) * sigR);
    let p = rotX(rx, ry, rz, tiltX);
    p = rotZ(p[0], p[1], p[2], tiltZ);
    x = p[0];
    y = p[1];
    z = p[2];
    accent = 0.28 + ringIdx * 0.24 + rng() * 0.22;
    wavePhase = isCore ? 0.40 : 0.20;
  } else {
    const r = 4.5 + Math.pow(rng(), 0.75) * 8.2;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    x = r * Math.sin(ph) * Math.cos(th) * 1.15;
    y = r * Math.cos(ph) * 0.55;
    z = r * Math.sin(ph) * Math.sin(th) * 0.85;
    tier = 2;
    role = 0.92;
    accent = rng() * 0.85;
    wavePhase = 0.08;
  }

  out.x = cx + x;
  out.y = Math.max(WATER_Y + 0.45, cy + y);
  out.z = cz + z;
  out.tier = tier;
  out.role = role;
  out.phase = clamp((out.x + 12.5) / 25.0, 0, 1);
  out.accent = accent;
  out.wavePhase = wavePhase;
}

// ---- Formation 2: Serene 3D Dark-Mirror Lake Concentric Ripples ----
function sampleStoneRipple(rng, out) {
  const tRoll = rng();
  const cx = 0;
  const cy = 1.85;
  const cz = -0.8;
  const maxR = 16.5;

  const r = maxR * Math.sqrt(Math.min(0.999999, rng()));
  const theta = rng() * Math.PI * 2.0;

  let tier;
  let yRest;
  let role;
  let accent;
  if (tRoll < 0.16) {
    tier = 0;
    yRest = (rng() - 0.35) * 0.05;
    role = 0.85;
    accent = 0.65 + rng() * 0.35;
  } else if (tRoll < 0.66) {
    tier = 0;
    yRest = (rng() - 0.50) * 0.08;
    role = 0.45;
    accent = 0.25 + rng() * 0.35;
  } else {
    tier = 1;
    yRest = -0.06 - rng() * 0.12;
    role = 0.05;
    accent = rng() * 0.22;
  }

  const lx = r * Math.cos(theta);
  const ly = yRest;
  const lz = r * Math.sin(theta);

  const p = rotX(lx, ly, lz, RIPPLE_PITCH);
  out.x = cx + p[0];
  out.y = Math.max(WATER_Y + 0.55, cy + p[1]);
  out.z = cz + p[2];
  out.tier = tier;
  out.role = role;
  out.phase = clamp(r / maxR, 0, 1);
  out.accent = accent;
  out.wavePhase = clamp(r / maxR, 0, 1);
}

// ---- Formation 3: Monumental 3D Cosmic Magnetic Dipole ----
const DIPOLE_L_SHELLS = [4.6, 6.8, 9.2, 11.8, 14.4];
const DIPOLE_R_CORE = 1.15;
const DIPOLE_CENTER_Y = 2.05;
const DIP_CZ = Math.cos(0.14);
const DIP_SZ = Math.sin(0.14);
const DIP_CX = Math.cos(0.16);
const DIP_SX = Math.sin(0.16);

function rotateDipoleLocal(x, y, z, out) {
  const y1 = y * DIP_CX - z * DIP_SX;
  const z1 = y * DIP_SX + z * DIP_CX;
  out.x = x * DIP_CZ - y1 * DIP_SZ;
  out.y = Math.max(WATER_Y + 0.45, x * DIP_SZ + y1 * DIP_CZ + DIPOLE_CENTER_Y);
  out.z = z1 - 0.8;
}

function sampleMagneticField(rng, out) {
  const u = rng();
  if (u < 0.74) {
    const shellIdx = Math.floor(rng() * DIPOLE_L_SHELLS.length);
    const shellNorm = shellIdx / (DIPOLE_L_SHELLS.length - 1);
    const L = Math.max(2.6, DIPOLE_L_SHELLS[shellIdx] + gauss(rng) * 0.18);
    const ratio = clamp(DIPOLE_R_CORE / L, 0.01, 0.95);
    const thetaMin = Math.asin(Math.sqrt(ratio));

    const t = rng();
    const theta = thetaMin + t * (Math.PI - 2.0 * thetaMin);
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const r = L * sinT * sinT;

    const nBundles = 14 + shellIdx * 2;
    const bundleIdx = Math.floor(rng() * nBundles);
    const bundlePhi = (bundleIdx / nBundles) * Math.PI * 2;
    const phi = bundlePhi + gauss(rng) * (0.075 + 0.016 * (1.0 - shellNorm));
    const rVol = Math.max(0.3, r + gauss(rng) * (0.09 + 0.04 * shellIdx));

    rotateDipoleLocal(
      rVol * sinT * Math.cos(phi),
      rVol * cosT * 1.02,
      rVol * sinT * Math.sin(phi) * 0.72,
      out
    );
    out.tier = rng() < 0.58 ? 0 : 1;
    out.role = 0.0;
    out.phase = t;
    out.accent = 0.20 + 0.50 * shellNorm;
    out.wavePhase = (bundleIdx / nBundles + 0.19 * shellIdx) % 1.0;
  } else if (u < 0.90) {
    const pole = rng() < 0.5 ? 1.0 : -1.0;
    const s = Math.pow(rng(), 0.72);
    const radius = Math.max(0.10, 0.30 + 1.65 * Math.pow(s, 1.5) + gauss(rng) * 0.10);
    const nCurtains = 12;
    const cIdx = Math.floor(rng() * nCurtains);
    const phi = (cIdx / nCurtains) * Math.PI * 2 + s * 1.1 * pole + gauss(rng) * 0.16;

    rotateDipoleLocal(
      radius * Math.cos(phi),
      pole * (DIPOLE_R_CORE * 0.90 + s * 3.15 + gauss(rng) * 0.08),
      radius * Math.sin(phi) * 0.78,
      out
    );
    out.tier = rng() < 0.64 ? 0 : 1;
    out.role = 0.60;
    out.phase = pole > 0 ? s : 1.0 - s;
    out.accent = 0.74 + 0.26 * (1.0 - s);
    out.wavePhase = (phi / (Math.PI * 2) + 10.0) % 1.0;
  } else {
    const cosT = clamp(2.0 * rng() - 1.0, -1, 1);
    const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
    const phi = rng() * Math.PI * 2;
    const rad = 5.0 + rng() * 8.5;

    rotateDipoleLocal(
      rad * sinT * Math.cos(phi),
      rad * cosT * 0.42,
      rad * sinT * Math.sin(phi) * 0.55,
      out
    );
    out.tier = 2;
    out.role = 0.92;
    out.phase = 0.5 + 0.5 * cosT;
    out.accent = rng() * 0.85;
    out.wavePhase = rng();
  }
}

// ---- Formation 4: Organic Irregular 3D Neural Web ----
let _cachedNeuralWeb = null;
function getNeuralWeb() {
  if (_cachedNeuralWeb) return _cachedNeuralWeb;
  const nrng = createRNG(0x4204299);
  const bounds = { x: 17.8, y: 8.6, z: 7.0 };
  const targetNodes = 138;
  const clusters = [
    { x: -13.5, y: 3.8, z: 0.8, r: 4.5 },
    { x: -7.6, y: -2.2, z: 2.2, r: 4.2 },
    { x: -2.4, y: 4.2, z: -2.0, r: 4.4 },
    { x: 1.2, y: -1.8, z: 1.5, r: 4.0 },
    { x: 7.8, y: 3.2, z: 1.8, r: 4.5 },
    { x: 13.8, y: -2.0, z: -1.4, r: 4.6 },
    { x: -11.2, y: -3.6, z: -2.6, r: 4.0 },
    { x: 10.8, y: 4.8, z: -2.2, r: 4.2 },
  ];

  const nodes = [];
  let minDist = 2.15;
  let attempts = 0;
  while (nodes.length < targetNodes && attempts < 28000) {
    attempts++;
    let x;
    let y;
    let z;
    if (nrng() < 0.64) {
      const c = clusters[Math.floor(nrng() * clusters.length)];
      const u = nrng();
      const v = nrng();
      const w = Math.cbrt(nrng());
      const th = 2.0 * Math.PI * u;
      const ph = Math.acos(2.0 * v - 1.0);
      x = c.x + c.r * w * Math.sin(ph) * Math.cos(th) * 1.25;
      y = c.y + c.r * w * Math.sin(ph) * Math.sin(th) * 0.90;
      z = c.z + c.r * w * Math.cos(ph) * 0.95;
    } else {
      x = (nrng() * 2.0 - 1.0) * bounds.x * 0.98;
      y = (nrng() * 2.0 - 1.0) * bounds.y * 0.94;
      z = (nrng() * 2.0 - 1.0) * bounds.z * 0.92;
    }
    if (Math.abs(x) > bounds.x || y < -5.1 || y > bounds.y || Math.abs(z) > bounds.z) continue;

    let ok = true;
    const minSq = minDist * minDist;
    for (let i = 0; i < nodes.length; i++) {
      const dx = x - nodes[i].x;
      const dy = y - nodes[i].y;
      const dz = z - nodes[i].z;
      if (dx * dx + dy * dy + dz * dz < minSq) {
        ok = false;
        break;
      }
    }
    if (ok) {
      nodes.push({
        x,
        y,
        z,
        scale: 0.75 + nrng() * 0.62,
        inPhase: nrng(),
        hasIncoming: false,
      });
    }
    if (attempts % 1500 === 0 && nodes.length < targetNodes) minDist *= 0.93;
  }

  const edgeSet = Object.create(null);
  const edges = [];
  function addEdge(aIdx, bIdx, isBridge) {
    if (aIdx === bIdx) return false;
    const lo = aIdx < bIdx ? aIdx : bIdx;
    const hi = aIdx < bIdx ? bIdx : aIdx;
    const key = `${lo}_${hi}`;
    if (edgeSet[key]) return false;
    edgeSet[key] = true;

    const from = nrng() < 0.5 ? aIdx : bIdx;
    const to = from === aIdx ? bIdx : aIdx;
    const A = nodes[from];
    const B = nodes[to];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const dz = B.z - A.z;
    const len = Math.max(Math.sqrt(dx * dx + dy * dy + dz * dz), 0.001);
    const tx = dx / len;
    const ty = dy / len;
    const tz = dz / len;
    let rx = 0;
    let ry = 1;
    const rz = 0;
    if (Math.abs(ty) > 0.9) {
      rx = 1;
      ry = 0;
    }
    let ux = ty * rz - tz * ry;
    let uy = tz * rx - tx * rz;
    let uz = tx * ry - ty * rx;
    const uLen = Math.max(Math.sqrt(ux * ux + uy * uy + uz * uz), 0.001);
    ux /= uLen;
    uy /= uLen;
    uz /= uLen;
    const vx = ty * uz - tz * uy;
    const vy = tz * ux - tx * uz;
    const vz = tx * uy - ty * ux;

    const bowAng = nrng() * Math.PI * 2.0;
    const bowMag = len * (isBridge ? 0.18 + nrng() * 0.22 : 0.13 + nrng() * 0.21);
    const bx = Math.cos(bowAng) * ux + Math.sin(bowAng) * vx;
    const by = Math.cos(bowAng) * uy + Math.sin(bowAng) * vy;
    const bz = Math.cos(bowAng) * uz + Math.sin(bowAng) * vz;

    const phase = nrng();
    const rev = nrng() < 0.5;
    if (!nodes[to].hasIncoming || isBridge) {
      nodes[to].inPhase = phase;
      nodes[to].hasIncoming = true;
    }

    edges.push({
      ax: A.x,
      ay: A.y,
      az: A.z,
      cx: (A.x + B.x) * 0.5 + bx * bowMag,
      cy: (A.y + B.y) * 0.5 + by * bowMag,
      cz: (A.z + B.z) * 0.5 + bz * bowMag,
      bx: B.x,
      by: B.y,
      bz: B.z,
      ux,
      uy,
      uz,
      vx,
      vy,
      vz,
      packed: phase * 0.48 + (rev ? 0.5 : 0.0),
      isBridge,
      thickness: isBridge ? 0.048 + nrng() * 0.024 : 0.036 + nrng() * 0.026,
    });
    return true;
  }

  for (let i = 0; i < nodes.length; i++) {
    const dists = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dz = nodes[i].z - nodes[j].z;
      dists.push({ j, d: Math.sqrt(dx * dx + dy * dy + dz * dz) });
    }
    dists.sort((p, q) => p.d - q.d);
    const k = 4 + (nrng() < 0.35 ? 1 : 0);
    for (let m = 0; m < k && m < dists.length; m++) {
      if (dists[m].d <= 8.6) addEdge(i, dists[m].j, false);
    }
  }

  let bridges = 0;
  let tries = 0;
  while (bridges < 42 && tries < 3200) {
    tries++;
    const a = Math.floor(nrng() * nodes.length);
    const b = Math.floor(nrng() * nodes.length);
    const dx = nodes[a].x - nodes[b].x;
    const dy = nodes[a].y - nodes[b].y;
    const dz = nodes[a].z - nodes[b].z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= 6.5 && d <= 16.5 && addEdge(a, b, true)) bridges++;
  }

  _cachedNeuralWeb = { nodes, edges };
  return _cachedNeuralWeb;
}

function sampleNeuralNetwork(rng, out) {
  const web = getNeuralWeb();
  const u = rng();
  const cx = 0;
  const cy = 2.05;
  const cz = -0.7;
  let lx;
  let ly;
  let lz;
  let tier;
  let role;
  let accent;
  let phase;
  let wavePhase;

  if (u < 0.22) {
    const n = web.nodes[Math.floor(rng() * web.nodes.length)];
    const isCore = rng() < 0.58;
    const sig = (isCore ? 0.09 : 0.25) * n.scale;
    lx = n.x + gauss(rng) * sig;
    ly = n.y + gauss(rng) * sig;
    lz = n.z + gauss(rng) * sig;
    tier = isCore ? 0 : 1;
    role = 0.10;
    accent = isCore ? 0.72 + rng() * 0.26 : 0.38 + rng() * 0.26;
    phase = 0.0;
    wavePhase = n.inPhase;
  } else if (u < 0.92) {
    const e = web.edges[Math.floor(rng() * web.edges.length)];
    const isImpulseCarrier = u >= 0.78;
    const s = rng();
    const invS = 1.0 - s;
    const w0 = invS * invS;
    const w1 = 2.0 * invS * s;
    const w2 = s * s;
    const px = w0 * e.ax + w1 * e.cx + w2 * e.bx;
    const py = w0 * e.ay + w1 * e.cy + w2 * e.by;
    const pz = w0 * e.az + w1 * e.cz + w2 * e.bz;
    const flare = 1.0 + 1.25 * (Math.pow(invS, 4) + Math.pow(s, 4));
    const radScale = (isImpulseCarrier ? 0.55 : 1.0) * e.thickness * flare;
    const gu = gauss(rng) * radScale;
    const gv = gauss(rng) * radScale;

    lx = px + e.ux * gu + e.vx * gv;
    ly = py + e.uy * gu + e.vy * gv;
    lz = pz + e.uz * gu + e.vz * gv;
    tier = isImpulseCarrier ? 0 : rng() < 0.56 ? 0 : 1;
    role = isImpulseCarrier ? 0.55 : 0.35;
    accent = isImpulseCarrier
      ? 0.80 + rng() * 0.20
      : (e.isBridge ? 0.48 : 0.32) + rng() * 0.16;
    phase = s;
    wavePhase = e.packed;
  } else {
    lx = (rng() * 2.0 - 1.0) * 18.2;
    ly = -4.8 + rng() * 13.6;
    lz = (rng() * 2.0 - 1.0) * 7.2;
    tier = 2;
    role = 0.92;
    accent = rng() * 0.75;
    phase = 0.5;
    wavePhase = rng();
  }

  out.x = cx + lx;
  out.y = Math.max(WATER_Y + 0.45, cy + ly);
  out.z = cz + lz;
  out.tier = tier;
  out.role = role;
  out.phase = clamp(phase, 0, 1);
  out.accent = accent;
  out.wavePhase = wavePhase;
}

// ---- Formation 5: Milky Way Spiral Galaxy ----
function sampleSpiralGalaxy(rng, out) {
  const u = rng();
  const cx = 0;
  const cy = 2.0;
  const cz = -1.2;
  const kSpiral = 2.55;
  const r0 = 1.25;
  const maxR = 11.4;
  let lx;
  let ly;
  let lz;
  let tier;
  let role;
  let accent;
  let wavePhase;

  if (u < 0.18) {
    const r = Math.pow(rng(), 1.85) * 2.45;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    lx = r * Math.sin(ph) * Math.cos(th) * 1.25;
    ly = r * Math.cos(ph) * 0.55;
    lz = r * Math.sin(ph) * Math.sin(th) * 1.0;
    tier = rng() < 0.70 ? 0 : 1;
    role = 0.0;
    accent = 0.86 + rng() * 0.14;
    wavePhase = 0.80 * Math.exp(-r * 0.45);
  } else if (u < 0.66) {
    const ap = rng();
    const arm = ap < 0.31 ? 0 : ap < 0.62 ? 2 : ap < 0.81 ? 1 : 3;
    const r = 1.1 + Math.pow(rng(), 0.78) * (maxR - 1.1);
    const swirl = kSpiral * Math.log(1 + r / r0);
    const isCore = rng() < 0.56;
    tier = isCore ? 0 : 1;
    role = isCore ? 0.0 : 0.45;
    const theta =
      arm * (Math.PI * 0.5) +
      swirl +
      gauss(rng) * (isCore ? 0.13 + 0.014 * r : 0.34 + 0.028 * r);
    const diskH = 0.18 + 0.48 * (1 - Math.exp(-r / 4.2));
    lx = Math.cos(theta) * r;
    lz = Math.sin(theta) * r;
    ly = gauss(rng) * diskH * (isCore ? 0.55 : 1.25);
    accent = clamp(0.20 + (1 - r / maxR) * 0.72 + (arm % 2 === 0 ? 0.06 : -0.04), 0, 1);
    wavePhase = (isCore ? 0.50 : 0.24) * (1.0 - r / (maxR * 1.35));
  } else if (u < 0.82) {
    const k = Math.floor(rng() * 24);
    const rk = 2.1 + ((k * 0.6180339887) % 1) * 7.8;
    const thk = (k % 4) * (Math.PI * 0.5) + kSpiral * Math.log(1 + rk / r0);
    const knotR = Math.pow(rng(), 1.35) * (0.34 + rk * 0.048);
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    lx = Math.cos(thk) * rk + knotR * Math.sin(ph) * Math.cos(th);
    lz = Math.sin(thk) * rk + knotR * Math.sin(ph) * Math.sin(th);
    ly = knotR * Math.cos(ph) * 0.5;
    tier = rng() < 0.66 ? 0 : 1;
    role = 0.0;
    accent = 0.90 + rng() * 0.10;
    wavePhase = 0.58;
  } else {
    const r = 1.6 + Math.pow(rng(), 0.65) * 10.8;
    const th = rng() * Math.PI * 2;
    lx = Math.cos(th) * r;
    lz = Math.sin(th) * r;
    ly = gauss(rng) * (0.65 + 0.10 * r);
    tier = 2;
    role = 0.92;
    accent = rng() * 0.85;
    wavePhase = 0.08;
  }

  let p = rotX(lx, ly, lz, GALAXY_PITCH);
  p = rotZ(p[0], p[1], p[2], GALAXY_ROLL);
  out.x = cx + p[0];
  out.y = Math.max(WATER_Y + 0.45, cy + p[1]);
  out.z = cz + p[2];
  out.tier = tier;
  out.role = role;
  out.phase = clamp((out.x + 12.0) / 24.0, 0, 1);
  out.accent = accent;
  out.wavePhase = wavePhase;
}

// ---- Formation 6: Spacetime Singularity (Accretion Disk, Zero Solid Core) ----
function sampleSpacetimeWormhole(rng, out) {
  const u = rng();
  const cx = 0;
  const cy = 2.0;
  const cz = -1.0;
  const rShadow = 2.15;
  let lx;
  let ly;
  let lz;
  let tier;
  let role;
  let accent;
  let wavePhase;

  if (u < 0.24) {
    if (rng() < 0.46) {
      const ang = rng() * Math.PI * 2;
      const r = rShadow + Math.pow(rng(), 2.1) * 0.48;
      const isCore = rng() < 0.78;
      tier = isCore ? 0 : 1;
      role = 0.0;
      const sig = isCore ? 0.045 : 0.14;
      lx = Math.cos(ang) * r + gauss(rng) * sig;
      ly = Math.sin(ang) * r + gauss(rng) * sig;
      lz = gauss(rng) * 0.18;
      accent = 0.94 + rng() * 0.06;
      wavePhase = 0.78;
    } else {
      const topOrBot = rng() < 0.5 ? 1 : -1;
      const ang = rng() * Math.PI;
      const r = rShadow + 0.12 + Math.pow(rng(), 1.35) * 2.05;
      tier = rng() < 0.56 ? 0 : 1;
      role = 0.0;
      lx = Math.cos(ang) * r;
      ly = topOrBot * Math.sin(ang) * r * (0.98 + 0.06 * Math.sin(ang));
      lz = -0.35 - (r - rShadow) * 0.28 + gauss(rng) * (0.12 + (r - rShadow) * 0.14);
      accent = clamp(0.95 - (r - rShadow) * 0.25, 0.38, 1.0);
      wavePhase = 0.52;
    }
  } else if (u < 0.72) {
    const r = 2.38 + Math.pow(rng(), 0.76) * 9.6;
    const shear = 3.2 * Math.log(r / 2.0);
    const armMod = (Math.floor(rng() * 3) * (Math.PI * 2)) / 3;
    const theta =
      rng() < 0.58 ? armMod + shear + gauss(rng) * (0.36 + r * 0.028) : rng() * Math.PI * 2;
    const isCore = rng() < 0.56;
    tier = isCore ? 0 : 1;
    role = isCore ? 0.0 : 0.45;
    const diskH = 0.11 + Math.pow((r - 2.3) / 9.8, 1.2) * 0.72;
    lx = Math.cos(theta) * r;
    lz = Math.sin(theta) * r;
    ly = gauss(rng) * diskH * (isCore ? 0.55 : 1.25);
    accent = clamp(1.0 - Math.pow((r - 2.38) / 9.8, 0.75) + (rng() - 0.5) * 0.08, 0, 1);
    wavePhase = (isCore ? 0.52 : 0.25) * (1.0 - (r - 2.3) / 13.5);
  } else if (u < 0.86) {
    const pole = rng() < 0.5 ? 1 : -1;
    const s = rng();
    const funnelR = 0.30 + Math.pow(s, 1.35) * 1.95;
    const ang = rng() * Math.PI * 2 + s * 4.5;
    tier = rng() < 0.45 ? 1 : 2;
    role = 0.60;
    lx = Math.cos(ang) * funnelR + gauss(rng) * 0.16;
    ly = pole * (rShadow * 0.96 + s * 2.95) + gauss(rng) * 0.12;
    lz = Math.sin(ang) * funnelR + gauss(rng) * 0.16;
    accent = 0.28 + (1 - s) * 0.55;
    wavePhase = 0.28;
  } else {
    const r = rShadow + 1.6 + Math.pow(rng(), 0.72) * 9.2;
    const ang = rng() * Math.PI * 2;
    lx = Math.cos(ang) * r * 1.1;
    ly = Math.sin(ang) * r * 0.48 + gauss(rng) * 0.55;
    lz = gauss(rng) * 2.2 - 0.5;
    tier = 2;
    role = 0.92;
    accent = rng() * 0.8;
    wavePhase = 0.08;
  }

  let p = rotX(lx, ly, lz, SING_PITCH);
  p = rotZ(p[0], p[1], p[2], SING_ROLL);
  let rx = p[0];
  let ry = p[1];
  const rz = p[2];
  const dCore = Math.hypot(rx, ry);
  if (tier < 2 && dCore < rShadow * 0.94 && cz + rz > -1.55) {
    const push = (rShadow * 0.99) / (dCore || 0.001);
    rx *= push;
    ry *= push;
  }

  out.x = cx + rx;
  out.y = Math.max(WATER_Y + 0.45, cy + ry);
  out.z = cz + rz;
  out.tier = tier;
  out.role = role;
  out.phase = clamp((out.x + 12.0) / 24.0, 0, 1);
  out.accent = accent;
  out.wavePhase = wavePhase;
}

const SAMPLERS = [
  sampleDNAHelix,
  sampleSiliconLifeform,
  sampleStoneRipple,
  sampleMagneticField,
  sampleNeuralNetwork,
  sampleSpiralGalaxy,
  sampleSpacetimeWormhole,
];

function buildFormationBanks() {
  const bankPos = [];
  const bankMeta = [];
  const BINS = 256;
  const tmpPos = new Float32Array(PARTICLE_COUNT * 3);
  const tmpMeta = new Float32Array(PARTICLE_COUNT * 4);
  const binOf = new Uint8Array(PARTICLE_COUNT);
  const counts = new Uint32Array(BINS);
  const offsets = new Uint32Array(BINS);
  const out = { x: 0, y: 0, z: 0, tier: 0, role: 0, phase: 0, accent: 0, wavePhase: 0 };

  for (let f = 0; f < NUM_FORMATIONS; f++) {
    const rng = createRNG(133742 + f * 9973);
    const sampler = SAMPLERS[f];
    counts.fill(0);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      sampler(rng, out);
      const i3 = i * 3;
      const i4 = i * 4;
      tmpPos[i3] = out.x;
      tmpPos[i3 + 1] = out.y;
      tmpPos[i3 + 2] = out.z;
      tmpMeta[i4] = out.role;
      tmpMeta[i4 + 1] = out.phase;
      tmpMeta[i4 + 2] = out.accent;
      tmpMeta[i4 + 3] = out.wavePhase;

      const bin = Math.min(255, out.tier * 85 + Math.floor(out.phase * 84));
      binOf[i] = bin;
      counts[bin]++;
    }

    let acc = 0;
    for (let b = 0; b < BINS; b++) {
      offsets[b] = acc;
      acc += counts[b];
    }

    const sortedPos = new Float32Array(PARTICLE_COUNT * 3);
    const sortedMeta = new Float32Array(PARTICLE_COUNT * 4);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const dst = offsets[binOf[i]]++;
      const s3 = i * 3;
      const d3 = dst * 3;
      const s4 = i * 4;
      const d4 = dst * 4;
      sortedPos[d3] = tmpPos[s3];
      sortedPos[d3 + 1] = tmpPos[s3 + 1];
      sortedPos[d3 + 2] = tmpPos[s3 + 2];
      sortedMeta[d4] = tmpMeta[s4];
      sortedMeta[d4 + 1] = tmpMeta[s4 + 1];
      sortedMeta[d4 + 2] = tmpMeta[s4 + 2];
      sortedMeta[d4 + 3] = tmpMeta[s4 + 3];
    }

    bankPos.push(sortedPos);
    bankMeta.push(sortedMeta);
  }

  const seedArray = new Float32Array(PARTICLE_COUNT * 4);
  const srng = createRNG(0xa11ce77);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i4 = i * 4;
    seedArray[i4] = srng();
    seedArray[i4 + 1] = srng();
    seedArray[i4 + 2] = srng() < 0.5 ? -1.0 : 1.0;
    seedArray[i4 + 3] = srng();
  }

  return { bankPos, bankMeta, seedArray };
}

function stageAttributeSlice(attr, offset, count) {
  if (typeof attr.clearUpdateRanges === 'function' && typeof attr.addUpdateRange === 'function') {
    attr.clearUpdateRanges();
    attr.addUpdateRange(offset, count);
  } else if (attr.updateRange) {
    attr.updateRange.offset = offset;
    attr.updateRange.count = count;
  }
  attr.needsUpdate = true;
}

// ============================================================
// 2. GLSL SHADERS (3-COLOR FRONTIER PALETTE + OBSIDIAN SKY)
// ============================================================

const PARTICLE_VERT = /* glsl */ `
  precision highp float;

  attribute vec3 aPosTo;
  attribute vec4 aMetaFrom;
  attribute vec4 aMetaTo;
  attribute vec4 aSeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMaxPointSize;

  uniform float uFromId;
  uniform float uToId;
  uniform float uMorph;
  uniform float uMorphDir;
  uniform float uPulse;
  uniform float uBlueprint;
  uniform float uDensityAtten;

  // Exact original FRONTIER 3D focal-plane mouse repulsion uniforms
  uniform vec3 uMouseWorld;
  uniform float uPointerActive;

  // Optical Depth-of-Field
  uniform float uFocusDist;
  uniform float uFocusBand;
  uniform float uAperture;
  uniform float uMaxCoc;

  uniform float uWaterY;
  uniform float uIsReflection;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vVisTier;
  varying float vCoc;
  varying float vGlintWeight;
  varying float vBpMode;
  varying float vRot;

  vec3 toLinear(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  // Exact original FRONTIER AetherScene.js luxury 3-color optical spectrum
  // Cyan (0.22, 0.88, 1.00) <-> Celestial Violet (0.62, 0.38, 1.00) <-> Warm Plasma Amber (1.00, 0.68, 0.30)
  vec3 frontierChroma(float phase) {
    float w = 0.5 - 0.5 * cos(phase * 6.2831853);
    vec3 fCyan   = vec3(0.22, 0.88, 1.00);
    vec3 fViolet = vec3(0.62, 0.38, 1.00);
    vec3 fAmber  = vec3(1.00, 0.68, 0.30);

    if (w < 0.56) {
      return mix(fCyan, fViolet, smoothstep(0.0, 0.56, w));
    }
    return mix(fViolet, fAmber, smoothstep(0.56, 1.0, w));
  }

  mat2 rot2(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
  }

  vec3 applyIdleMotion(vec3 p, vec4 meta, float fid, float t, float pulse, out float outEnergy) {
    vec3 q = p;
    outEnergy = 0.0;

    if (fid < 0.5) {
      // 0. DNA Double Helix: continuous true-3D axial spin
      vec3 c = vec3(0.0, 2.0, -0.6);
      vec3 rel = q - c;
      rel.xy = rot2(${(-DNA_TILT).toFixed(4)}) * rel.xy;
      rel.yz = rot2(t * 0.56) * rel.yz;
      rel.xy = rot2(${DNA_TILT.toFixed(4)}) * rel.xy;
      q = c + rel;
    } else if (fid < 1.5) {
      // 1. Silicon-Based Crystalline Intelligence
      vec3 c = vec3(0.0, 2.0, -0.6);
      vec3 rel = q - c;
      float r = length(rel);
      float dir = r > 5.6 ? -0.16 : 0.24;
      rel.xz = rot2(t * dir) * rel.xz;
      rel *= 1.0 + pulse * 0.025;
      q = c + rel;
    } else if (fid < 2.5) {
      // 2. Serene 3D Dark-Mirror Lake: Radial Compression + Sculpted +Y Wave Crests
      vec3 c = vec3(0.0, 1.85, -0.8);
      vec3 rel = q - c;
      rel.yz = rot2(${(-RIPPLE_PITCH).toFixed(4)}) * rel.yz;

      float r = length(rel.xz);
      vec2 radialDir = (r > 0.001) ? (rel.xz / r) : vec2(0.0);

      const float WAVE_K   = 1.77;
      const float WAVE_W   = 2.05;
      const float AMP_Y    = 0.92;
      const float COMP_AMP = 0.29;

      float birthEnv  = smoothstep(0.0, 0.75, r);
      float outerEnv  = 1.0 - smoothstep(10.5, 16.5, r) * 0.60;
      float glowBirth = smoothstep(0.15, 1.15, r);
      float env       = birthEnv * outerEnv;

      float phase = r * WAVE_K - t * WAVE_W;
      float cosP  = cos(phase);
      float sinP  = sin(phase);

      float c01   = 0.5 + 0.5 * cosP;
      float c2    = c01 * c01;
      float c3    = c2 * c01;
      float c4    = c2 * c2;
      float crest = mix(c3, c4, 0.45);

      float sheetW = mix(0.42, 1.0, smoothstep(0.05, 0.50, meta.x));
      float sparkW = smoothstep(0.70, 0.90, meta.x);

      float dr = -COMP_AMP * sinP * env * mix(0.55, 1.0, sheetW);
      rel.xz += radialDir * dr;

      rel.y += AMP_Y * crest * env * (sheetW + sparkW * 0.16);
      rel.y += sin(t * 1.4 + aSeed.w * 6.2831853) * 0.016 * crest * glowBirth;

      outEnergy = clamp(crest * glowBirth * (1.0 - smoothstep(12.2, 16.5, r) * 0.45), 0.0, 1.0);

      rel.yz = rot2(${RIPPLE_PITCH.toFixed(4)}) * rel.yz;
      q = c + rel;
    } else if (fid < 3.5) {
      // 3. Monumental 3D Magnetic Dipole Field
      vec3 c = vec3(0.0, 2.05, -0.8);
      vec3 rel = q - c;
      rel.xz = rot2(t * 0.22) * rel.xz;
      float relLen = length(rel);
      vec3 radial = relLen > 0.001 ? (rel / relLen) : vec3(0.0, 1.0, 0.0);
      float tPole = clamp(meta.y, 0.0, 1.0);
      float eqEnv = sin(tPole * 3.14159265);
      eqEnv = eqEnv * eqEnv;

      if (meta.x < 0.30) {
        float waveArg = tPole * 8.0 - t * 2.6 + meta.w * 6.2831853;
        float swayRad = sin(waveArg) * (0.48 + 0.42 * meta.z) * eqEnv;
        float swayTw  = cos(waveArg * 0.85 + aSeed.w * 3.14159) * 0.34 * eqEnv;
        vec3 tang = cross(vec3(0.0, 1.0, 0.0), radial);
        float tLen = length(tang);
        tang = tLen > 0.001 ? (tang / tLen) : vec3(1.0, 0.0, 0.0);
        rel += radial * swayRad + tang * swayTw;

        float head1 = fract(t * 0.46 + meta.w);
        float dAhead1 = fract(head1 - tPole);
        float dBehind1 = fract(tPole - head1);
        float p1 = max(exp(-dBehind1 * dBehind1 * 160.0), exp(-dAhead1 * 5.5) * step(dAhead1, 0.55));

        float head2 = fract(t * 0.46 + meta.w + 0.5);
        float dAhead2 = fract(head2 - tPole);
        float dBehind2 = fract(tPole - head2);
        float p2 = 0.75 * max(exp(-dBehind2 * dBehind2 * 160.0), exp(-dAhead2 * 6.5) * step(dAhead2, 0.48));
        outEnergy = clamp(max(p1, p2) * 1.10, 0.0, 1.15);
      } else if (meta.x < 0.75) {
        float shim = sin(t * 3.2 - tPole * 8.0 + meta.w * 6.2831853);
        rel.x += radial.x * shim * 0.18;
        rel.z += radial.z * shim * 0.18;
        outEnergy = 0.45 + 0.45 * (0.5 + 0.5 * shim);
      }
      q = c + rel;
    } else if (fid < 4.5) {
      // 4. Organic Irregular 3D Neural Web
      vec3 c = vec3(0.0, 2.05, -0.7);
      vec3 rel = q - c;
      rel.xz = rot2(sin(t * 0.22) * 0.24) * rel.xz;
      rel.x += sin(t * 0.44 + aSeed.x * 6.28318) * 0.035;
      rel.y += cos(t * 0.38 + aSeed.y * 6.28318) * 0.035;
      rel.z += sin(t * 0.34 + aSeed.w * 6.28318) * 0.035;
      q = c + rel;

      if (meta.x < 0.22) {
        float arr = fract(t * 0.46 + meta.w);
        float wrapD = min(arr, 1.0 - arr);
        float flash = exp(-wrapD * wrapD * 110.0);
        float breath = 0.5 + 0.5 * sin(t * 1.45 + meta.w * 6.28318);
        outEnergy = clamp(0.18 + breath * 0.14 + flash * 0.85, 0.0, 1.10);
      } else if (meta.x < 0.75) {
        float edgePhase = fract(meta.w * 2.0);
        float tFlow = meta.w >= 0.5 ? (1.0 - meta.y) : meta.y;
        float head1 = fract(t * 0.52 + edgePhase);
        float ahead1 = fract(head1 - tFlow);
        float behind1 = fract(tFlow - head1);
        float tip1 = exp(-behind1 * behind1 * 240.0);
        float tail1 = exp(-ahead1 * 8.5) * step(ahead1, 0.42);

        float head2 = fract(t * 0.52 + edgePhase + 0.5);
        float ahead2 = fract(head2 - tFlow);
        float behind2 = fract(tFlow - head2);
        float tip2 = 0.78 * exp(-behind2 * behind2 * 240.0);
        float tail2 = 0.65 * exp(-ahead2 * 9.5) * step(ahead2, 0.36);

        float packet = max(max(tip1, tail1), max(tip2, tail2));
        float boost = meta.x > 0.45 ? 1.25 : 0.82;
        outEnergy = clamp(packet * boost, 0.0, 1.20);
      }
    } else if (fid < 5.5) {
      // 5. Milky Way Spiral Galaxy
      vec3 c = vec3(0.0, 2.0, -1.2);
      vec3 rel = q - c;
      rel.xy = rot2(${(-GALAXY_ROLL).toFixed(4)}) * rel.xy;
      rel.yz = rot2(${(-GALAXY_PITCH).toFixed(4)}) * rel.yz;
      float r = length(rel.xz);
      float ang = t * (0.28 / sqrt(max(r, 1.4)));
      rel.xz = rot2(ang) * rel.xz;
      rel.yz = rot2(${GALAXY_PITCH.toFixed(4)}) * rel.yz;
      rel.xy = rot2(${GALAXY_ROLL.toFixed(4)}) * rel.xy;
      q = c + rel;
    } else {
      // 6. Spacetime Singularity
      vec3 c = vec3(0.0, 2.0, -1.0);
      vec3 rel = q - c;
      rel.xy = rot2(${(-SING_ROLL).toFixed(4)}) * rel.xy;
      rel.yz = rot2(${(-SING_PITCH).toFixed(4)}) * rel.yz;
      float r = length(rel.xz);
      float spin = t * (0.55 / max(r * 0.40, 0.85));
      rel.xz = rot2(spin) * rel.xz;
      rel.yz = rot2(${SING_PITCH.toFixed(4)}) * rel.yz;
      rel.xy = rot2(${SING_ROLL.toFixed(4)}) * rel.xy;
      q = c + rel;
    }
    return q;
  }

  void main() {
    float delay = clamp(aMetaFrom.x * 0.14 + aMetaFrom.y * 0.22 + (aSeed.y - 0.5) * 0.06, 0.0, 0.42);
    float u = clamp((uMorph - delay) / 0.58, 0.0, 1.0);
    float e = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
    float vNorm = 16.0 * u * u * (1.0 - u) * (1.0 - u);

    float e0 = 0.0;
    float e1 = 0.0;
    vec3 p0 = applyIdleMotion(position, aMetaFrom, uFromId, uTime, uPulse, e0);
    vec3 p1 = applyIdleMotion(aPosTo,   aMetaTo,   uToId,   uTime, uPulse, e1);
    vec4 meta = mix(aMetaFrom, aMetaTo, e);
    float liveEnergy = mix(e0, e1, e);

    vec3 linearPos = mix(p0, p1, e);
    vec3 chord = p1 - p0;
    float chordLen = length(chord);
    float arcEnv = sin(3.14159265 * e);

    vec3 upRef = abs(normalize(chord + vec3(0.0, 0.0001, 0.0)).y) > 0.92
      ? vec3(1.0, 0.0, 0.0)
      : vec3(0.0, 1.0, 0.0);
    vec3 bowDir = normalize(cross(chord, upRef) + vec3(0.0001, 0.0, 0.0));
    float bowAmp = clamp(chordLen * 0.13, 0.0, 2.4) * arcEnv * aSeed.z;

    float swirlAngle = arcEnv * (0.24 + 0.30 * meta.x) * aSeed.z * uMorphDir;
    vec3 worldPos = linearPos + bowDir * bowAmp;
    worldPos.xz = rot2(swirlAngle) * worldPos.xz;

    // Subtle micro-drift
    float driftP = aSeed.w * 6.2831853 + uTime * 0.40;
    worldPos.x += sin(driftP + worldPos.y * 0.35) * 0.018 * (0.35 + 0.65 * aSeed.y);
    worldPos.y += cos(driftP * 0.8 + worldPos.x * 0.32) * 0.015;

    float hAbove = max(worldPos.y - uWaterY, 0.0);
    vec3 origPos = worldPos;
    float refFade = 1.0;
    float fresnel = 1.0;

    if (uIsReflection > 0.5) {
      if (origPos.y < uWaterY + 0.05) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        vAlpha = 0.0;
        return;
      }
      worldPos.y = min(uWaterY - hAbove * 0.42, uWaterY - 0.08);
      float wave = sin(worldPos.x * 1.55 + worldPos.z * 0.88 + uTime * 1.35)
                 + 0.5 * sin(worldPos.x * 3.6 - worldPos.z * 2.1 + uTime * 2.2);
      worldPos.x += wave * 0.08 * clamp(hAbove * 0.14, 0.0, 1.0);
      refFade = exp(-hAbove * 0.18);
    }

    // Exact original FRONTIER 3D spherical radial repulsion against focal-plane cursor
    if (uIsReflection < 0.5 && uPointerActive > 0.01) {
      vec3 delta = worldPos - uMouseWorld;
      float dist = length(delta);
      float radius = 4.8;
      if (dist < radius && dist > 0.001) {
        float force = pow(1.0 - dist / radius, 2.0) * 2.15 * uPointerActive;
        worldPos += (delta / dist) * force;
      }
    }

    vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
    float viewZ = max(-mvPosition.z, 0.2);
    gl_Position = projectionMatrix * mvPosition;

    if (uIsReflection > 0.5) {
      vec3 vDir = normalize(cameraPosition - worldPos);
      fresnel = mix(0.12, 0.60, pow(1.0 - clamp(abs(vDir.y), 0.0, 1.0), 4.0));
    }

    float visTier = 0.0;
    if (aSeed.x >= 0.90) {
      visTier = 2.0;
    } else if (aSeed.x >= 0.62) {
      visTier = 1.0;
    }

    float rawCoc = clamp(abs(viewZ - uFocusDist) * uAperture, 0.0, uMaxCoc);
    float coc = smoothstep(uFocusBand, 1.0, rawCoc);

    float persp = 15.5 / viewZ;
    float baseSize = 1.5;
    float cocScale = 8.5;
    float alphaBase = 0.20;

    if (visTier < 0.5) {
      baseSize = mix(1.22, 2.40, aSeed.y) * clamp(persp, 0.55, 1.35);
      cocScale = 8.0;
      alphaBase = mix(0.17, 0.35, aSeed.y);
    } else if (visTier < 1.5) {
      baseSize = mix(7.2, 17.5, aSeed.y) * clamp(persp, 0.45, 1.62);
      baseSize *= mix(1.0, 0.70, uBlueprint);
      cocScale = 16.0;
      alphaBase = mix(0.022, 0.052, aSeed.y);
    } else {
      baseSize = mix(4.0, 10.2, aSeed.y) * clamp(persp, 0.58, 1.58);
      cocScale = 23.0;
      alphaBase = mix(0.40, 0.68, aSeed.y);
    }

    float coronaFactor = smoothstep(0.80, 0.95, meta.x);
    alphaBase *= mix(1.0, 0.48, coronaFactor);

    float twinkle = 0.86 + 0.14 * sin(uTime * (1.0 + aSeed.w * 1.4) + meta.z * 17.0);
    float transitGlow = vNorm * (0.40 + 0.40 * aSeed.y);
    float rippleW = (abs(uFromId - 2.0) < 0.25 ? (1.0 - e) : 0.0)
                  + (abs(uToId   - 2.0) < 0.25 ? e : 0.0);
    float rippleAlphaMod = mix(1.0, mix(0.20, 1.55, liveEnergy * liveEnergy), rippleW);
    alphaBase *= rippleAlphaMod * (visTier > 1.5 ? twinkle : 1.0)
               * (1.0 + transitGlow * 0.30 + liveEnergy * 0.95 + uPulse * 0.06 * meta.z);

    float maxPt = uIsReflection > 0.5 ? min(uMaxPointSize, 18.0) : min(uMaxPointSize, 42.0);
    float liveSizeBoost = 1.0 + transitGlow * 0.22 + liveEnergy * 0.68;
    float finalSize = baseSize * liveSizeBoost + coc * cocScale;
    finalSize = clamp(finalSize * uPixelRatio, 1.0, maxPt);
    float energyScale = pow(clamp((baseSize * uPixelRatio) / finalSize, 0.14, 1.0), 1.42);

    // Broad, luxury FRONTIER optical color flow (Cyan <-> Celestial Violet <-> Warm Amber)
    float swirlEnv = sin(e * 3.14159265);
    float spatialWave =
      worldPos.x * 0.028 +
      worldPos.y * 0.022 -
      worldPos.z * 0.018 +
      0.05 * sin(worldPos.x * 0.12 + uTime * 0.28);
    float shimmer = (aSeed.z - 0.5) * 0.06;
    float colorPhase = spatialWave + meta.z * 0.18 + uTime * 0.052 + swirlEnv * 0.25 + shimmer;

    vec3 baseHue = frontierChroma(colorPhase);
    float hueLuma = dot(baseHue, vec3(0.2126, 0.7152, 0.0722));
    float lumaComp = clamp(0.58 / max(hueLuma, 0.28), 0.90, 1.32);

    vec3 col = toLinear(baseHue) * lumaComp * (1.0 + liveEnergy * 0.26);
    col += toLinear(vec3(0.35, 0.75, 1.00)) * (uPulse * 0.24);

    float distFog = 1.0 - exp(-pow(viewZ * 0.018, 1.35));
    float fogAmt = clamp(distFog, 0.0, 0.68);
    float alpha = alphaBase * uDensityAtten * energyScale * (1.0 - fogAmt * 0.45) * 0.64;

    if (uIsReflection > 0.5) {
      col *= vec3(0.26, 0.38, 0.54) * refFade;
      alpha *= 0.44 * fresnel * refFade;
    }

    gl_PointSize = finalSize;
    vColor = col;
    vAlpha = clamp(alpha, 0.0, 0.82);
    vVisTier = visTier;
    vCoc = coc;
    vGlintWeight = (1.0 - coc * 0.85) * (1.0 - uIsReflection * 0.8);
    vBpMode = uBlueprint;
    vRot = aSeed.w * 1.5707963;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vVisTier;
  varying float vCoc;
  varying float vGlintWeight;
  varying float vBpMode;
  varying float vRot;

  void main() {
    if (vAlpha <= 0.002) discard;

    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(uv, uv);
    if (r2 > 1.0) discard;
    float r = sqrt(r2);

    float shape = 0.0;
    float coreBoost = 0.0;

    if (vVisTier < 0.5) {
      float sharpness = mix(2.6, 3.6, vBpMode);
      float crisp = pow(max(1.0 - r, 0.0), sharpness);
      float bokeh = smoothstep(1.0, 0.35, r) * 0.82;
      shape = mix(crisp, bokeh, vCoc);
    } else if (vVisTier < 1.5) {
      shape = exp(-r2 * mix(4.3, 3.0, vCoc)) * smoothstep(1.0, 0.20, r);
    } else {
      float airyCore = exp(-r2 * 14.0);
      float airyRing = exp(-pow(abs(r - 0.38) * 10.0, 2.0)) * 0.16;
      float sharpDisc = airyCore + airyRing;

      float bokehFill = smoothstep(1.0, 0.72, r) * 0.68;
      float bokehRim = smoothstep(0.58, 0.86, r) * smoothstep(1.0, 0.86, r) * 0.34;
      float defocusedDisc = bokehFill + bokehRim;

      float cs = cos(vRot);
      float sn = sin(vRot);
      vec2 ruv = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs);
      float spikeX = exp(-abs(ruv.y) * 28.0) * pow(max(1.0 - abs(ruv.x), 0.0), 3.0);
      float spikeY = exp(-abs(ruv.x) * 28.0) * pow(max(1.0 - abs(ruv.y), 0.0), 3.0);
      float crossGlint = (spikeX + spikeY) * 0.30 * vGlintWeight;

      shape = mix(sharpDisc, defocusedDisc, vCoc) + crossGlint;
      coreBoost = airyCore * (1.0 - vCoc * 0.65) * 0.40;
    }

    float a = clamp(vAlpha * shape, 0.0, 0.86);
    if (a <= 0.001) discard;

    // Saturated jewel-tone core + chroma-preserving exponential soft-clip (zero white-wash)
    vec3 col = vColor * (1.0 + clamp(coreBoost, 0.0, 0.45) * 0.90);
    float minC = min(col.r, min(col.g, col.b));
    col = max(col - minC * 0.22, vec3(0.0));
    float peak = max(col.r, max(col.g, col.b));
    if (peak > 0.0001) {
      float compressed = 1.0 - exp(-peak * 1.15);
      col *= (compressed / peak);
    }
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

    gl_FragColor = vec4(col, a);
  }
`;

const SKY_VERT = /* glsl */ `
  uniform vec3  uCamRight;
  uniform vec3  uCamUp;
  uniform vec3  uCamFwd;
  uniform float uTanHalfFov;
  uniform float uAspect;
  uniform vec2  uMouse;

  varying vec2 vNdc;
  varying vec3 vRayDir;

  void main() {
    vNdc = position.xy;
    vec2 p = position.xy;
    p.x += uMouse.x * 0.032;
    p.y += uMouse.y * 0.020;

    vRayDir = uCamFwd
            + uCamRight * (p.x * uAspect * uTanHalfFov)
            + uCamUp    * (p.y * uTanHalfFov);

    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  precision highp float;

  varying vec2 vNdc;
  varying vec3 vRayDir;

  uniform float uTime;
  uniform vec2  uMouse;
  uniform float uAspect;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  const mat2 OCT_ROT = mat2(0.80, -0.60, 0.60, 0.80);

  float fbm3(vec2 p) {
    float sum = 0.0;
    float amp = 0.50;
    sum += amp * vnoise(p);
    p = OCT_ROT * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.50;
    sum += amp * vnoise(p);
    p = OCT_ROT * p * 2.05 + vec2(11.3, 47.9);
    amp *= 0.50;
    sum += amp * vnoise(p);
    return sum;
  }

  float ignDither(vec2 fragCoord) {
    float n1 = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
    float n2 = fract(52.9829189 * fract(dot(fragCoord + vec2(17.0, 59.0), vec2(0.06711056, 0.00583715))));
    return (n1 + n2) - 1.0;
  }

  void main() {
    vec3 rd = normalize(vRayDir);

    // 1. Seamless 360-degree Obsidian-Sapphire Studio Cyclorama (zero horizontal split)
    vec2 sUv = vNdc;
    vec2 radP = vec2(sUv.x * uAspect * 0.56, sUv.y * 0.82);
    float radialCore = exp(-dot(radP, radP) * 0.68);
    float diagAxis = clamp(0.5 + 0.38 * (-rd.x * 0.78 + rd.y * 0.62), 0.0, 1.0);

    vec3 cObsidian = vec3(0.031, 0.049, 0.090);
    vec3 cSapphire = vec3(0.055, 0.088, 0.158);
    vec3 cKeyLift  = vec3(0.078, 0.126, 0.220);
    vec3 cViolet   = vec3(0.062, 0.070, 0.145);

    vec3 col = mix(cObsidian, cSapphire, radialCore * 0.86);
    col = mix(col, cKeyLift, smoothstep(0.32, 1.0, diagAxis) * 0.40);
    col = mix(col, cViolet, smoothstep(0.55, 0.0, diagAxis) * (0.34 + 0.24 * (1.0 - radialCore)));

    // 2. Ultra-soft 3-octave slow-drifting silk nebula veil
    float t = uTime * 0.032;
    vec2 flowUv = vec2(rd.x * 1.45 + uMouse.x * 0.05, rd.y * 1.25 + uMouse.y * 0.03) + vec2(t * 0.40, -t * 0.16);
    vec2 warp = vec2(
      fbm3(flowUv + vec2(0.0, t * 0.20)),
      fbm3(flowUv + vec2(4.2, 1.7) - vec2(t * 0.15, 0.0))
    );
    float silk = fbm3(flowUv * 1.15 + (warp - 0.5) * 1.30);
    silk = smoothstep(0.34, 0.86, silk);
    float nebulaMask = (0.35 + 0.65 * radialCore) * silk;

    float breathe = 0.5 + 0.5 * sin(uTime * 0.26 + rd.x * 1.1 - rd.y * 0.7);
    vec3 tintMix = mix(vec3(0.22, 0.88, 1.00), vec3(0.64, 0.42, 1.00), clamp(0.35 + 0.45 * breathe - 0.18 * rd.y, 0.0, 1.0));
    col += tintMix * (nebulaMask * 0.048);
    col += vec3(0.018, 0.032, 0.060) * (nebulaMask * 0.52);

    // 3. Gentle studio vignette
    float vig = smoothstep(1.98, 0.45, length(sUv * vec2(0.92, 0.86)));
    col = mix(cObsidian, col, mix(0.68, 1.0, vig));

    // 4. Triangular IGN anti-banding dithering
    float dither = ignDither(gl_FragCoord.xy) * (1.2 / 255.0);
    col = clamp(col + dither, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const STAR_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec2  uMouse;
  uniform float uPixelRatio;
  attribute vec3 aSeed;
  attribute float aSize;
  varying float vAlpha;
  varying vec3  vColor;
  varying float vIsDust;

  void main() {
    float r = length(position);
    float depthNorm = clamp((r - 55.0) / 55.0, 0.0, 1.0);
    float pFactor = mix(1.0, 0.22, depthNorm);

    float ang = uTime * 0.0065 * (0.4 + 0.6 * pFactor);
    float c = cos(ang), s = sin(ang);
    vec3 pos = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);

    pos.x += -uMouse.x * 2.2 * pFactor;
    pos.y += -uMouse.y * 1.1 * pFactor;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float rawSize = aSize * uPixelRatio * (105.0 / max(-mvPos.z, 1.0));
    vIsDust = step(7.5, aSize);
    gl_PointSize = mix(clamp(rawSize, 1.5, 4.2), clamp(rawSize, 12.0, 32.0), vIsDust);

    float twinkle = 0.72 + 0.28 * sin(uTime * (0.55 + aSeed.y * 1.7) + aSeed.x * 6.2831853);
    float horizMask = smoothstep(-0.04, 0.20, normalize(pos).y);
    vAlpha = (vIsDust > 0.5 ? 0.065 : (0.30 + 0.52 * (1.0 - depthNorm))) * twinkle * horizMask;

    vColor = mix(vec3(0.70, 0.84, 1.00), vec3(0.96, 0.93, 0.88), aSeed.z);
  }
`;

const STAR_FRAG = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  varying vec3  vColor;
  varying float vIsDust;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = mix(smoothstep(0.5, 0.0, d), exp(-d * d * 18.0), vIsDust);
    float alpha = core * vAlpha;
    gl_FragColor = vec4(vColor * alpha, alpha);
  }
`;

const WATER_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uPulse;
  uniform float uRippleStrength;
  uniform vec3 uRipples[${RIPPLE_SLOTS}];
  uniform vec3 uCamPos;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float dist = length(xz);

    float w = noise(xz * 0.24 + vec2(uTime * 0.08, -uTime * 0.06)) * 0.55
            + noise(xz * 0.62 - vec2(uTime * 0.14, uTime * 0.09)) * 0.30;

    float rippleSum = 0.0;
    for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
      vec3 r = uRipples[i];
      if (r.z > 0.001) {
        float age = uTime - r.z;
        if (age > 0.0 && age < 4.5) {
          float d = length(xz - r.xy);
          float ring = sin(d * 3.8 - age * 5.2) * exp(-abs(d - age * 2.1) * 0.9) * exp(-age * 0.72);
          rippleSum += ring;
        }
      }
    }

    vec3 V = normalize(uCamPos - vWorldPos);
    float radialFade = smoothstep(46.0, 10.0, dist);
    float angleFade = smoothstep(0.06, 0.26, abs(V.y));
    float mask = radialFade * angleFade;
    if (mask <= 0.001) discard;

    float caustic = pow(clamp(0.5 + 0.5 * w, 0.0, 1.0), 4.0);
    float hubGlow = exp(-dist * dist * 0.0085) * (0.08 + 0.035 * uPulse);
    vec3 crestCol = mix(vec3(0.22, 0.88, 1.00), vec3(0.64, 0.42, 1.00), 0.5 + 0.5 * sin(uTime * 0.25 + xz.x * 0.08));
    vec3 addCol = crestCol * (caustic * 0.14 + hubGlow * 0.85 + abs(rippleSum) * 0.32 * uRippleStrength);

    gl_FragColor = vec4(addCol * (mask * 0.30), 1.0);
  }
`;

const MIST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uLayer;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float rad = length(p);
    if (rad > 1.0) discard;
    float speed = 0.045 + uLayer * 0.022;
    float n = fbm(vUv * (3.2 + uLayer * 1.1) + vec2(uTime * speed, -uTime * speed * 0.6));
    float g = exp(-dot(p, p) * 3.4);
    float mask = g * smoothstep(0.28, 0.86, n);
    vec3 col = vec3(0.14, 0.26, 0.44);
    float alpha = mask * max(0.0, 0.055 - uLayer * 0.012);
    gl_FragColor = vec4(col * alpha, 1.0);
  }
`;

// ============================================================
// 3. AetherScene CLASS (EXACT FRONTIER PUBLIC API CONTRACT)
// ============================================================

export class AetherScene {
  constructor(
    container,
    { autoStart = true, onContextLost = null, onContextRestored = null } = {}
  ) {
    this.container = container;
    this._autoStart = autoStart;
    this._onContextLost = typeof onContextLost === 'function' ? onContextLost : null;
    this._onContextRestored = typeof onContextRestored === 'function' ? onContextRestored : null;
    this._disposed = false;
    this._contextLost = false;
    this._rafId = null;

    const width = this.container?.clientWidth || window.innerWidth || 1;
    const height = this.container?.clientHeight || window.innerHeight || 1;
    this._currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(this._currentDpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in this.renderer && THREE.sRGBEncoding) {
      this.renderer.outputEncoding = THREE.sRGBEncoding;
    }
    this.renderer.setClearColor(0x080c17, 1);

    if (this.container) {
      this.container.appendChild(this.renderer.domElement);
    }

    const gl = this.renderer.getContext();
    const ptRange = gl ? gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) : null;
    this._maxHardwarePt = Math.min(ptRange && ptRange[1] ? ptRange[1] : 64.0, 64.0);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x080c17, 0.0115);

    this.camera = new THREE.PerspectiveCamera(46, width / Math.max(1, height), 0.1, 260);
    this.camera.position.set(0.0, 1.9, 15.8);

    // Exact original FRONTIER 4-stage cinematic camera waypoints
    this._cameraPoints = [
      { pos: new THREE.Vector3(0.0, 1.9, 15.8), look: new THREE.Vector3(0.0, 1.35, 0.0) },
      { pos: new THREE.Vector3(9.4, 4.2, 8.8), look: new THREE.Vector3(0.0, 1.45, -0.5) },
      { pos: new THREE.Vector3(-5.8, 0.65, 7.2), look: new THREE.Vector3(0.0, 1.5, 0.0) },
      { pos: new THREE.Vector3(0.0, 9.6, 13.4), look: new THREE.Vector3(0.0, 0.5, -1.6) },
    ];
    this._tmpCamPos = new THREE.Vector3();
    this._tmpLookAt = new THREE.Vector3();

    this._clock = new THREE.Clock();
    this._elapsedTime = 0;
    this._fpsSamples = 0;
    this._dtAccum = 0;

    // Scroll & pointer state
    this._scrollTarget = 0;
    this._scrollSmooth = 0;
    this._pointerTarget = new THREE.Vector2(0, 0);
    this._pointerSmooth = new THREE.Vector2(0, 0);
    this._pointerActive = 0.0;
    this._mouseWorldPos = new THREE.Vector3(0, 1.4, 0);

    // Raycasting helpers (zero per-frame allocation)
    this._raycaster = new THREE.Raycaster();
    this._rayNdc = new THREE.Vector2();
    this._focalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y);
    this._rayHitScratch = new THREE.Vector3();
    this._waterHitScratch = new THREE.Vector3();
    this._lastRipplePos = new THREE.Vector2(999, 999);
    this._rippleCursor = 0;

    // Radial breathing pulse state
    this._pulseActive = false;
    this._pulseElapsed = 0.0;

    // 7-formation ping-pong & staged upload state
    const { bankPos, bankMeta, seedArray } = buildFormationBanks();
    this._bankPos = bankPos;
    this._bankMeta = bankMeta;
    this._usingAAsFrom = true;
    this._fromId = 0;
    this._toId = 1;
    this._morphProgress = 0.0;
    this._isMorphing = false;
    this._stageActive = false;
    this._stageFrame = 0;
    this._stageTargetId = 2;

    this._geometries = [];
    this._materials = [];

    this._initSky(width, height);
    this._initStars();
    this._initWater();
    this._initMist();
    this._initParticles(seedArray);

    // WebGL context loss / restore hardening
    this._handleContextLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
      if (this._onContextLost) this._onContextLost(e);
    };
    this._handleContextRestored = (e) => {
      this._contextLost = false;
      this.resize();
      if (this._onContextRestored) this._onContextRestored(e);
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this._handleContextLost, false);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this._handleContextRestored,
      false
    );

    if (this._autoStart) {
      const tick = () => {
        if (this._disposed) return;
        this._rafId = requestAnimationFrame(tick);
        this.render();
      };
      this._rafId = requestAnimationFrame(tick);
    }
  }

  _initSky(width, height) {
    const skyGeo = new THREE.BufferGeometry();
    skyGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)
    );
    this._skyUniforms = {
      uCamRight: { value: new THREE.Vector3(1, 0, 0) },
      uCamUp: { value: new THREE.Vector3(0, 1, 0) },
      uCamFwd: { value: new THREE.Vector3(0, 0, -1) },
      uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) },
      uAspect: { value: width / Math.max(1, height) },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this._skyUniforms,
      depthWrite: false,
      depthTest: false,
      transparent: false,
      toneMapped: false,
      side: THREE.FrontSide,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.frustumCulled = false;
    skyMesh.renderOrder = -20;
    skyMesh.matrixAutoUpdate = false;
    this.scene.add(skyMesh);
    this._geometries.push(skyGeo);
    this._materials.push(skyMat);
  }

  _initStars() {
    const STAR_COUNT = 2880;
    const starPos = new Float32Array(STAR_COUNT * 3);
    const starSeed = new Float32Array(STAR_COUNT * 3);
    const starSize = new Float32Array(STAR_COUNT);
    const starRng = createRNG(90210);

    for (let i = 0; i < STAR_COUNT; i++) {
      const u = starRng();
      const v = starRng();
      const theta = u * 6.2831853;
      const yDir = -0.12 + 1.10 * Math.pow(v, 0.85);
      const horiz = Math.sqrt(Math.max(0.0, 1.0 - yDir * yDir));
      const r = 55.0 + starRng() * 55.0;
      starPos[i * 3] = Math.cos(theta) * horiz * r;
      starPos[i * 3 + 1] = yDir * r;
      starPos[i * 3 + 2] = Math.sin(theta) * horiz * r;
      starSeed[i * 3] = starRng();
      starSeed[i * 3 + 1] = starRng();
      starSeed[i * 3 + 2] = starRng();
      const tier = starRng();
      starSize[i] =
        tier < 0.85
          ? 1.1 + starRng() * 1.3
          : tier < 0.96
          ? 2.5 + starRng() * 1.6
          : 10.0 + starRng() * 11.0;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aSeed', new THREE.BufferAttribute(starSeed, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));

    this._starUniforms = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uPixelRatio: { value: this._currentDpr },
    };
    const starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      uniforms: this._starUniforms,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.frustumCulled = false;
    starPoints.renderOrder = -15;
    this.scene.add(starPoints);
    this._geometries.push(starGeo);
    this._materials.push(starMat);
  }

  _initWater() {
    this._rippleUniforms = [];
    for (let i = 0; i < RIPPLE_SLOTS; i++) {
      this._rippleUniforms.push(new THREE.Vector3(0, 0, -10));
    }

    this._waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uRippleStrength: { value: 1.0 },
        uRipples: { value: this._rippleUniforms },
        uCamPos: { value: this.camera.position.clone() },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    });

    const waterGeo = new THREE.PlaneGeometry(240, 240);
    const waterMesh = new THREE.Mesh(waterGeo, this._waterMat);
    waterMesh.rotation.x = -Math.PI * 0.5;
    waterMesh.position.y = WATER_Y;
    waterMesh.renderOrder = -10;
    this.scene.add(waterMesh);
    this._geometries.push(waterGeo);
    this._materials.push(this._waterMat);
  }

  _initMist() {
    const mistHeights = [WATER_Y + 0.25, WATER_Y + 0.80, WATER_Y + 1.45];
    this._mistMaterials = [];
    for (let m = 0; m < 3; m++) {
      const mMat = new THREE.ShaderMaterial({
        vertexShader: MIST_VERT,
        fragmentShader: MIST_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uLayer: { value: m },
        },
      });
      const mGeo = new THREE.PlaneGeometry(76 + m * 16, 76 + m * 16);
      const mPlane = new THREE.Mesh(mGeo, mMat);
      mPlane.rotation.x = -Math.PI * 0.5;
      mPlane.position.y = mistHeights[m];
      mPlane.renderOrder = -5;
      this.scene.add(mPlane);
      this._mistMaterials.push(mMat);
      this._geometries.push(mGeo);
      this._materials.push(mMat);
    }
  }

  _initParticles(seedArray) {
    this._posA = new THREE.BufferAttribute(new Float32Array(this._bankPos[0]), 3);
    this._posB = new THREE.BufferAttribute(new Float32Array(this._bankPos[1]), 3);
    this._metaA = new THREE.BufferAttribute(new Float32Array(this._bankMeta[0]), 4);
    this._metaB = new THREE.BufferAttribute(new Float32Array(this._bankMeta[1]), 4);
    const seedAttr = new THREE.BufferAttribute(seedArray, 4);

    this._posA.setUsage(THREE.DynamicDrawUsage);
    this._posB.setUsage(THREE.DynamicDrawUsage);
    this._metaA.setUsage(THREE.DynamicDrawUsage);
    this._metaB.setUsage(THREE.DynamicDrawUsage);

    this._particleGeo = new THREE.BufferGeometry();
    this._particleGeo.setAttribute('position', this._posA);
    this._particleGeo.setAttribute('aPosTo', this._posB);
    this._particleGeo.setAttribute('aMetaFrom', this._metaA);
    this._particleGeo.setAttribute('aMetaTo', this._metaB);
    this._particleGeo.setAttribute('aSeed', seedAttr);
    this._particleGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.0, 0), 34.0);

    this._reflGeo = new THREE.BufferGeometry();
    this._reflGeo.setAttribute('position', this._posA);
    this._reflGeo.setAttribute('aPosTo', this._posB);
    this._reflGeo.setAttribute('aMetaFrom', this._metaA);
    this._reflGeo.setAttribute('aMetaTo', this._metaB);
    this._reflGeo.setAttribute('aSeed', seedAttr);
    this._reflGeo.setDrawRange(0, REFLECTION_COUNT);
    this._reflGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -6.0, 0), 34.0);

    this._sharedUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this._currentDpr },
      uMaxPointSize: { value: this._maxHardwarePt },
      uFromId: { value: 0.0 },
      uToId: { value: 1.0 },
      uMorph: { value: 0.0 },
      uMorphDir: { value: 1.0 },
      uPulse: { value: 0.0 },
      uBlueprint: { value: 0.0 },
      uDensityAtten: { value: DENSITY_ATTENS[0] },
      uMouseWorld: { value: this._mouseWorldPos },
      uPointerActive: { value: 0.0 },
      uFocusDist: { value: 14.5 },
      uFocusBand: { value: 0.16 },
      uAperture: { value: 0.088 },
      uMaxCoc: { value: 1.0 },
      uWaterY: { value: WATER_Y },
      uIsReflection: { value: 0.0 },
    };

    const mainParticleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      uniforms: this._sharedUniforms,
    });

    const reflUniforms = Object.assign({}, this._sharedUniforms, {
      uIsReflection: { value: 1.0 },
    });
    const reflParticleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      uniforms: reflUniforms,
    });

    const reflectionPoints = new THREE.Points(this._reflGeo, reflParticleMat);
    reflectionPoints.frustumCulled = false;
    reflectionPoints.renderOrder = 1;
    this.scene.add(reflectionPoints);

    const mainPoints = new THREE.Points(this._particleGeo, mainParticleMat);
    mainPoints.frustumCulled = false;
    mainPoints.renderOrder = 3;
    this.scene.add(mainPoints);

    this._geometries.push(this._particleGeo, this._reflGeo);
    this._materials.push(mainParticleMat, reflParticleMat);
  }

  _swapAndBeginStagedLoad() {
    this._fromId = this._toId;
    this._toId = (this._toId + 1) % NUM_FORMATIONS;
    this._usingAAsFrom = !this._usingAAsFrom;

    const nextFromPos = this._usingAAsFrom ? this._posA : this._posB;
    const nextToPos = this._usingAAsFrom ? this._posB : this._posA;
    const nextFromMeta = this._usingAAsFrom ? this._metaA : this._metaB;
    const nextToMeta = this._usingAAsFrom ? this._metaB : this._metaA;

    this._particleGeo.setAttribute('position', nextFromPos);
    this._particleGeo.setAttribute('aPosTo', nextToPos);
    this._particleGeo.setAttribute('aMetaFrom', nextFromMeta);
    this._particleGeo.setAttribute('aMetaTo', nextToMeta);

    this._reflGeo.setAttribute('position', nextFromPos);
    this._reflGeo.setAttribute('aPosTo', nextToPos);
    this._reflGeo.setAttribute('aMetaFrom', nextFromMeta);
    this._reflGeo.setAttribute('aMetaTo', nextToMeta);

    this._sharedUniforms.uFromId.value = this._fromId;
    this._sharedUniforms.uToId.value = this._toId;
    this._sharedUniforms.uMorph.value = 0.0;
    this._sharedUniforms.uMorphDir.value *= -1.0;

    this._stageActive = true;
    this._stageFrame = 0;
    this._stageTargetId = this._toId;
  }

  _stepStagedUpload() {
    if (!this._stageActive) return;
    const dstPosAttr = this._usingAAsFrom ? this._posB : this._posA;
    const dstMetaAttr = this._usingAAsFrom ? this._metaB : this._metaA;
    const srcPos = this._bankPos[this._stageTargetId];
    const srcMeta = this._bankMeta[this._stageTargetId];

    const start = this._stageFrame * CHUNK_SIZE;
    dstPosAttr.array.set(srcPos.subarray(start * 3, (start + CHUNK_SIZE) * 3), start * 3);
    stageAttributeSlice(dstPosAttr, start * 3, CHUNK_SIZE * 3);

    dstMetaAttr.array.set(srcMeta.subarray(start * 4, (start + CHUNK_SIZE) * 4), start * 4);
    stageAttributeSlice(dstMetaAttr, start * 4, CHUNK_SIZE * 4);

    this._stageFrame++;
    if (this._stageFrame >= STAGE_FRAMES) {
      this._stageActive = false;
    }
  }

  _flushStagedUpload() {
    while (this._stageActive) {
      this._stepStagedUpload();
    }
  }

  // ---- Public API (100% compatible with src/main.js) ----

  setScrollProgress(p) {
    this._scrollTarget = clamp(Number(p) || 0, 0, 1);
  }

  setPointer(nx, ny) {
    const x = clamp(Number(nx) || 0, -1, 1);
    const y = clamp(Number(ny) || 0, -1, 1);
    this._pointerTarget.set(x, y);
    this._pointerActive = 1.0;

    this._rayNdc.set(x, y);
    this._raycaster.setFromCamera(this._rayNdc, this.camera);
    const ray = this._raycaster.ray;

    if (ray.intersectPlane(this._focalPlane, this._rayHitScratch)) {
      this._mouseWorldPos.copy(this._rayHitScratch);
    }

    if (ray.intersectPlane(this._waterPlane, this._waterHitScratch)) {
      const wx = this._waterHitScratch.x;
      const wz = this._waterHitScratch.z;
      const rdx = wx - this._lastRipplePos.x;
      const rdz = wz - this._lastRipplePos.y;
      if (rdx * rdx + rdz * rdz > 1.8 && Math.abs(wx) < 32 && Math.abs(wz) < 32) {
        this._rippleUniforms[this._rippleCursor].set(wx, wz, this._elapsedTime);
        this._rippleCursor = (this._rippleCursor + 1) % RIPPLE_SLOTS;
        this._lastRipplePos.set(wx, wz);
      }
    }
  }

  setFormation(_idx) {
    // Advance smoothly through all 7 autonomous formations regardless of main.js % 4 cadence
    if (this._isMorphing) {
      this._swapAndBeginStagedLoad();
    }
    this._flushStagedUpload();
    this._morphProgress = 0.0;
    this._isMorphing = true;
  }

  setBlueprintMode(_isBlueprint) {
    // Blueprint grid mode intentionally disabled for seamless obsidian-sapphire studio backdrop
    this._sharedUniforms.uBlueprint.value = 0.0;
  }

  setParams({ rippleStrength } = {}) {
    if (typeof rippleStrength === 'number' && Number.isFinite(rippleStrength)) {
      this._waterMat.uniforms.uRippleStrength.value = clamp(rippleStrength, 0.2, 2.5);
    }
  }

  triggerPulse() {
    this._pulseActive = true;
    this._pulseElapsed = 0.0;
  }

  resize() {
    if (this._disposed) return;
    const width = this.container?.clientWidth || window.innerWidth || 1;
    const height = this.container?.clientHeight || window.innerHeight || 1;
    this._currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer.setPixelRatio(this._currentDpr);
    this.renderer.setSize(width, height);

    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this._sharedUniforms.uPixelRatio.value = this._currentDpr;
    this._starUniforms.uPixelRatio.value = this._currentDpr;
    this._skyUniforms.uAspect.value = aspect;
  }

  render(rawDt) {
    if (this._disposed || this._contextLost) return;

    const dt =
      typeof rawDt === 'number' && Number.isFinite(rawDt)
        ? clamp(rawDt, 0.0001, 0.05)
        : Math.min(0.05, Math.max(0.0001, this._clock.getDelta()));

    this._elapsedTime += dt;

    // Adaptive DPR safeguard for lower-end GPUs
    this._dtAccum += dt;
    this._fpsSamples++;
    if (this._fpsSamples === 90) {
      if (this._dtAccum / 90 > 0.024 && this._currentDpr > 1.0) {
        this._currentDpr = 1.0;
        this.renderer.setPixelRatio(this._currentDpr);
        this._sharedUniforms.uPixelRatio.value = this._currentDpr;
        this._starUniforms.uPixelRatio.value = this._currentDpr;
      }
      this._fpsSamples = 0;
      this._dtAccum = 0;
    }

    // 1. Staged 6-frame ping-pong GPU upload (31,000 particles/frame)
    this._stepStagedUpload();

    // 2. 7-Formation morph progression
    if (this._isMorphing) {
      this._morphProgress = Math.min(1.0, this._morphProgress + dt / MORPH_DURATION);
      if (this._morphProgress >= 1.0) {
        this._isMorphing = false;
        this._morphProgress = 0.0;
        this._swapAndBeginStagedLoad();
      }
    }
    const morphT = this._isMorphing ? this._morphProgress : 0.0;
    this._sharedUniforms.uMorph.value = morphT;

    const palSmooth = morphT * morphT * (3.0 - 2.0 * morphT);
    const width = this.container?.clientWidth || window.innerWidth || 1280;
    const narrowScale = width < 1280 ? 0.90 : 1.0;
    this._sharedUniforms.uDensityAtten.value =
      (DENSITY_ATTENS[this._fromId] +
        (DENSITY_ATTENS[this._toId] - DENSITY_ATTENS[this._fromId]) * palSmooth) *
      narrowScale;

    // 3. Soft radial breathing pulse
    let pulse = 0.0;
    if (this._pulseActive) {
      this._pulseElapsed += dt;
      const pp = Math.min(1.0, this._pulseElapsed / 2.8);
      pulse = Math.pow(Math.sin(pp * Math.PI), 1.65) * 0.68;
      if (pp >= 1.0) {
        this._pulseActive = false;
        pulse = 0.0;
      }
    }

    // 4. Pointer damping & exact original FRONTIER 4-stage camera orbit
    const pAlpha = 1.0 - Math.exp(-6.5 * dt);
    this._pointerSmooth.lerp(this._pointerTarget, pAlpha);
    this._pointerActive = Math.max(0.0, this._pointerActive - dt * 0.25);

    this._scrollSmooth += (this._scrollTarget - this._scrollSmooth) * (1.0 - Math.exp(-5.0 * dt));
    const pts = this._cameraPoints;
    const scaledCam = this._scrollSmooth * (pts.length - 1);
    const ci0 = Math.min(pts.length - 2, Math.floor(scaledCam));
    const ci1 = ci0 + 1;
    const localT = scaledCam - ci0;
    const smoothT = localT * localT * (3.0 - 2.0 * localT);
    this._tmpCamPos.lerpVectors(pts[ci0].pos, pts[ci1].pos, smoothT);
    this._tmpLookAt.lerpVectors(pts[ci0].look, pts[ci1].look, smoothT);

    const driftX = Math.sin(this._elapsedTime * 0.28) * 0.55 + this._pointerSmooth.x * 1.15;
    const driftY = Math.cos(this._elapsedTime * 0.21) * 0.22 + this._pointerSmooth.y * 0.65;

    this.camera.position.set(
      this._tmpCamPos.x + driftX,
      this._tmpCamPos.y + driftY,
      this._tmpCamPos.z
    );
    this.camera.lookAt(this._tmpLookAt);
    this.camera.updateMatrixWorld();

    // 5. Sync shader uniforms
    this._skyUniforms.uCamRight.value.setFromMatrixColumn(this.camera.matrixWorld, 0);
    this._skyUniforms.uCamUp.value.setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.camera.getWorldDirection(this._skyUniforms.uCamFwd.value);
    this._skyUniforms.uMouse.value.copy(this._pointerSmooth);
    this._skyUniforms.uTime.value = this._elapsedTime;

    this._starUniforms.uTime.value = this._elapsedTime;
    this._starUniforms.uMouse.value.copy(this._pointerSmooth);

    this._sharedUniforms.uTime.value = this._elapsedTime;
    this._sharedUniforms.uPulse.value = pulse;
    this._sharedUniforms.uPointerActive.value = this._pointerActive;

    this._waterMat.uniforms.uTime.value = this._elapsedTime;
    this._waterMat.uniforms.uPulse.value = pulse;
    this._waterMat.uniforms.uCamPos.value.copy(this.camera.position);

    for (let m = 0; m < this._mistMaterials.length; m++) {
      this._mistMaterials[m].uniforms.uTime.value = this._elapsedTime;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }

    const domEl = this.renderer?.domElement;
    if (domEl) {
      domEl.removeEventListener('webglcontextlost', this._handleContextLost, false);
      domEl.removeEventListener('webglcontextrestored', this._handleContextRestored, false);
    }

    for (let i = 0; i < this._geometries.length; i++) {
      this._geometries[i].dispose();
    }
    for (let i = 0; i < this._materials.length; i++) {
      this._materials[i].dispose();
    }

    this.renderer.dispose();
    if (domEl && domEl.parentNode) {
      domEl.parentNode.removeChild(domEl);
    }
  }
}

export default AetherScene;
