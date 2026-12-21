import * as THREE from 'three';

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

// Periodic Large-Scale Antarctic Aurora (Aurora Australis)
// Hybrid architecture: 5 sweeping S-curved 3D volumetric silk-curtain ribbons + 6-step IGN-dithered sky-dome wash
const AURORA_CYCLE_GLSL = /* glsl */ `
float aSmootherstep(float e0, float e1, float x) {
  float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

// 28.0s periodic breathing cycle with asymmetric spatial unfurl & per-cycle shape evolution
// Returns vec3(envCore, envVeil, cycleIdx)
vec3 evalAuroraEnvelope(float uTime, float uOverride, float spatialU) {
  float masterT = uTime + 6.0; // First bloom begins gently ~1.0s after arrival, then settles into full 28s cycle
  float cycleTime = mod(masterT, 28.0);
  float cycleIdx  = floor(masterT / 28.0);

  if (uOverride >= 0.0) {
    float v = clamp(uOverride, 0.0, 1.0);
    return vec3(v, v, cycleIdx);
  }

  // Alternate unfurl sweep direction each cycle so consecutive blooms feel organic
  float dirFlip = mod(cycleIdx, 2.0) < 0.5 ? spatialU : (1.0 - spatialU);
  float sweepDelay = dirFlip * 2.4;

  // 0..7.0s dark starry sky dwell -> 7.0..12.8s asymmetric unfurl -> 12.8..21.5s living peak -> 21.5..28.0s dissolve
  float riseCore = aSmootherstep(7.0 + sweepDelay * 0.75, 11.6 + sweepDelay * 0.75, cycleTime);
  float fallCore = 1.0 - aSmootherstep(21.2 + sweepDelay * 0.55, 26.4 + sweepDelay * 0.55, cycleTime);
  float envCore  = riseCore * fallCore;

  // Upper violet/teal veil trails emergence slightly and dissolves gracefully
  float riseVeil = aSmootherstep(8.1 + sweepDelay * 0.75, 12.8 + sweepDelay * 0.75, cycleTime);
  float fallVeil = 1.0 - aSmootherstep(20.4 + sweepDelay * 0.55, 25.8 + sweepDelay * 0.55, cycleTime);
  float envVeil  = riseVeil * fallVeil;

  float breath = 0.90 + 0.10 * sin(uTime * 0.48 + cycleIdx * 1.9) * (0.65 + 0.35 * sin(uTime * 0.21));
  return vec3(envCore * breath, envVeil * breath, cycleIdx);
}
`;

const AURORA_RIBBON_VERT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uSpeed;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  float u = uv.x;
  float v = uv.y;
  float t = uTime * uSpeed + uSeed;

  // Multi-frequency traveling S-waves for large-scale irregular liquid silk billowing
  float waveA = sin(u * 9.5 - t * 1.15) * 6.2 + cos(u * 5.2 + t * 0.72) * 8.4;
  float waveB = sin(u * 18.0 + t * 1.65 + v * 1.6) * 2.6 + cos(u * 13.4 - t * 1.1) * 3.1;
  float verticalUndulate = sin(u * 7.8 + t * 0.65) * 3.6 + cos(u * 15.2 - t * 0.95) * 1.8;

  vec3 pos = position;
  float radialDisp = (waveA + waveB) * (0.42 + 0.58 * v);
  vec2 horizDir = normalize(pos.xz + vec2(1e-5));
  pos.xz += horizDir * radialDisp;
  pos.y += verticalUndulate * (1.0 - 0.38 * v);

  // Approximate perturbed normal for smooth edge-on grazing attenuation
  float dWave = (cos(u * 9.5 - t * 1.15) * 9.5 * 6.2 - sin(u * 5.2 + t * 0.72) * 5.2 * 8.4) * 0.025;
  vec3 nLocal = normalize(normal + vec3(-horizDir.y * dWave, 0.0, horizDir.x * dWave));

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * nLocal);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const AURORA_RIBBON_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
uniform float uSeed;
uniform float uIntensity;
uniform float uSpeed;
uniform float uHueShift;
uniform float uAuroraOverride;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

${AURORA_CYCLE_GLSL}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm3(vec2 p) {
  float val = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    val += amp * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return val;
}

void main() {
  float realityVis = smoothstep(0.18, 0.95, uMaterialize);
  if (realityVis < 0.002) discard;

  float u = vUv.x;
  float v = vUv.y;

  vec3 envData = evalAuroraEnvelope(uTime, uAuroraOverride, u);
  float envCore = envData.x;
  float envVeil = envData.y;
  float cycleIdx = envData.z;
  if (max(envCore, envVeil) < 0.002) discard;

  // Cycle-unique phase seed (mutates only when dark between cycles)
  float cycleSeed = fract(sin(cycleIdx * 127.1 + uSeed * 13.7) * 43758.5453) * 6.28318;
  float t = uTime * uSpeed + uSeed + cycleSeed;

  // 1. Irregular liquid domain warp along curtain arc-length u
  float warp = fbm3(vec2(u * 5.8 - t * 0.38, v * 1.2 + t * 0.14));
  float uw = u + (warp - 0.5) * 0.14;

  // 2. Crisp multi-scale vertical magnetic-field-aligned ray striations (dancing silk pillars)
  float rayMacro = vnoise(vec2(uw * 15.0 - t * 0.78, v * 0.55 + t * 0.09));
  float rayMid   = vnoise(vec2(uw * 44.0 + t * 0.58, v * 0.85 - t * 0.15));
  float rayFine  = vnoise(vec2(uw * 96.0 - t * 1.12, v * 0.45 + t * 0.06));
  float rays = pow(clamp(rayMacro * 0.46 + rayMid * 0.34 + rayFine * 0.20, 0.0, 1.0), 1.82);

  // Traveling surge pulse gliding horizontally along the curtain
  float surge = 0.78 + 0.36 * sin(uw * 12.0 - uTime * 0.65 + uSeed) * cos(uw * 5.5 + uTime * 0.32);

  // Irregular organic curtain breakup (creates dramatic sweeping ribbons & starry pockets)
  float breakup = smoothstep(0.24, 0.78, fbm3(vec2(uw * 3.4 + t * 0.18, 1.4 + uSeed * 0.7)));

  // 3. Signature real-aurora vertical profile: sharp luminous lower ionization edge + tall feathery upward rays
  float lowerWave = (vnoise(vec2(uw * 7.5 - t * 0.3, uSeed)) - 0.5) * 0.09;
  float vh = clamp((v + lowerWave) / 0.96, 0.0, 1.0);

  float bottomEdge = smoothstep(0.0, 0.065, vh);
  float rimCore    = exp(-pow((vh - 0.085) / 0.065, 2.0)) * 1.45;
  float bodyDecay  = exp(-vh * 2.35) * 1.12;
  float verticalProfile = bottomEdge * (rimCore + bodyDecay);

  // Tall irregular ray reach so feathery tips stretch unevenly toward the zenith
  float rayReach = mix(0.55, 1.18, rayMacro);
  float topFade  = smoothstep(1.0, 0.42, vh / rayReach);

  // 4. Authentic polar aurora spectral ramp (vivid emerald-green rim -> glacial cyan -> polar violet/crimson crown)
  vec3 cNitrogen = vec3(0.84, 0.24, 0.62); // ~95 km energetic N2 magenta whisper at very bottom crest
  vec3 cEmerald  = vec3(0.12, 0.96, 0.58); // ~110 km O 557.7 nm luminous aurora green
  vec3 cCyan     = vec3(0.08, 0.74, 0.88); // mid-curtain electric-glacial teal-cyan
  vec3 cViolet   = vec3(0.42, 0.22, 0.88); // upper polar violet
  vec3 cCrimson  = vec3(0.68, 0.18, 0.56); // high-altitude O 630.0 nm plum-magenta whisper

  float colorJitter = (warp - 0.5) * 0.14;
  float hc = clamp(vh + colorJitter, 0.0, 1.0);

  vec3 baseGreen = mix(cEmerald, cCyan, clamp(0.22 + uHueShift * 0.55, 0.0, 0.78));
  vec3 upperCol  = mix(cViolet, cCrimson, smoothstep(0.52, 0.92, hc + uHueShift * 0.22));

  vec3 col = mix(cNitrogen, baseGreen, smoothstep(0.01, 0.11, hc));
  col = mix(col, cCyan, smoothstep(0.22, 0.46, hc));
  col = mix(col, upperCol, smoothstep(0.44, 0.84, hc));

  // Boost luminous vertical ray filaments
  col *= (0.58 + 1.42 * rays) * surge;

  // 5. Anti-artifact fades: smooth endpoint taper & subtle grazing softening (never hard card edges)
  float endFade = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u);
  vec3 viewDir  = normalize(cameraPosition - vWorldPos);
  float ndv     = abs(dot(normalize(vWorldNormal), viewDir));
  // Subtle limb-brightening along gently curved folds while fading true razor edge-on planes
  float grazing = smoothstep(0.0, 0.18, ndv) * mix(1.22, 0.92, ndv);

  float sliceEnv = mix(envCore, envVeil, smoothstep(0.12, 0.68, vh));
  float pulseWhisper = 1.0 + uPulse * 0.08;

  float lum = verticalProfile * topFade * breakup * (0.34 + 1.38 * rays) * endFade * grazing * uIntensity * sliceEnv * realityVis * pulseWhisper;

  // Gentle HDR shoulder preserves vibrant emerald/cyan/violet saturation without clipping to harsh white
  vec3 finalCol = col * lum;
  finalCol = finalCol / (vec3(1.0) + finalCol * 0.72);

  if (max(finalCol.r, max(finalCol.g, finalCol.b)) < 0.002) discard;

  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// Soft 6-step IGN-dithered sky-dome atmospheric aurora wash behind the 3D curtains
const AURORA_DOME_VERT = /* glsl */ `
varying vec3 vWorldDir;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDir = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const AURORA_DOME_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
uniform float uAuroraOverride;

varying vec3 vWorldDir;

${AURORA_CYCLE_GLSL}

// Interleaved Gradient Noise (eliminates 8-bit sky banding at zero texture cost)
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float tri(float x) {
  return abs(fract(x) - 0.5);
}

vec2 tri2(vec2 p) {
  return vec2(tri(p.x) + tri(p.y), tri(p.y + tri(p.x)));
}

float auroraWashNoise(vec2 p, float t) {
  float z = 1.65;
  float rz = 0.0;
  vec2 bp = p;
  mat2 m2 = mat2(0.95534, 0.29552, -0.29552, 0.95534);
  for (int i = 0; i < 2; i++) {
    vec2 dg = tri2(bp * 1.85);
    p += dg + t * 0.12;
    bp *= 1.8;
    z *= 0.45;
    p *= 1.25;
    rz += tri(p.x + tri(p.y)) * z;
    bp = m2 * bp;
  }
  return clamp(1.0 / (pow(rz * 18.0, 1.2) + 0.01), 0.0, 1.0);
}

void main() {
  vec3 rd = normalize(vWorldDir);
  if (rd.y <= 0.004) discard;

  float realityVis = smoothstep(0.18, 0.95, uMaterialize);
  if (realityVis < 0.002) discard;

  float azU = clamp(0.5 + atan(rd.x, -rd.z) / 3.14159265, 0.0, 1.0);
  vec3 envData = evalAuroraEnvelope(uTime, uAuroraOverride, azU);
  float env = mix(envData.x, envData.y, smoothstep(0.05, 0.35, rd.y));
  if (env < 0.002) discard;

  float dither = ign(gl_FragCoord.xy);
  float t = uTime * 0.18;
  vec3 col = vec3(0.0);

  float maxElev = clamp(rd.y, 0.06, 1.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i) + dither;
    float pt = (0.72 + pow(fi, 1.32) * 0.055) / maxElev;
    vec2 p = rd.xz * pt * 0.22;

    float n = auroraWashNoise(p + vec2(t * 0.07, -t * 0.045), t);
    float band = smoothstep(0.16, 0.84, n);

    vec3 cLayer = mix(vec3(0.06, 0.56, 0.42), vec3(0.32, 0.14, 0.62), float(i) / 5.0);
    col += cLayer * band * exp(-float(i) * 0.28);
  }

  // Tighter horizon clear (0.004..0.048) so Stage 1 & Stage 0 sky glows naturally right above horizon
  float horizonFade = smoothstep(0.004, 0.048, rd.y);
  float zenithFade  = 1.0 - smoothstep(0.38, 0.85, rd.y);
  float forwardBias = smoothstep(0.65, -0.30, rd.z);

  col *= horizonFade * zenithFade * mix(0.32, 1.0, forwardBias) * 0.12 * env * realityVis * (1.0 + uPulse * 0.06);
  col = col / (vec3(1.0) + col * 0.55);

  if (max(col.r, max(col.g, col.b)) < 0.002) discard;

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

varying vec3 vWorldPos;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += amp * noise2D(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return v;
}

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

  float n1 = fbm(flowA);
  float n2 = fbm(flowB + n1 * 0.85);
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

float computeRippleHeight(vec2 xz) {
  float h = 0.0;

  float dCur = length(xz - uMouse);
  float ageCur = max(uRippleTime, 0.0);
  float envCur = exp(-dCur * 0.30) * exp(-ageCur * 1.15);
  h += sin(dCur * 5.0 - ageCur * 9.2) * envCur * 0.36;

  for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
      float d = length(xz - rp.xy);
      float radius = age * 4.4;
      float ringEnv = exp(-pow((d - radius) * 0.85, 2.0)) * exp(-age * 0.85);
      h += sin((d - radius) * 6.2) * ringEnv * rp.w * 0.42;
    }
  }

  if (uPulse > 0.001) {
    float rCenter = length(xz);
    float pulseRad = (1.0 - uPulse) * 30.0;
    float pEnv = exp(-pow((rCenter - pulseRad) * 0.52, 2.0)) * uPulse;
    h += sin((rCenter - pulseRad) * 4.8) * pEnv * 0.72;
  }

  // Calm obsidian swell
  h += (sin(xz.x * 0.65 + uTime * 0.55) * cos(xz.y * 0.60 - uTime * 0.48)) * 0.024;
  h += (sin((xz.x - xz.y) * 1.15 + uTime * 0.85)) * 0.010;
  return h * uRippleStrength;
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
  float eps = 0.08;
  float hC = computeRippleHeight(xz);
  float hX = computeRippleHeight(xz + vec2(eps, 0.0));
  float hZ = computeRippleHeight(xz + vec2(0.0, eps));

  vec3 N = normalize(vec3((hC - hX) * 2.4, 1.0, (hC - hZ) * 2.4));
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
  vec3 pFrom = pickFormation(uFromIdx);
  vec3 pTo   = pickFormation(uToIdx);

  // Staggered per-particle phase + quintic smootherstep for liquid murmuration
  float pDelay = aRandom.x * 0.26;
  float uLocal = clamp((uMorph - pDelay) / (1.0 - 0.26), 0.0, 1.0);
  float t = uLocal * uLocal * uLocal * (uLocal * (uLocal * 6.0 - 15.0) + 10.0);
  vec3 pos = mix(pFrom, pTo, t);

  float swirlEnv = sin(t * 3.14159265);
  float swirlSoft = swirlEnv * swirlEnv;
  float angle = swirlSoft * (0.95 + aRandom.x * 0.75);
  float ca = cos(angle);
  float sa = sin(angle);
  pos.xz = mat2(ca, -sa, sa, ca) * pos.xz;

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
    this._auroraMats = [];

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
    this._rafId = window.requestAnimationFrame(this._animate);
  }

  _initRenderer() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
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

  // Procedural S-curved 3D silk-curtain ribbon geometry for sweeping polar aurora
  _createAuroraRibbonGeometry({
    radius,
    height,
    baseY,
    arcSpan,
    centerAngle = -Math.PI / 2,
    segU = 150,
    segV = 22,
    waveAmp1,
    waveFreq1,
    waveAmp2,
    waveFreq2,
    phase,
    tiltFactor = 0.13,
  }) {
    const geo = new THREE.BufferGeometry();
    const vertCount = (segU + 1) * (segV + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];

    let pIdx = 0;
    let uvIdx = 0;

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = centerAngle + (u - 0.5) * arcSpan;

        // Irregular sweeping S-curve folds in 3D space
        const rOffset =
          Math.sin(u * Math.PI * waveFreq1 + phase) * waveAmp1 +
          Math.cos(u * Math.PI * waveFreq2 - phase * 1.37) * waveAmp2 +
          Math.sin(u * Math.PI * 7.7 + phase * 2.1) * (waveAmp2 * 0.34);

        const r = radius + rOffset - v * height * tiltFactor;
        const archY = Math.sin(u * Math.PI) * 5.2 + Math.cos(u * Math.PI * 2.1 + phase) * 4.8 + Math.sin(u * Math.PI * 3.7 - phase * 1.4) * 2.6;
        const y = baseY + archY + v * height;

        positions[pIdx++] = Math.cos(theta) * r;
        positions[pIdx++] = y;
        positions[pIdx++] = Math.sin(theta) * r;

        uvs[uvIdx++] = u;
        uvs[uvIdx++] = v;
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Periodic large-scale Antarctic Aurora (5 sweeping 3D silk curtains + IGN-dithered sky-dome wash)
  _buildAurora() {
    // 1. Soft IGN-dithered atmospheric dome wash behind all curtains
    const domeGeo = new THREE.SphereGeometry(165, 48, 32);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_DOME_VERT,
      fragmentShader: AURORA_DOME_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uPulse: { value: 0 },
        uAuroraOverride: { value: -1.0 },
      },
    });
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    domeMesh.renderOrder = -10;
    domeMesh.frustumCulled = false;
    this.scene.add(domeMesh);
    this._auroraMats.push(domeMat);

    // 2. Five staggered sweeping S-curve 3D volumetric aurora curtains calibrated for Stages 0, 1, 2
    const layers = [
      { radius: 64,  height: 38, baseY: 5.0, arcSpan: Math.PI * 1.24, phase: 0.2, waveAmp1: 11.5, waveFreq1: 2.2, waveAmp2: 5.2, waveFreq2: 4.8, intensity: 0.62, speed: 0.22, hueShift: 0.00 },
      { radius: 78,  height: 46, baseY: 6.2, arcSpan: Math.PI * 1.32, phase: 1.8, waveAmp1: 14.0, waveFreq1: 2.7, waveAmp2: 6.4, waveFreq2: 5.3, intensity: 0.56, speed: 0.17, hueShift: 0.22 },
      { radius: 94,  height: 52, baseY: 7.4, arcSpan: Math.PI * 1.38, phase: 3.4, waveAmp1: 16.0, waveFreq1: 1.9, waveAmp2: 7.0, waveFreq2: 4.2, intensity: 0.48, speed: 0.13, hueShift: -0.15 },
      { radius: 110, height: 58, baseY: 8.6, arcSpan: Math.PI * 1.42, phase: 4.9, waveAmp1: 17.5, waveFreq1: 3.0, waveAmp2: 6.6, waveFreq2: 5.9, intensity: 0.42, speed: 0.10, hueShift: 0.36 },
      { radius: 126, height: 64, baseY: 9.8, arcSpan: Math.PI * 1.46, phase: 6.1, waveAmp1: 19.0, waveFreq1: 2.3, waveAmp2: 7.4, waveFreq2: 4.6, intensity: 0.36, speed: 0.08, hueShift: 0.52 },
    ];

    layers.forEach((cfg, idx) => {
      const geo = this._createAuroraRibbonGeometry(cfg);
      const mat = new THREE.ShaderMaterial({
        vertexShader: AURORA_RIBBON_VERT,
        fragmentShader: AURORA_RIBBON_FRAG,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uMaterialize: { value: 0 },
          uPulse: { value: 0 },
          uSeed: { value: cfg.phase + idx * 1.37 },
          uIntensity: { value: cfg.intensity },
          uSpeed: { value: cfg.speed },
          uHueShift: { value: cfg.hueShift },
          uAuroraOverride: { value: -1.0 },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = -8 + idx * 0.1;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this._auroraMats.push(mat);
    });
  }

  // Stacked water-skimming volumetric mist layers for endless atmospheric perspective
  _buildWaterMist() {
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
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uMaterialize: { value: 0 },
          uPulse: { value: 0 },
          uLayerSeed: { value: cfg.seed },
          uLayerOpacity: { value: cfg.opacity },
        },
      });
      this._mistMats.push(mat);

      const mesh = new THREE.Mesh(mistGeo, mat);
      mesh.position.y = cfg.y;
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
    const geo = new THREE.IcosahedronGeometry(1.55, 5);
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
    geo.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
    geo.setAttribute('aPos0', new THREE.BufferAttribute(pos0, 3));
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
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    if (this._particleMat) {
      this._particleMat.uniforms.uPixelRatio.value = dpr;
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

    for (let i = 0; i < this._auroraMats.length; i++) {
      this._auroraMats[i].uniforms.uTime.value = this._elapsed;
      this._auroraMats[i].uniforms.uMaterialize.value = this._materialize;
      this._auroraMats[i].uniforms.uPulse.value = this._pulse;
    }

    for (let i = 0; i < this._mistMats.length; i++) {
      this._mistMats[i].uniforms.uTime.value = this._elapsed;
      this._mistMats[i].uniforms.uMaterialize.value = this._materialize;
      this._mistMats[i].uniforms.uPulse.value = this._pulse;
    }

    this._shaftMat.uniforms.uTime.value = this._elapsed;
    this._shaftMat.uniforms.uMaterialize.value = this._materialize;
    this._shaftMat.uniforms.uPulse.value = this._pulse;

    this._waterMat.uniforms.uTime.value = this._elapsed;
    this._waterMat.uniforms.uMaterialize.value = this._materialize;
    this._waterMat.uniforms.uMouse.value.set(this._mouseWaterPos.x, this._mouseWaterPos.z);
    this._waterMat.uniforms.uRippleTime.value = this._rippleTime;
    this._waterMat.uniforms.uPulse.value = this._pulse;
    this._waterMat.uniforms.uMonolithY.value = monolithY;

    this._monolithMat.uniforms.uTime.value = this._elapsed;
    this._monolithMat.uniforms.uMaterialize.value = this._materialize;
    this._monolithMat.uniforms.uPulse.value = this._pulse;

    this._particleMat.uniforms.uTime.value = this._elapsed;
    this._particleMat.uniforms.uMorph.value = this._morphProgress;
    this._particleMat.uniforms.uMaterialize.value = this._materialize;
    this._particleMat.uniforms.uPulse.value = this._pulse;
    this._particleMat.uniforms.uPointerActive.value = this._pointerActive;

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._rafId !== null) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    const disposedGeo = new Set();
    const disposedMat = new Set();
    this.scene.traverse((obj) => {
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
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export default AetherScene;
