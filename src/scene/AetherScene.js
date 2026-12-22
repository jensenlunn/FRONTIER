import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const PARTICLE_COUNT = 28000;
const RIPPLE_SLOTS = 6;

const SIMPLEX_3D_GLSL = /* glsl */ `
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

// Periodic Full-Sky Liquid-Silk Antarctic Aurora (Aurora Australis)
// 100% C-infinity rotated harmonic fluid waves + isotropic 3D Simplex (ZERO Cartesian grid/value noise, ZERO blocks)
// Continuously migrating diagonal/arching celestial ribbons (never fixed horizontally)
const AURORA_VERT = /* glsl */ `
varying vec3 vWorldDir;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDir = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const AURORA_FRAG = /* glsl */ `
${SIMPLEX_3D_GLSL}

uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
uniform float uAuroraOverride; // < 0.0 = autonomous 32s cycle, >= 0.0 = manual override (0..1)

varying vec3 vWorldDir;

float smootherstep(float e0, float e1, float x) {
  float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Pure C-infinity water-ripple-smooth rotated wave FBM (zero grid cells, zero sharp creases, 60fps fast)
float liquidWave(vec2 p, float t) {
  float v = 0.0;
  float amp = 0.52;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    vec2 q = p + vec2(sin(p.y * 1.15 + t * 0.24), cos(p.x * 1.10 - t * 0.21)) * 0.45;
    v += amp * (sin(q.x * 1.55 + t * 0.18) * cos(q.y * 1.35 - t * 0.14));
    p = m * p * 1.58 + vec2(2.3, -1.7);
    amp *= 0.50;
  }
  return v; // smooth continuous range approx [-1, 1]
}

// Authentic Antarctic Aurora (Aurora Australis) vertical altitude emission ramp
vec3 auroraPalette(float alt, float hueShift, float surge) {
  vec3 cFringe  = vec3(0.76, 0.24, 0.66); // ~95 km N2 soft magenta-violet lower whisper
  vec3 cEmerald = vec3(0.08, 0.96, 0.62); // ~110 km O 557.7 nm luminous polar emerald
  vec3 cTeal    = vec3(0.07, 0.74, 0.92); // mid-curtain glacial cyan-teal
  vec3 cIndigo  = vec3(0.34, 0.26, 0.88); // upper polar sapphire-indigo
  vec3 cCrown   = vec3(0.60, 0.20, 0.62); // high-altitude O 630.0 nm soft plum veil

  vec3 coreCol  = mix(cEmerald, cTeal, clamp(0.18 + hueShift * 0.48, 0.0, 0.72));
  vec3 upperCol = mix(cIndigo, cCrown, smootherstep(0.46, 0.96, alt + hueShift * 0.18));

  vec3 col = mix(cFringe, coreCol, smootherstep(0.0, 0.16, alt));
  col = mix(coreCol, col, clamp(surge * 0.62, 0.0, 0.70) * (1.0 - smootherstep(0.0, 0.18, alt)));
  col = mix(col, cTeal, smootherstep(0.22, 0.50, alt));
  col = mix(col, upperCol, smootherstep(0.44, 0.86, alt));
  return col;
}

// Evaluates one sweeping, unfixed, liquid-silk aurora sheet in curved sky-plane space
float evalSilkRibbon(
  vec2 p,
  float t,
  float seed,
  float spineOffset,
  float width,
  float altFrac,
  float macroWarp
) {
  // Fluid C-infinity wave spine bending organically across the sky (no horizontal lock)
  float w1 = liquidWave(p * 0.46 + vec2(seed, -seed * 0.6), t * 0.85);
  float spine =
    sin(p.x * 0.78 - t * 0.16 + seed) * 0.48 +
    cos(p.x * 1.38 + t * 0.11 - seed * 1.4) * 0.22 +
    w1 * 0.58 +
    macroWarp * 0.42;

  float d = (p.y - spineOffset) - spine;

  // Water-ripple-smooth asymmetric silk curtain: luminous lower silk fold + dreamy feathery upper veil
  float wCore = d < 0.0 ? width * 0.42 : width * (1.15 + altFrac * 0.78);
  float wHalo = width * (2.25 + altFrac * 0.95);
  float coreFold = exp(-(d * d) / max(wCore * wCore, 0.012));
  float softHalo = exp(-(d * d) / max(wHalo * wHalo, 0.040));
  float body = coreFold * 1.28 + softHalo * 0.36;

  // Silky velvety light pleats (100% pure C-infinity wave interference, zero grid blocks)
  float silk = 0.5 + 0.5 * sin(p.x * 4.2 + w1 * 3.2 - t * 0.56 + seed)
                         * cos(p.x * 2.15 - p.y * 0.55 + t * 0.36 + macroWarp * 2.1);
  float fine = 0.5 + 0.5 * sin(p.x * 9.5 - t * 0.82 + w1 * 4.2 + altFrac * 0.75);
  float pleats = pow(clamp(silk * 0.64 + fine * 0.36, 0.0, 1.0), 1.45);
  float textureMod = mix(0.28, 1.52, pleats);

  return body * textureMod;
}

void main() {
  vec3 rd = normalize(vWorldDir);
  if (rd.y <= 0.001) discard;

  // Cleanly fade out in Blueprint mode
  float realityVis = smootherstep(0.18, 0.95, uMaterialize);
  if (realityVis < 0.002) discard;

  // 32.0s substorm-inspired periodic breathing cycle:
  // 0..5.5s calm dark starry sky -> 5.5..12.2s silky diagonal unfurl -> 12.2..22.5s living peak -> 22.5..32.0s dissolve
  // Offset +4.5s so the first gentle emergence begins ~1s after landing
  float masterT   = uTime + 4.5;
  float cycleLen  = 32.0;
  float cycleTime = mod(masterT, cycleLen);
  float cycleIdx  = floor(masterT / cycleLen);
  float tau       = cycleTime / cycleLen;

  // 4 distinct full-sky migration choreographies (swapped invisibly during the dark rest phase)
  float mode = mod(cycleIdx, 4.0);
  float rollBase  = (mode < 0.5) ?  0.44 : (mode < 1.5) ? -0.48 : (mode < 2.5) ?  0.20 : -0.34;
  float pitchBase = (mode < 0.5) ?  0.16 : (mode < 1.5) ?  0.22 : (mode < 2.5) ?  0.30 :  0.14;
  float yawBase   = (mode < 0.5) ? -0.25 : (mode < 1.5) ?  0.32 : (mode < 2.5) ?  0.05 : -0.40;
  vec2  driftVel  = (mode < 0.5) ? vec2( 0.68,  0.34)
                  : (mode < 1.5) ? vec2(-0.72,  0.30)
                  : (mode < 2.5) ? vec2( 0.42, -0.44)
                  :                vec2(-0.55,  0.40);

  // Continuous dynamic tilt & orbital drift so the aurora NEVER freezes into a flat horizontal bar
  vec3 rdTilted = rd;
  rdTilted.xy = rot2(rollBase + 0.14 * sin(uTime * 0.08 + cycleIdx)) * rdTilted.xy;
  rdTilted.yz = rot2(pitchBase + 0.08 * cos(uTime * 0.06 + cycleIdx * 1.7)) * rdTilted.yz;
  rdTilted.xz = rot2(yawBase + (tau - 0.5) * 0.36) * rdTilted.xz;

  // Diagonal spatial unfurl coordinate (sweeps obliquely across the sky, not flat left-to-right)
  float diagU = clamp(0.5 + rdTilted.x * 0.55 + rdTilted.y * 0.30, 0.0, 1.0);

  float envCore;
  float envVeil;
  if (uAuroraOverride >= 0.0) {
    envCore = clamp(uAuroraOverride, 0.0, 1.0);
    envVeil = clamp(uAuroraOverride, 0.0, 1.0);
  } else {
    float dirFlip = mod(cycleIdx, 2.0) < 0.5 ? diagU : (1.0 - diagU);
    float sweepDelay = dirFlip * 3.2;

    float riseCore = smootherstep(5.5 + sweepDelay * 0.72, 11.6 + sweepDelay * 0.72, cycleTime);
    float fallCore = 1.0 - smootherstep(21.6 + sweepDelay * 0.52, 28.6 + sweepDelay * 0.52, cycleTime);
    envCore = riseCore * fallCore;

    float riseVeil = smootherstep(6.7 + sweepDelay * 0.72, 13.0 + sweepDelay * 0.72, cycleTime);
    float fallVeil = 1.0 - smootherstep(20.6 + sweepDelay * 0.52, 27.6 + sweepDelay * 0.52, cycleTime);
    envVeil = riseVeil * fallVeil;

    float breath = 0.88 + 0.12 * sin(uTime * 0.44 + cycleIdx * 2.1) * (0.62 + 0.38 * sin(uTime * 0.17));
    envCore *= breath;
    envVeil *= breath;
  }

  if (max(envCore, envVeil) < 0.002) discard;

  // Curved parabolic sky-dome projection: breaks flat horizon line & arches smoothly overhead
  float denom = max(0.36, rdTilted.y * 1.32 + 0.54 + 0.16 * dot(rdTilted.xz, rdTilted.xz));
  vec2 baseSkyP = rdTilted.xz / denom;

  // Continuous anchor migration across the full upper sky over the 32s cycle
  vec2 anchorDrift = driftVel * (tau - 0.5) * 1.15;
  float cycleSeed = mod(cycleIdx * 1.6180339, 10.0) * 3.14159;
  float t = uTime + cycleSeed * 0.4;

  // Single isotropic 3D Simplex macro-field per pixel for organic non-repeating curvature & starry openings
  float macroWarp = snoise(vec3(baseSkyP * 0.55 - anchorDrift * 0.3, t * 0.045 + cycleSeed));
  float skyPocket = smootherstep(-0.52, 0.38, snoise(vec3(baseSkyP * 0.42 + vec2(t * 0.03, -t * 0.02), cycleSeed + 4.7)));
  float surge     = smootherstep(-0.35, 0.65, snoise(vec3(baseSkyP * 0.62 - vec2(t * 0.11, 0.0), cycleSeed + 8.3)));

  // 5 smooth volumetric altitude slices (pure C-infinity silk curtains rising toward magnetic zenith)
  vec3 acc = vec3(0.0);
  const int SLICES = 5;
  for (int i = 0; i < SLICES; i++) {
    float fi = float(i) / float(SLICES - 1); // 0.0 (bright lower silk rim) -> 1.0 (tall feathery upper veil)

    float altScale = 1.0 + fi * 0.42;
    vec2 p = baseSkyP * altScale - anchorDrift + vec2(fi * 0.12, -fi * 0.24);

    // 3 asymmetric sweeping diagonal silk ribbons spanning upper-left, overhead zenith, and upper-right sky
    float r1 = evalSilkRibbon(p, t * 0.92, 1.3 + cycleSeed, -0.82, 0.24, fi, macroWarp) * 0.95;
    float r2 = evalSilkRibbon(rot2(0.38) * p, t * 0.74, 4.7 + cycleSeed, -0.18, 0.30, fi, macroWarp) * 0.78;
    float r3 = evalSilkRibbon(rot2(-0.32) * p, t * 0.60, 8.2 + cycleSeed, -1.36, 0.34, fi, macroWarp) * 0.62;

    float density = (r1 + r2 + r3) * (0.28 + 0.72 * skyPocket);

    float altWeight = exp(-fi * 1.35) * (0.64 + 0.85 * exp(-pow((fi - 0.14) / 0.20, 2.0)));
    float sliceEnv  = mix(envCore, envVeil, smootherstep(0.14, 0.72, fi));
    vec3 sliceCol   = auroraPalette(fi, 0.28 * sin(p.x * 0.62 + t * 0.09 + cycleSeed), surge);

    acc += sliceCol * density * altWeight * sliceEnv * (0.80 + 0.46 * surge);
  }

  acc *= 0.66;

  // Soft horizon clearance (never forms a hard horizontal wall above the obsidian water) & zenith feathering
  float horizonFade = smootherstep(0.015, 0.15, rd.y);
  float zenithFade  = 1.0 - smootherstep(0.68, 0.97, rd.y);

  // Subtle framing relief directly behind the central iridescent monolith so centerpiece rim light stays crisp
  vec3 monoDir = normalize(vec3(0.0, 0.09, -1.0));
  float centerRelief = mix(0.76, 1.0, smootherstep(0.08, 0.42, length(rd - monoDir)));

  float pulseWhisper = 1.0 + uPulse * 0.07;
  vec3 col = acc * horizonFade * zenithFade * centerRelief * realityVis * pulseWhisper;

  // Silky HDR roll-off keeps emerald/teal/indigo rich without blowing out the starry sky
  col = col / (vec3(1.0) + col * 0.76);

  float peak = max(col.r, max(col.g, col.b));
  if (peak < 0.002) discard;

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

// Full-resolution additive composite pass for 0.25x offscreen Aurora FBO (with 1-LSB screen-space debanding)
const AURORA_COMPOSITE_VERT = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}
`;

const AURORA_COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uAuroraTex;
varying vec2 vUv;

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec3 col = texture2D(uAuroraTex, vUv).rgb;
  float peak = max(col.r, max(col.g, col.b));
  if (peak < 0.001) discard;
  col = max(col + (ign(gl_FragCoord.xy) - 0.5) / 255.0, vec3(0.0));
  gl_FragColor = vec4(col, 1.0);
}
`;

// Low-lying water-skimming volumetric mist for atmospheric depth (zero hard geometry)
const MIST_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const MIST_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
uniform float uLayerSeed;
uniform float uLayerOpacity;
uniform sampler2D uNoiseTex;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec2 xz = vWorldPos.xz;
  float radial = length(xz);

  // Soft outer fade so mist plane edges are completely invisible
  float outerFade = 1.0 - smoothstep(22.0, 56.0, radial);
  // Gentle central clearing so the monolith's mirror reflection stays crisp
  float centerClear = smoothstep(2.2, 10.5, radial);
  // Camera proximity fade so mist never clips harshly near the lens
  float camDist = length(cameraPosition - vWorldPos);
  float nearFade = smoothstep(3.5, 11.0, camDist);

  float t = uTime * (0.042 + uLayerSeed * 0.012);
  vec2 flowA = xz * 0.068 + vec2(t, -t * 0.62) + vec2(uLayerSeed * 7.3, uLayerSeed * 4.1);
  vec2 flowB = xz * 0.115 + vec2(-t * 0.75, t * 0.48) - vec2(uLayerSeed * 3.9, uLayerSeed * 6.2);

  // 2 hardware bilinear fetches from pre-baked 256x256 tileable RG 4-octave FBM LUT
  float n1 = texture2D(uNoiseTex, flowA * 0.125).r;
  float n2 = texture2D(uNoiseTex, (flowB + n1 * 0.85) * 0.125).g;
  float wisp = smoothstep(0.32, 0.84, n1 * 0.55 + n2 * 0.45);

  // Subtle Aether core scatter & outward pulse illumination through the mist
  float coreScatter = exp(-radial * 0.085);
  float pulseWave = exp(-pow((radial - (1.0 - uPulse) * 32.0) * 0.35, 2.0)) * uPulse;

  vec3 deepMist = vec3(0.055, 0.105, 0.165);
  vec3 aetherGlow = mix(vec3(0.16, 0.58, 0.82), vec3(0.42, 0.32, 0.72), 0.5 + 0.5 * sin(uTime * 0.25 + radial * 0.12));
  vec3 col = mix(deepMist, aetherGlow, clamp(coreScatter * 0.85 + pulseWave * 0.75, 0.0, 1.0));
  col += vec3(0.22, 0.74, 0.96) * pulseWave * 0.55;

  // Fade mist away cleanly in Blueprint mode
  float realityVis = smoothstep(0.18, 0.95, uMaterialize);
  float alpha = wisp * outerFade * mix(0.28, 1.0, centerClear) * nearFade * realityVis * uLayerOpacity * (1.0 + pulseWave * 0.45);
  if (alpha < 0.003) discard;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
}
`;

// Ultra-soft ambient atmospheric light shafts descending from the zenith
const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const SHAFT_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;

varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  float edgeX = sin(vUv.x * 3.14159265);
  edgeX = pow(max(edgeX, 0.0), 2.8);
  float fadeY = smoothstep(0.0, 0.40, vUv.y) * smoothstep(1.0, 0.15, vUv.y);

  float wisps = 0.74 + 0.26 * sin(vUv.x * 9.0 + uTime * 0.30 + vUv.y * 2.5)
                     * cos(vUv.y * 6.0 - uTime * 0.20);

  float materializeGain = smoothstep(0.25, 1.0, uMaterialize);
  float intensity = edgeX * fadeY * wisps * materializeGain * (0.058 + uPulse * 0.045);

  vec3 col = mix(vec3(0.32, 0.64, 0.86), vec3(0.72, 0.90, 1.0), vUv.y);
  gl_FragColor = vec4(col, intensity);
}
`;

// Endless Obsidian Mirror Sea with realistic Aether Monolith + Particle Cloud reflections
const WATER_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform vec2 uMouse;
uniform float uRippleTime;
uniform float uRippleStrength;
uniform vec4 uRipples[${RIPPLE_SLOTS}];
uniform float uPulse;
uniform vec3 uFogColor;
uniform float uMonolithY;

varying vec3 vWorldPos;
varying vec2 vUv;

float causticLayer(vec2 p, float t) {
  vec2 a = p * 0.36 + vec2(t * 0.12, -t * 0.09);
  vec2 b = p * 0.54 + vec2(-t * 0.14, t * 0.11);
  float w1 = sin(a.x * 2.0 + sin(a.y * 1.8 + t * 0.55));
  float w2 = cos(b.y * 2.1 + cos(b.x * 1.9 - t * 0.45));
  float c = 1.0 - abs(w1 + w2) * 0.5;
  return pow(clamp(c, 0.0, 1.0), 4.6);
}

// Single-pass analytical height + gradient (dh/dx, dh/dz) replacing 3x finite-difference calls
vec3 computeRippleHeightAndGrad(vec2 xz) {
  float h = 0.0;
  vec2 grad = vec2(0.0);

  vec2 vCur = xz - uMouse;
  float dCur = length(vCur);
  float invCur = 1.0 / max(dCur, 1e-4);
  float ageCur = max(uRippleTime, 0.0);
  float envCur = exp(-dCur * 0.30) * exp(-ageCur * 1.15);
  float phCur = dCur * 5.0 - ageCur * 9.2;
  float sCur = sin(phCur);
  float cCur = cos(phCur);
  float ampCur = envCur * 0.36;
  h += sCur * ampCur;
  grad += (ampCur * (5.0 * cCur - 0.30 * sCur)) * (vCur * invCur);

  for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
      vec2 vR = xz - rp.xy;
      float d = length(vR);
      float invD = 1.0 / max(d, 1e-4);
      float u = d - age * 4.4;
      float ringEnv = exp(-0.7225 * u * u) * exp(-age * 0.85);
      float ph = u * 6.2;
      float sR = sin(ph);
      float cR = cos(ph);
      float amp = rp.w * 0.42 * ringEnv;
      h += sR * amp;
      grad += (amp * (6.2 * cR - 1.445 * u * sR)) * (vR * invD);
    }
  }

  if (uPulse > 0.001) {
    float rC = length(xz);
    float invC = 1.0 / max(rC, 1e-4);
    float uP = rC - (1.0 - uPulse) * 30.0;
    float pEnv = exp(-0.2704 * uP * uP) * uPulse;
    float phP = uP * 4.8;
    float sP = sin(phP);
    float cP = cos(phP);
    float ampP = 0.72 * pEnv;
    h += sP * ampP;
    grad += (ampP * (4.8 * cP - 0.5408 * uP * sP)) * (xz * invC);
  }

  // Calm obsidian swell
  float phX = xz.x * 0.65 + uTime * 0.55;
  float phZ = xz.y * 0.60 - uTime * 0.48;
  float phD = (xz.x - xz.y) * 1.15 + uTime * 0.85;
  float sX = sin(phX), cX = cos(phX);
  float sZ = sin(phZ), cZ = cos(phZ);
  float sD = sin(phD), cD = cos(phD);
  h += (sX * cZ) * 0.024 + sD * 0.010;
  grad.x += cX * cZ * 0.0156 + cD * 0.0115;
  grad.y += -sX * sZ * 0.0144 - cD * 0.0115;

  return vec3(h, grad) * uRippleStrength;
}

vec3 opticalSpectrum(float t) {
  vec3 cyan   = vec3(0.16, 0.88, 1.00);
  vec3 amber  = vec3(1.00, 0.66, 0.24);
  vec3 violet = vec3(0.64, 0.30, 1.00);
  float phase = fract(t);
  if (phase < 0.3333) return mix(cyan, amber, smoothstep(0.0, 0.3333, phase));
  if (phase < 0.6666) return mix(amber, violet, smoothstep(0.3333, 0.6666, phase));
  return mix(violet, cyan, smoothstep(0.6666, 1.0, phase));
}

void main() {
  vec2 xz = vWorldPos.xz;
  vec3 hg = computeRippleHeightAndGrad(xz);
  float hC = hg.x;

  // Matches (hC - hX) * 2.4 with eps = 0.08 -> -dh/dx * 0.192
  vec3 N = normalize(vec3(-hg.y * 0.192, 1.0, -hg.z * 0.192));
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 R = reflect(-V, N);

  float NdotV = max(dot(N, V), 0.0);
  float fresnel = 0.035 + 0.965 * pow(1.0 - NdotV, 4.4);

  // Obsidian deep water + restrained cool-slate horizon sky gradient
  vec3 deepWater = vec3(0.008, 0.013, 0.021);
  float horizonBand = pow(1.0 - clamp(R.y, 0.0, 1.0), 4.5);
  vec3 reflectSky = mix(vec3(0.025, 0.055, 0.095), vec3(0.11, 0.22, 0.33), horizonBand);

  // 1. Physically-guided specular reflection of the floating Aether Monolith
  vec3 monoCenter = vec3(0.0, uMonolithY, 0.0);
  vec3 toMono = monoCenter - vWorldPos;
  float proj = max(dot(toMono, R), 0.0);
  vec3 closestPt = vWorldPos + R * proj;
  float rayDistToMono = length(closestPt - monoCenter);

  // Crisp iridescent core reflection + soft bloom halo stretched along ripples
  float monoCoreRefl = exp(-pow(rayDistToMono / 1.85, 2.0));
  float monoHaloRefl = exp(-pow(rayDistToMono / 4.4, 2.0));
  float phase = rayDistToMono * 0.35 + uTime * 0.12 + length(N.xz) * 1.4;
  vec3 monoIrid = opticalSpectrum(phase);
  vec3 monoReflection =
    monoIrid * monoCoreRefl * (0.68 + uPulse * 0.75) +
    mix(vec3(0.18, 0.74, 0.96), vec3(0.58, 0.38, 0.92), 0.5 + 0.5 * sin(uTime * 0.45 + length(xz) * 0.15)) * monoHaloRefl * (0.32 + uPulse * 0.45);

  // 2. Soft wide-field reflection of the hovering 28K Aether particle swarm
  vec2 swarmReflPos = xz + N.xz * 3.6;
  float rSwarm = length(swarmReflPos);
  float swarmShimmer = 0.75 + 0.25 * sin(swarmReflPos.x * 0.55 + uTime * 0.7) * cos(swarmReflPos.y * 0.55 - uTime * 0.6);
  float swarmHalo = exp(-rSwarm * rSwarm * 0.0085) * swarmShimmer;
  vec3 swarmCol = mix(vec3(0.16, 0.68, 0.92), vec3(0.68, 0.42, 0.88), 0.5 + 0.5 * sin(uTime * 0.3 + rSwarm * 0.22));
  vec3 particleCloudRefl = swarmCol * swarmHalo * (0.20 + uPulse * 0.28);

  reflectSky += monoReflection + particleCloudRefl;

  // Restrained, silky underwater caustics concentrated beneath the Aether field
  float caust = causticLayer(xz + N.xz * 1.35, uTime) * 0.65 + causticLayer(xz * 1.4 - N.xz, -uTime * 0.75) * 0.35;
  float radialPool = exp(-dot(xz, xz) * 0.0045);
  vec3 causticCol = vec3(0.20, 0.74, 0.94) * caust * (0.09 + 0.22 * radialPool + abs(hC) * 0.48);

  // Crisp zenith specular glint on ripple crests
  vec3 keyDir = normalize(vec3(0.50, 0.74, 0.44));
  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), 130.0) * 0.75;

  vec3 waterColor = mix(deepWater, reflectSky, fresnel) + causticCol + vec3(0.68, 0.91, 1.0) * spec;

  // Clean architectural Blueprint drafting grid (only visible in Blueprint mode)
  vec2 gridUv = abs(fract(xz * 0.5 - 0.5) - 0.5) / 0.028;
  float gridLine = 1.0 - min(min(gridUv.x, gridUv.y), 1.0);
  vec2 majorUv = abs(fract(xz * 0.125 - 0.5) - 0.5) / 0.012;
  float majorLine = 1.0 - min(min(majorUv.x, majorUv.y), 1.0);
  float grid = max(gridLine * 0.26, majorLine * 0.68);

  float blueprintAmt = 1.0 - smoothstep(0.0, 0.92, uMaterialize);
  vec3 blueprintCol = vec3(0.016, 0.042, 0.072) + vec3(0.20, 0.86, 1.0) * grid * 0.62;
  waterColor = mix(waterColor, blueprintCol + causticCol * 0.28, blueprintAmt);

  // Endless horizon atmospheric blend
  float dist = length(cameraPosition - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(dist * 0.0185, 2.0));
  vec3 horizonFog = mix(uFogColor, vec3(0.032, 0.062, 0.096), horizonBand * 0.55 * smoothstep(0.2, 1.0, uMaterialize));
  waterColor = mix(waterColor, horizonFog, clamp(fogFactor, 0.0, 0.99));

  gl_FragColor = vec4(waterColor, 1.0);
}
`;

const MONOLITH_VERT = /* glsl */ `
${SIMPLEX_3D_GLSL}

uniform float uTime;
uniform float uTurbulence;
uniform float uPulse;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vDisp;

float evalDisplacement(vec3 p) {
  float t = uTime * 0.42;
  float n1 = snoise(p * 1.15 + vec3(t, -t * 0.7, t * 0.5));
  float n2 = snoise(p * 2.35 - vec3(t * 0.8, t * 1.1, -t * 0.6)) * 0.42;
  float amp = (0.16 + 0.24 * uTurbulence) + uPulse * 0.14;
  return (n1 + n2) * amp;
}

void main() {
  vec3 basePos = position;
  vec3 baseNorm = normalize(normal);

  vec3 refUp = abs(baseNorm.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangent = normalize(cross(refUp, baseNorm));
  vec3 bitangent = cross(baseNorm, tangent);

  float eps = 0.025;
  float d0 = evalDisplacement(basePos);
  float dT = evalDisplacement(basePos + tangent * eps);
  float dB = evalDisplacement(basePos + bitangent * eps);

  vec3 displaced = basePos + baseNorm * d0;
  vec3 pT = (basePos + tangent * eps) + baseNorm * dT;
  vec3 pB = (basePos + bitangent * eps) + baseNorm * dB;
  vec3 displacedNormal = normalize(cross(pT - displaced, pB - displaced));
  if (dot(displacedNormal, baseNorm) < 0.0) displacedNormal = -displacedNormal;

  vDisp = d0;
  vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * displacedNormal);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const MONOLITH_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uIridescence;
uniform float uPulse;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vDisp;

vec3 opticalSpectrum(float t) {
  vec3 cyan   = vec3(0.16, 0.88, 1.00);
  vec3 amber  = vec3(1.00, 0.66, 0.24);
  vec3 violet = vec3(0.64, 0.30, 1.00);

  float phase = fract(t);
  if (phase < 0.3333) {
    return mix(cyan, amber, smoothstep(0.0, 0.3333, phase));
  } else if (phase < 0.6666) {
    return mix(amber, violet, smoothstep(0.3333, 0.6666, phase));
  }
  return mix(violet, cyan, smoothstep(0.6666, 1.0, phase));
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);

  float fresnel = pow(1.0 - NdotV, 2.8);
  float rimSharp = pow(1.0 - NdotV, 5.2);

  float filmPhase = (1.0 - NdotV) * 1.15 + vDisp * 1.45 + uTime * 0.08;
  vec3 iridR = opticalSpectrum(filmPhase - 0.045);
  vec3 iridG = opticalSpectrum(filmPhase);
  vec3 iridB = opticalSpectrum(filmPhase + 0.045);
  vec3 iridescence = vec3(iridR.r, iridG.g, iridB.b);

  vec3 glassCore = mix(vec3(0.03, 0.06, 0.11), vec3(0.08, 0.15, 0.24), smoothstep(-0.25, 0.35, vDisp));

  vec3 keyDir = normalize(vec3(0.55, 0.70, 0.46));
  vec3 fillDir = normalize(vec3(-0.62, 0.30, 0.72));
  vec3 rimDir = normalize(vec3(0.15, 0.45, -0.88));

  vec3 H1 = normalize(keyDir + V);
  vec3 H2 = normalize(fillDir + V);
  vec3 H3 = normalize(rimDir + V);

  float specBroad = pow(max(dot(N, H1), 0.0), 32.0) * 0.45;
  float specSharp = pow(max(dot(N, H1), 0.0), 180.0) * 1.35;
  float specFill  = pow(max(dot(N, H2), 0.0), 64.0) * 0.42;
  float specRim   = pow(max(dot(N, H3), 0.0), 90.0) * 0.65;

  vec3 color = glassCore;
  color += iridescence * (0.28 + fresnel * 1.25) * uIridescence;
  color += vec3(0.90, 0.96, 1.00) * (specBroad + specSharp);
  color += vec3(0.42, 0.82, 1.00) * specFill;
  color += iridescence * (specRim + rimSharp * 0.95);
  color += iridescence * uPulse * 0.95;

  float bpAmt = 1.0 - smoothstep(0.0, 0.85, uMaterialize);
  float scan = smoothstep(0.75, 0.98, abs(sin(vWorldPos.y * 18.0 - uTime * 3.0)));
  vec3 bpColor = vec3(0.03, 0.12, 0.18) + vec3(0.24, 0.92, 1.0) * (fresnel * 1.4 + scan * 0.55);
  color = mix(color, bpColor, bpAmt);

  gl_FragColor = vec4(color, 1.0);
}
`;

const PARTICLE_VERT = /* glsl */ `
attribute vec3 aPos0;
attribute vec3 aPos1;
attribute vec3 aPos2;
attribute vec3 aPos3;
attribute vec3 aRandom;

uniform float uTime;
uniform float uFromIdx;
uniform float uToIdx;
uniform float uMorph;
uniform float uMaterialize;
uniform float uPixelRatio;
uniform float uPulse;
uniform vec3 uMouseWorld;
uniform float uPointerActive;

varying float vColorPhase;
varying float vAlpha;

vec3 pickFormation(float idx) {
  if (idx < 0.5) return aPos0;
  if (idx < 1.5) return aPos1;
  if (idx < 2.5) return aPos2;
  return aPos3;
}

void main() {
  vec3 pTo = pickFormation(uToIdx);
  vec3 pos = pTo;
  float swirlEnv = 0.0;
  float swirlSoft = 0.0;

  // Uniform branch (zero warp divergence): skip morph/swirl math when settled
  if (uMorph < 0.9999) {
    vec3 pFrom = pickFormation(uFromIdx);
    // Staggered per-particle phase + quintic smootherstep for liquid murmuration
    float pDelay = aRandom.x * 0.26;
    float uLocal = clamp((uMorph - pDelay) / (1.0 - 0.26), 0.0, 1.0);
    float t = uLocal * uLocal * uLocal * (uLocal * (uLocal * 6.0 - 15.0) + 10.0);
    pos = mix(pFrom, pTo, t);

    swirlEnv = sin(t * 3.14159265);
    swirlSoft = swirlEnv * swirlEnv;
    float angle = swirlSoft * (0.95 + aRandom.x * 0.75);
    float ca = cos(angle);
    float sa = sin(angle);
    pos.xz = mat2(ca, -sa, sa, ca) * pos.xz;
  }

  vec3 curlOffset = vec3(
    sin(pos.y * 0.65 + uTime * 1.05 + aRandom.x * 6.2831),
    cos(pos.z * 0.65 - uTime * 0.90 + aRandom.y * 6.2831),
    sin(pos.x * 0.65 + uTime * 0.95 + aRandom.z * 6.2831)
  );
  pos += curlOffset * (swirlSoft * 0.78 + 0.11);
  pos.y += sin(uTime * 0.62 + aRandom.x * 6.2831) * 0.10;

  if (uPulse > 0.001) {
    float pLen = length(pos);
    vec3 pDir = pLen > 0.001 ? pos / pLen : vec3(0.0, 1.0, 0.0);
    pos += pDir * uPulse * (0.52 + aRandom.y * 0.42);
  }

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);

  if (uPointerActive > 0.01) {
    vec3 delta = worldPos.xyz - uMouseWorld;
    float dist = length(delta);
    float radius = 4.8;
    if (dist < radius && dist > 0.001) {
      float force = pow(1.0 - dist / radius, 2.0) * 2.15 * uPointerActive;
      worldPos.xyz += (delta / dist) * force;
    }
  }

  vec4 mvPosition = viewMatrix * worldPos;
  gl_Position = projectionMatrix * mvPosition;

  float depth = max(-mvPosition.z, 0.5);
  float baseSize = mix(1.35, 3.25, aRandom.y) * (1.0 + swirlEnv * 0.35 + uPulse * 0.45);
  gl_PointSize = clamp((baseSize * uPixelRatio * 19.5) / depth, 1.0, 15.0);

  vColorPhase = fract(aRandom.z + uTime * 0.035 + swirlEnv * 0.25);
  vAlpha = mix(0.42, 0.94, aRandom.y) * mix(0.85, 1.0, uMaterialize);
}
`;

const PARTICLE_FRAG = /* glsl */ `
uniform float uMaterialize;
uniform float uPulse;

varying float vColorPhase;
varying float vAlpha;

void main() {
  vec2 cxy = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(cxy, cxy);
  if (r2 > 1.0) discard;

  float softCore = exp(-r2 * 3.8);
  vec3 cyan   = vec3(0.22, 0.88, 1.00);
  vec3 amber  = vec3(1.00, 0.68, 0.30);
  vec3 violet = vec3(0.62, 0.38, 1.00);

  vec3 col = vColorPhase < 0.5
    ? mix(cyan, amber, vColorPhase * 2.0)
    : mix(amber, violet, (vColorPhase - 0.5) * 2.0);

  col = mix(cyan, col, smoothstep(0.0, 0.85, uMaterialize));
  col += vec3(0.35, 0.75, 1.0) * uPulse * 0.45;

  gl_FragColor = vec4(col, softCore * vAlpha);
}
`;

export class AetherScene {
  constructor(container) {
    if (!container) {
      throw new Error('AetherScene requires a valid DOM container element.');
    }

    this.container = container;
    this._disposed = false;
    this._rafId = null;

    this._clock = new THREE.Clock();
    this._elapsed = 0;
    this._fpsFrames = 0;
    this._fpsAccumulator = 0;
    this._fps = 60;

    this._materialize = 0.0;
    this._materializeFrom = 0.0;
    this._materializeTarget = 1.0;
    this._materializeProgress = 0.0;
    this._materializeDuration = 3.4;

    this._params = {
      turbulence: 0.48,
      iridescence: 1.0,
      rippleStrength: 1.0,
    };

    this._pulse = 0.0;
    this._pulseActive = false;
    this._pulseElapsed = 0.0;
    this._pulseDuration = 2.8;

    this._pointerTarget = new THREE.Vector2(0, 0);
    this._pointerSmooth = new THREE.Vector2(0, 0);
    this._pointerActive = 0.0;

    this._raycaster = new THREE.Raycaster();
    this._waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 3.2);
    this._focalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._mouseWaterPos = new THREE.Vector3(0, -3.2, 0);
    this._lastRipplePos = new THREE.Vector2(999, 999);
    this._mouseWorldPos = new THREE.Vector3(0, 1.4, 0);
    this._rippleTime = 10.0;
    this._rippleCursor = 0;
    this._ripples = Array.from(
      { length: RIPPLE_SLOTS },
      () => new THREE.Vector4(0, 0, -100, 0)
    );

    this._fromFormation = 0;
    this._toFormation = 0;
    this._morphProgress = 1.0;
    this._morphDuration = 3.6;

    this._scrollTarget = 0.0;
    this._scrollSmooth = 0.0;
    this._cameraPoints = [
      { pos: new THREE.Vector3(0.0, 1.9, 15.8), look: new THREE.Vector3(0.0, 1.35, 0.0) },
      { pos: new THREE.Vector3(9.4, 4.2, 8.8), look: new THREE.Vector3(0.0, 1.45, -0.5) },
      { pos: new THREE.Vector3(-5.8, 0.65, 7.2), look: new THREE.Vector3(0.0, 1.5, 0.0) },
      { pos: new THREE.Vector3(0.0, 9.6, 13.4), look: new THREE.Vector3(0.0, 0.5, -1.6) },
    ];

    this._camPosScratch = new THREE.Vector3();
    this._camLookScratch = new THREE.Vector3();
    this._rayHitScratch = new THREE.Vector3();
    this._mistMats = [];
    this._mistMeshes = [];
    this._paused = false;
    this._lastUniformMat = NaN;
    this._lastUniformPulse = NaN;
    this._lastUniformMorph = NaN;
    this._lastUniformPtr = NaN;

    this._initRenderer();
    this._initScene();
    this._buildAurora();
    this._buildWaterFloor();
    this._buildWaterMist();
    this._buildVolumetricShafts();
    this._buildMonolith();
    this._buildParticleSystem();

    this.resize();
    this._animate = this._animate.bind(this);
    this._onVisibilityChange = () => {
      if (this._disposed) return;
      if (document.hidden) {
        this._paused = true;
        if (this._rafId !== null) {
          window.cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
      } else if (this._paused) {
        this._paused = false;
        this._clock.getDelta();
        if (this._rafId === null) {
          this._rafId = window.requestAnimationFrame(this._animate);
        }
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
    if (!document.hidden) {
      this._rafId = window.requestAnimationFrame(this._animate);
    } else {
      this._paused = true;
    }
  }

  _initRenderer() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    // Disable 4x hardware MSAA on Retina displays (dpr >= 1.5) to cut resolve bandwidth 2-3x
    this.renderer = new THREE.WebGLRenderer({
      antialias: dpr < 1.5,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in this.renderer && THREE.sRGBEncoding) {
      this.renderer.outputEncoding = THREE.sRGBEncoding;
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this._fogColor = new THREE.Color(0x04070c);
    this.scene = new THREE.Scene();
    this.scene.background = this._fogColor;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
    this.camera.position.copy(this._cameraPoints[0].pos);
    this.camera.lookAt(this._cameraPoints[0].look);
  }

  // 0.25x offscreen FBO sky-dome aurora (16x fewer heavy Simplex/FBM fragments) + full-res additive composite
  _buildAurora() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rtW = Math.max(1, Math.round(width * dpr * 0.25));
    const rtH = Math.max(1, Math.round(height * dpr * 0.25));

    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const canHalfFloat = isWebGL2
      ? Boolean(
          this.renderer.extensions.get('EXT_color_buffer_float') ||
          this.renderer.extensions.get('EXT_color_buffer_half_float')
        )
      : Boolean(
          this.renderer.extensions.get('OES_texture_half_float') &&
          this.renderer.extensions.get('OES_texture_half_float_linear')
        );

    this._auroraRT = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    this._auroraScene = new THREE.Scene();
    this._auroraClearScratch = new THREE.Color();

    const auroraGeo = new THREE.SphereGeometry(165, 64, 48);
    this._auroraMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      transparent: false,
      depthTest: false,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.NoBlending,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uPulse: { value: 0 },
        uAuroraOverride: { value: -1.0 },
      },
    });

    this._auroraMesh = new THREE.Mesh(auroraGeo, this._auroraMat);
    this._auroraMesh.frustumCulled = false;
    this._auroraScene.add(this._auroraMesh);

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this._auroraQuadMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_COMPOSITE_VERT,
      fragmentShader: AURORA_COMPOSITE_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uAuroraTex: { value: this._auroraRT.texture },
      },
    });

    this._auroraQuad = new THREE.Mesh(quadGeo, this._auroraQuadMat);
    this._auroraQuad.renderOrder = -10;
    this._auroraQuad.frustumCulled = false;
    this.scene.add(this._auroraQuad);
  }

  // Pre-bake deterministic 256x256 tileable 4-octave periodic value noise into R & G channels
  _createMistNoiseTexture(size = 256) {
    const hash = (ix, iy, seed) => {
      let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const pNoise = (u, v, period, seed) => {
      const x = u * period;
      const y = v * period;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const x0 = ((ix % period) + period) % period;
      const x1 = (x0 + 1) % period;
      const y0 = ((iy % period) + period) % period;
      const y1 = (y0 + 1) % period;
      const a = hash(x0, y0, seed);
      const b = hash(x1, y0, seed);
      const c = hash(x0, y1, seed);
      const d = hash(x1, y1, seed);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
    const pFbm = (u, v, seed) => {
      let val = 0;
      let amp = 0.5;
      let period = 8;
      for (let o = 0; o < 4; o++) {
        val += amp * pNoise(u, v, period, seed + o * 17);
        period *= 2;
        amp *= 0.5;
      }
      return val;
    };
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const i = (y * size + x) * 4;
        data[i] = Math.min(255, Math.max(0, Math.round(pFbm(u, v, 11) * 255)));
        data[i + 1] = Math.min(255, Math.max(0, Math.round(pFbm(u, v, 107) * 255)));
        data[i + 2] = 0;
        data[i + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  // Stacked water-skimming volumetric mist layers for endless atmospheric perspective
  _buildWaterMist() {
    this._mistNoiseTex = this._createMistNoiseTexture(256);
    const mistGeo = new THREE.PlaneGeometry(128, 128, 1, 1);
    mistGeo.rotateX(-Math.PI / 2);

    const layers = [
      { y: -2.86, seed: 1.0, opacity: 0.24 },
      { y: -2.42, seed: 2.3, opacity: 0.18 },
      { y: -1.88, seed: 3.7, opacity: 0.12 },
    ];

    layers.forEach((cfg) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: MIST_VERT,
        fragmentShader: MIST_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        uniforms: {
          uTime: { value: 0 },
          uMaterialize: { value: 0 },
          uPulse: { value: 0 },
          uLayerSeed: { value: cfg.seed },
          uLayerOpacity: { value: cfg.opacity },
          uNoiseTex: { value: this._mistNoiseTex },
        },
      });
      this._mistMats.push(mat);

      const mesh = new THREE.Mesh(mistGeo, mat);
      mesh.position.y = cfg.y;
      this._mistMeshes.push(mesh);
      this.scene.add(mesh);
    });
  }

  _buildVolumetricShafts() {
    this._shaftMat = new THREE.ShaderMaterial({
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uPulse: { value: 0 },
      },
    });

    const shaftGeo = new THREE.PlaneGeometry(8.4, 21.0);
    const configs = [
      { x: -3.2, y: 5.8, z: -6.8, rz: -0.20, ry: 0.22 },
      { x: 2.6, y: 6.0, z: -1.8, rz: -0.16, ry: -0.24 },
      { x: -1.6, y: 5.6, z: 4.2, rz: -0.22, ry: 0.30 },
    ];

    configs.forEach((cfg) => {
      const mesh = new THREE.Mesh(shaftGeo, this._shaftMat);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.rotation.set(0, cfg.ry, cfg.rz);
      this.scene.add(mesh);
    });
  }

  _buildWaterFloor() {
    const waterGeo = new THREE.PlaneGeometry(220, 220, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);

    this._waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uRippleTime: { value: 10.0 },
        uRippleStrength: { value: this._params.rippleStrength },
        uRipples: { value: this._ripples },
        uPulse: { value: 0 },
        uFogColor: { value: this._fogColor },
        uMonolithY: { value: 1.45 },
      },
    });

    this._waterMesh = new THREE.Mesh(waterGeo, this._waterMat);
    this._waterMesh.position.y = -3.2;
    this.scene.add(this._waterMesh);
  }

  _buildMonolith() {
    // Weld duplicate vertices (2,160 -> 362 indexed vertices): 5.97x fewer vertex snoise3D calls
    const rawGeo = new THREE.IcosahedronGeometry(1.55, 5);
    rawGeo.deleteAttribute('uv');
    const geo = mergeVertices(rawGeo, 1e-4);
    rawGeo.dispose();
    this._monolithMat = new THREE.ShaderMaterial({
      vertexShader: MONOLITH_VERT,
      fragmentShader: MONOLITH_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uTurbulence: { value: this._params.turbulence },
        uIridescence: { value: this._params.iridescence },
        uPulse: { value: 0 },
      },
    });

    this._monolithMesh = new THREE.Mesh(geo, this._monolithMat);
    this._monolithMesh.position.set(0, 1.45, 0);
    this.scene.add(this._monolithMesh);
  }

  _buildParticleSystem() {
    const pos0 = new Float32Array(PARTICLE_COUNT * 3);
    const pos1 = new Float32Array(PARTICLE_COUNT * 3);
    const pos2 = new Float32Array(PARTICLE_COUNT * 3);
    const pos3 = new Float32Array(PARTICLE_COUNT * 3);
    const rnd = new Float32Array(PARTICLE_COUNT * 3);

    const coreCount = Math.floor(PARTICLE_COUNT * 0.85);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const r1 = Math.random();
      const r2 = Math.random();
      const r3 = Math.random();
      rnd[i3] = r1;
      rnd[i3 + 1] = r2;
      rnd[i3 + 2] = r3;

      if (i >= coreCount) {
        // Unbounded wide-field Aether stardust floating across the open mirror sea (R = 8.5 .. 22.0)
        const baseAng = r1 * Math.PI * 2.0;
        const baseRad = 8.5 + Math.pow(r2, 0.82) * 13.5;
        const baseY = -1.6 + r3 * 12.2;

        pos0[i3] = Math.cos(baseAng) * baseRad;
        pos0[i3 + 1] = baseY;
        pos0[i3 + 2] = Math.sin(baseAng) * baseRad;

        const ang1 = baseAng + 0.55;
        const rad1 = baseRad * 0.94;
        pos1[i3] = Math.cos(ang1) * rad1;
        pos1[i3 + 1] = -1.8 + ((r3 + 0.25) % 1.0) * 12.6;
        pos1[i3 + 2] = Math.sin(ang1) * rad1;

        const ang2 = baseAng + 1.15;
        const rad2 = 9.5 + r2 * 12.5;
        pos2[i3] = Math.cos(ang2) * rad2;
        pos2[i3 + 1] = 1.45 + (r3 - 0.5) * 7.4;
        pos2[i3 + 2] = Math.sin(ang2) * rad2;

        const ang3 = baseAng + 1.75;
        const rad3 = 9.0 + r2 * 12.5;
        pos3[i3] = Math.cos(ang3) * rad3;
        pos3[i3 + 1] = -1.2 + r3 * 8.8;
        pos3[i3 + 2] = Math.sin(ang3) * rad3;
        continue;
      }

      const u = i / coreCount;

      // 0: Expanded Neural Torus Knot (R up to ~7.4)
      const t = u * Math.PI * 2.0 * 3.0;
      const radiusK = 4.75 + Math.cos((5.0 * t) / 3.0) * 1.80;
      pos0[i3] = Math.cos(t) * radiusK + (r1 - 0.5) * 0.95;
      pos0[i3 + 1] = Math.sin((5.0 * t) / 3.0) * 2.20 + 1.45 + (r2 - 0.5) * 0.95;
      pos0[i3 + 2] = Math.sin(t) * radiusK + (r3 - 0.5) * 0.95;

      // 1: Expanded Double-Helix Spire (R ~ 4.2, H ~ 11.4)
      const strand = i % 2 === 0 ? 1 : -1;
      const hNorm = u * 2.0 - 1.0;
      const theta1 = hNorm * Math.PI * 5.0 + (strand < 0 ? Math.PI : 0);
      const rad1 = 3.85 + (r1 - 0.5) * 0.90;
      pos1[i3] = Math.cos(theta1) * rad1;
      pos1[i3 + 1] = hNorm * 5.7 + 1.6;
      pos1[i3 + 2] = Math.sin(theta1) * rad1;

      // 2: Expanded Planetary Orbital Ring (outer ring R up to 11.4)
      if (r1 < 0.28) {
        const phi = Math.acos(2.0 * r2 - 1.0);
        const lam = r3 * Math.PI * 2.0;
        const radCore = 2.3 + Math.random() * 0.6;
        pos2[i3] = radCore * Math.sin(phi) * Math.cos(lam);
        pos2[i3 + 1] = radCore * Math.cos(phi) + 1.45;
        pos2[i3 + 2] = radCore * Math.sin(phi) * Math.sin(lam);
      } else {
        const ang = r2 * Math.PI * 2.0;
        const ringR = 4.4 + r3 * 7.0;
        const tilt = 0.34;
        const rx = Math.cos(ang) * ringR;
        const rz = Math.sin(ang) * ringR;
        const ry = (Math.random() - 0.5) * 0.26;
        pos2[i3] = rx;
        pos2[i3 + 1] = ry * Math.cos(tilt) - rz * Math.sin(tilt) + 1.45;
        pos2[i3 + 2] = ry * Math.sin(tilt) + rz * Math.cos(tilt);
      }

      // 3: Expanded Wave Horizon Field (22 x 22 expanse)
      const gx = (r1 - 0.5) * 22.0;
      const gz = (r2 - 0.5) * 22.0;
      const gy =
        Math.sin(gx * 0.46) * Math.cos(gz * 0.46) * 1.9 +
        Math.sin((gx + gz) * 0.25) * 0.85 -
        0.35;
      pos3[i3] = gx;
      pos3[i3 + 1] = gy + 0.75;
      pos3[i3 + 2] = gz;
    }

    const geo = new THREE.BufferGeometry();
    const pos0Attr = new THREE.BufferAttribute(pos0, 3);
    geo.setAttribute('position', pos0Attr);
    geo.setAttribute('aPos0', pos0Attr);
    geo.setAttribute('aPos1', new THREE.BufferAttribute(pos1, 3));
    geo.setAttribute('aPos2', new THREE.BufferAttribute(pos2, 3));
    geo.setAttribute('aPos3', new THREE.BufferAttribute(pos3, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(rnd, 3));

    this._particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uFromIdx: { value: 0 },
        uToIdx: { value: 0 },
        uMorph: { value: 1.0 },
        uMaterialize: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
        uPulse: { value: 0 },
        uMouseWorld: { value: this._mouseWorldPos },
        uPointerActive: { value: 0 },
      },
    });

    this._particles = new THREE.Points(geo, this._particleMat);
    this.scene.add(this._particles);
  }

  setScrollProgress(p) {
    this._scrollTarget = Math.max(0, Math.min(1, Number(p) || 0));
  }

  setPointer(nx, ny) {
    this._pointerTarget.set(
      Math.max(-1, Math.min(1, Number(nx) || 0)),
      Math.max(-1, Math.min(1, Number(ny) || 0))
    );
    this._pointerActive = 1.0;

    this._raycaster.setFromCamera(this._pointerTarget, this.camera);
    if (this._raycaster.ray.intersectPlane(this._waterPlane, this._rayHitScratch)) {
      this._mouseWaterPos.copy(this._rayHitScratch);
      this._rippleTime = 0.0;

      const dx = this._rayHitScratch.x - this._lastRipplePos.x;
      const dz = this._rayHitScratch.z - this._lastRipplePos.y;
      if (dx * dx + dz * dz > 1.8) {
        this._ripples[this._rippleCursor].set(
          this._rayHitScratch.x,
          this._rayHitScratch.z,
          this._elapsed,
          1.0
        );
        this._rippleCursor = (this._rippleCursor + 1) % RIPPLE_SLOTS;
        this._lastRipplePos.set(this._rayHitScratch.x, this._rayHitScratch.z);
      }
    }

    if (this._raycaster.ray.intersectPlane(this._focalPlane, this._rayHitScratch)) {
      this._mouseWorldPos.copy(this._rayHitScratch);
    }
  }

  setFormation(idx) {
    const clamped = ((Math.trunc(idx) % 4) + 4) % 4;
    if (clamped === this._toFormation && this._morphProgress >= 1.0) return;
    this._fromFormation = this._toFormation;
    this._toFormation = clamped;
    this._morphProgress = 0.0;
    this._particleMat.uniforms.uFromIdx.value = this._fromFormation;
    this._particleMat.uniforms.uToIdx.value = this._toFormation;
  }

  setBlueprintMode(isBlueprint) {
    const nextTarget = isBlueprint ? 0.0 : 1.0;
    if (Math.abs(nextTarget - this._materializeTarget) < 0.001) return;
    this._materializeFrom = this._materialize;
    this._materializeTarget = nextTarget;
    this._materializeProgress = 0.0;
    this._materializeDuration = 3.6;
  }

  setParams({ turbulence, iridescence, rippleStrength } = {}) {
    if (typeof turbulence === 'number') {
      this._params.turbulence = turbulence;
      this._monolithMat.uniforms.uTurbulence.value = turbulence;
    }
    if (typeof iridescence === 'number') {
      this._params.iridescence = iridescence;
      this._monolithMat.uniforms.uIridescence.value = iridescence;
    }
    if (typeof rippleStrength === 'number') {
      this._params.rippleStrength = rippleStrength;
      this._waterMat.uniforms.uRippleStrength.value = rippleStrength;
    }
  }

  triggerPulse() {
    this._pulseActive = true;
    this._pulseElapsed = 0.0;
  }

  triggerWaterRipple(x, z, strength = 0.85) {
    this._ripples[this._rippleCursor].set(
      Number(x) || 0,
      Number(z) || 0,
      this._elapsed,
      Math.max(0.1, Math.min(1.5, Number(strength) || 0.85))
    );
    this._rippleCursor = (this._rippleCursor + 1) % RIPPLE_SLOTS;
  }

  getFps() {
    return this._fps;
  }

  resize() {
    if (this._disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    if (this._particleMat) {
      this._particleMat.uniforms.uPixelRatio.value = dpr;
    }
    if (this._auroraRT) {
      const rtW = Math.max(1, Math.round(width * dpr * 0.25));
      const rtH = Math.max(1, Math.round(height * dpr * 0.25));
      if (this._auroraRT.width !== rtW || this._auroraRT.height !== rtH) {
        this._auroraRT.setSize(rtW, rtH);
      }
    }
  }

  _updateCamera(dt) {
    const lerpAlpha = 1 - Math.exp(-5.0 * dt);
    this._scrollSmooth += (this._scrollTarget - this._scrollSmooth) * lerpAlpha;
    this._pointerSmooth.lerp(this._pointerTarget, 1 - Math.exp(-6.5 * dt));

    const pts = this._cameraPoints;
    const scaled = this._scrollSmooth * (pts.length - 1);
    const i0 = Math.min(pts.length - 2, Math.floor(scaled));
    const i1 = i0 + 1;
    const localT = scaled - i0;
    const smoothT = localT * localT * (3.0 - 2.0 * localT);

    this._camPosScratch.lerpVectors(pts[i0].pos, pts[i1].pos, smoothT);
    this._camLookScratch.lerpVectors(pts[i0].look, pts[i1].look, smoothT);

    const driftX = Math.sin(this._elapsed * 0.28) * 0.55;
    const driftY = Math.cos(this._elapsed * 0.21) * 0.22;
    this._camPosScratch.x += this._pointerSmooth.x * 1.15 + driftX;
    this._camPosScratch.y += this._pointerSmooth.y * 0.65 + driftY;

    this.camera.position.copy(this._camPosScratch);
    this.camera.lookAt(this._camLookScratch);
  }

  _animate() {
    if (this._disposed) return;
    this._rafId = window.requestAnimationFrame(this._animate);

    const dt = Math.min(0.05, this._clock.getDelta());
    this._elapsed += dt;

    this._fpsFrames += 1;
    this._fpsAccumulator += dt;
    if (this._fpsAccumulator >= 0.5) {
      this._fps = Math.round(this._fpsFrames / this._fpsAccumulator);
      this._fpsFrames = 0;
      this._fpsAccumulator = 0;
    }

    // Silky quintic smootherstep materialization progression
    if (this._materializeProgress < 1.0) {
      this._materializeProgress = Math.min(1.0, this._materializeProgress + dt / this._materializeDuration);
      const u = this._materializeProgress;
      const ease = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
      this._materialize = this._materializeFrom + (this._materializeTarget - this._materializeFrom) * ease;
    } else {
      this._materialize = this._materializeTarget;
    }

    // Morph progression
    if (this._morphProgress < 1.0) {
      this._morphProgress = Math.min(1.0, this._morphProgress + dt / this._morphDuration);
    }

    // Smooth bell-curve breathing pulse envelope
    if (this._pulseActive) {
      this._pulseElapsed += dt;
      const p = Math.min(1.0, this._pulseElapsed / this._pulseDuration);
      this._pulse = Math.pow(Math.sin(p * Math.PI), 1.65) * 0.68;
      if (p >= 1.0) {
        this._pulseActive = false;
        this._pulse = 0.0;
      }
    } else {
      this._pulse = 0.0;
    }

    this._rippleTime += dt;
    this._pointerActive = Math.max(0.0, this._pointerActive - dt * 0.25);

    this._updateCamera(dt);

    const monolithY = 1.45 + Math.sin(this._elapsed * 0.9) * 0.22;
    this._monolithMesh.position.y = monolithY;
    this._monolithMesh.rotation.y = this._elapsed * 0.18 + this._pointerSmooth.x * 0.25;
    this._monolithMesh.rotation.x = Math.sin(this._elapsed * 0.45) * 0.12 - this._pointerSmooth.y * 0.15;

    this._particles.rotation.y = this._elapsed * 0.06;

    const matDirty = this._materialize !== this._lastUniformMat;
    const pulseDirty = this._pulse !== this._lastUniformPulse;
    const morphDirty = this._morphProgress !== this._lastUniformMorph;
    const ptrDirty = this._pointerActive !== this._lastUniformPtr;

    if (this._auroraMat && this._auroraRT && this._auroraQuad) {
      const auroraOverride = this._auroraMat.uniforms.uAuroraOverride.value;
      const cycleTime = (this._elapsed + 4.5) % 32.0;
      const inDarkRest = auroraOverride < 0.0 && (cycleTime <= 5.45 || cycleTime >= 30.30);
      const auroraVisible =
        this._materialize > 0.18 &&
        (auroraOverride < 0.0 ? !inDarkRest : auroraOverride >= 0.002);

      this._auroraQuad.visible = auroraVisible;
      if (auroraVisible) {
        this._auroraMat.uniforms.uTime.value = this._elapsed;
        if (matDirty) this._auroraMat.uniforms.uMaterialize.value = this._materialize;
        if (pulseDirty) this._auroraMat.uniforms.uPulse.value = this._pulse;

        this.camera.updateMatrixWorld();
        const prevTarget = this.renderer.getRenderTarget();
        const prevAutoClear = this.renderer.autoClear;
        this.renderer.getClearColor(this._auroraClearScratch);
        const prevClearAlpha = this.renderer.getClearAlpha();

        this.renderer.setRenderTarget(this._auroraRT);
        this.renderer.autoClear = false;
        this.renderer.setClearColor(0x000000, 0.0);
        this.renderer.clear(true, false, false);
        this.renderer.render(this._auroraScene, this.camera);

        this.renderer.setRenderTarget(prevTarget);
        this.renderer.setClearColor(this._auroraClearScratch, prevClearAlpha);
        this.renderer.autoClear = prevAutoClear;
      }
    }

    const mistVisible = this._materialize > 0.18;
    for (let i = 0; i < this._mistMats.length; i++) {
      this._mistMeshes[i].visible = mistVisible;
      if (!mistVisible) continue;
      this._mistMats[i].uniforms.uTime.value = this._elapsed;
      if (matDirty) this._mistMats[i].uniforms.uMaterialize.value = this._materialize;
      if (pulseDirty) this._mistMats[i].uniforms.uPulse.value = this._pulse;
    }

    this._shaftMat.uniforms.uTime.value = this._elapsed;
    if (matDirty) this._shaftMat.uniforms.uMaterialize.value = this._materialize;
    if (pulseDirty) this._shaftMat.uniforms.uPulse.value = this._pulse;

    this._waterMat.uniforms.uTime.value = this._elapsed;
    if (matDirty) this._waterMat.uniforms.uMaterialize.value = this._materialize;
    this._waterMat.uniforms.uMouse.value.set(this._mouseWaterPos.x, this._mouseWaterPos.z);
    this._waterMat.uniforms.uRippleTime.value = this._rippleTime;
    if (pulseDirty) this._waterMat.uniforms.uPulse.value = this._pulse;
    this._waterMat.uniforms.uMonolithY.value = monolithY;

    this._monolithMat.uniforms.uTime.value = this._elapsed;
    if (matDirty) this._monolithMat.uniforms.uMaterialize.value = this._materialize;
    if (pulseDirty) this._monolithMat.uniforms.uPulse.value = this._pulse;

    this._particleMat.uniforms.uTime.value = this._elapsed;
    if (morphDirty) this._particleMat.uniforms.uMorph.value = this._morphProgress;
    if (matDirty) this._particleMat.uniforms.uMaterialize.value = this._materialize;
    if (pulseDirty) this._particleMat.uniforms.uPulse.value = this._pulse;
    if (ptrDirty) this._particleMat.uniforms.uPointerActive.value = this._pointerActive;

    if (matDirty) this._lastUniformMat = this._materialize;
    if (pulseDirty) this._lastUniformPulse = this._pulse;
    if (morphDirty) this._lastUniformMorph = this._morphProgress;
    if (ptrDirty) this._lastUniformPtr = this._pointerActive;

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._rafId !== null) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._onVisibilityChange) {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    const disposedGeo = new Set();
    const disposedMat = new Set();
    const disposeTree = (root) => {
      if (!root) return;
      root.traverse((obj) => {
        if (obj.geometry && !disposedGeo.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeo.add(obj.geometry);
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!disposedMat.has(m)) {
              m.dispose();
              disposedMat.add(m);
            }
          });
        }
      });
    };
    disposeTree(this.scene);
    disposeTree(this._auroraScene);
    if (this._auroraRT) {
      this._auroraRT.dispose();
      this._auroraRT = null;
    }
    if (this._mistNoiseTex) {
      this._mistNoiseTex.dispose();
      this._mistNoiseTex = null;
    }

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export default AetherScene;
