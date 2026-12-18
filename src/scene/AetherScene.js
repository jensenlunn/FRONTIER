import * as THREE from 'three';

const PARTICLE_COUNT = 24000;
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
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

const ATRIUM_SOLID_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const ATRIUM_SOLID_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
uniform vec3 uFogColor;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float valueNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

void main() {
  float heightNorm = clamp((vWorldPos.y + 3.4) / 15.2, 0.0, 1.0);
  float sweep = uMaterialize * 1.18 - 0.09;
  float solidMask = smoothstep(heightNorm - 0.06, heightNorm + 0.02, sweep);
  if (solidMask < 0.01) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float grainFine = valueNoise(vWorldPos * 3.8) * 0.6 + valueNoise(vWorldPos * 11.5) * 0.4;
  float grainBroad = valueNoise(vWorldPos * 0.65);
  float seamY = smoothstep(0.955, 0.995, abs(fract(vWorldPos.y * 0.5) * 2.0 - 1.0));
  float seamZ = smoothstep(0.97, 0.996, abs(fract(vWorldPos.z * 0.333) * 2.0 - 1.0));
  float seam = max(seamY * 0.75, seamZ * 0.45);

  vec3 baseAlbedo = mix(vec3(0.032, 0.038, 0.048), vec3(0.075, 0.086, 0.104), grainBroad);
  baseAlbedo *= mix(0.88, 1.12, grainFine) * (1.0 - seam * 0.42);

  vec3 keyDir = normalize(vec3(0.58, 0.68, 0.45));
  vec3 fillDir = normalize(vec3(-0.65, 0.35, 0.67));
  vec3 monoDir = normalize(vec3(0.0, 1.4, 0.0) - vWorldPos);
  float monoDist = length(vec3(0.0, 1.4, 0.0) - vWorldPos);
  float monoAtten = 1.0 / (1.0 + monoDist * monoDist * 0.022);

  float diffKey = max(dot(N, keyDir), 0.0);
  float diffFill = max(dot(N, fillDir), 0.0);
  float diffMono = max(dot(N, monoDir), 0.0);
  vec3 Hkey = normalize(keyDir + V);
  float specKey = pow(max(dot(N, Hkey), 0.0), mix(26.0, 58.0, 1.0 - grainFine)) * 0.36;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
  float ao = mix(0.45, 1.0, smoothstep(-3.2, -1.0, vWorldPos.y));

  vec3 color = baseAlbedo * (0.28 + diffKey * 0.95 * vec3(0.86, 0.92, 1.0) + diffFill * 0.45 * vec3(0.55, 0.72, 0.92));
  color += baseAlbedo * diffMono * monoAtten * vec3(0.45, 0.85, 1.05) * (1.2 + uPulse * 2.2);
  color += vec3(0.52, 0.66, 0.80) * specKey + vec3(0.16, 0.32, 0.44) * fresnel * 0.45;
  color *= ao;

  float edgeBand = exp(-pow((heightNorm - sweep) * 26.0, 2.0)) * step(0.01, uMaterialize) * step(uMaterialize, 0.995);
  color += vec3(0.20, 0.88, 1.0) * edgeBand * 1.65;
  float radialDist = length(vWorldPos.xz);
  float pulseWave = exp(-pow((radialDist - (1.0 - uPulse) * 22.0) * 0.7, 2.0)) * uPulse;
  color += vec3(0.24, 0.82, 1.0) * pulseWave * 0.55;

  float dist = length(cameraPosition - vWorldPos);
  color = mix(color, uFogColor, clamp(1.0 - exp(-pow(dist * 0.028, 2.0)), 0.0, 0.92));
  gl_FragColor = vec4(color, solidMask);
}
`;

const ATRIUM_WIRE_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const ATRIUM_WIRE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
varying vec3 vWorldPos;
void main() {
  float heightNorm = clamp((vWorldPos.y + 3.4) / 15.2, 0.0, 1.0);
  float sweep = uMaterialize * 1.18 - 0.09;
  float blueprintVis = mix(0.92, 0.07, smoothstep(0.0, 1.0, uMaterialize));
  float scanGlow = exp(-pow((heightNorm - sweep) * 18.0, 2.0)) * step(0.005, uMaterialize) * step(uMaterialize, 0.995);
  float blueprintScan = 0.82 + 0.18 * sin(vWorldPos.y * 2.4 - uTime * 2.6);
  float pulseWave = exp(-pow((length(vWorldPos.xz) - (1.0 - uPulse) * 24.0) * 0.65, 2.0)) * uPulse;
  float distFade = exp(-length(cameraPosition - vWorldPos) * 0.022);
  vec3 col = mix(vec3(0.22, 0.89, 1.0), vec3(0.82, 0.98, 1.0), clamp(scanGlow + pulseWave, 0.0, 1.0));
  float alpha = (blueprintVis * blueprintScan + scanGlow * 1.2 + pulseWave * 0.85) * distFade;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHAFT_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
varying vec2 vUv;
void main() {
  float edgeX = pow(max(sin(vUv.x * 3.14159265), 0.0), 2.2);
  float fadeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
  float wisps = 0.72 + 0.28 * sin(vUv.x * 11.0 + uTime * 0.35 + vUv.y * 3.0) * cos(vUv.y * 7.0 - uTime * 0.22);
  float intensity = edgeX * fadeY * wisps * smoothstep(0.25, 1.0, uMaterialize) * (0.095 + uPulse * 0.06);
  gl_FragColor = vec4(mix(vec3(0.36, 0.68, 0.88), vec3(0.75, 0.92, 1.0), vUv.y), intensity);
}
`;

const WATER_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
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
varying vec3 vWorldPos;

float causticLayer(vec2 p, float t) {
  vec2 a = p * 0.42 + vec2(t * 0.14, -t * 0.11);
  vec2 b = p * 0.63 + vec2(-t * 0.17, t * 0.13);
  float c = 1.0 - abs(sin(a.x * 2.1 + sin(a.y * 1.9 + t * 0.6)) + cos(b.y * 2.3 + cos(b.x * 2.0 - t * 0.5))) * 0.5;
  return pow(clamp(c, 0.0, 1.0), 4.0);
}

float computeRippleHeight(vec2 xz) {
  float h = 0.0;
  float dCur = length(xz - uMouse);
  float ageCur = max(uRippleTime, 0.0);
  h += sin(dCur * 5.2 - ageCur * 9.5) * exp(-dCur * 0.34) * exp(-ageCur * 1.15) * 0.38;
  for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
      float d = length(xz - rp.xy);
      float radius = age * 4.4;
      h += sin((d - radius) * 6.5) * exp(-pow((d - radius) * 0.85, 2.0)) * exp(-age * 0.85) * rp.w * 0.45;
    }
  }
  if (uPulse > 0.001) {
    float rCenter = length(xz);
    float pulseRad = (1.0 - uPulse) * 22.0;
    h += sin((rCenter - pulseRad) * 5.0) * exp(-pow((rCenter - pulseRad) * 0.65, 2.0)) * uPulse * 0.75;
  }
  h += (sin(xz.x * 0.9 + uTime * 0.7) * cos(xz.y * 0.8 - uTime * 0.6)) * 0.035;
  return h * uRippleStrength;
}

void main() {
  vec2 xz = vWorldPos.xz;
  float eps = 0.08;
  float hC = computeRippleHeight(xz);
  vec3 N = normalize(vec3((hC - computeRippleHeight(xz + vec2(eps, 0.0))) * 2.6, 1.0, (hC - computeRippleHeight(xz + vec2(0.0, eps))) * 2.6));
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.2);

  vec3 reflectSky = mix(vec3(0.05, 0.11, 0.16), vec3(0.16, 0.28, 0.38), fresnel);
  vec2 reflOffset = xz + N.xz * 2.4;
  vec3 monoReflCol = mix(vec3(0.18, 0.76, 0.92), vec3(0.75, 0.46, 0.85), 0.5 + 0.5 * sin(uTime * 0.6 + length(reflOffset)));
  reflectSky += monoReflCol * exp(-dot(reflOffset, reflOffset) * 0.065) * (0.42 + uPulse * 0.6);

  float caust = causticLayer(xz + N.xz * 1.4, uTime) * 0.65 + causticLayer(xz * 1.45 - N.xz, -uTime * 0.8) * 0.35;
  float shaftMask = exp(-abs(xz.x) * 0.11) * smoothstep(26.0, 2.0, abs(xz.y));
  vec3 causticCol = vec3(0.24, 0.78, 0.96) * caust * (0.14 + 0.22 * shaftMask + abs(hC) * 0.55);

  float spec = pow(max(dot(N, normalize(normalize(vec3(0.52, 0.72, 0.46)) + V)), 0.0), 110.0) * 0.85;
  vec3 waterColor = mix(vec3(0.012, 0.018, 0.026), reflectSky, fresnel) + causticCol + vec3(0.65, 0.90, 1.0) * spec;

  vec2 gridUv = abs(fract(xz * 0.5 - 0.5) - 0.5) / 0.032;
  vec2 majorUv = abs(fract(xz * 0.125 - 0.5) - 0.5) / 0.014;
  float grid = max((1.0 - min(min(gridUv.x, gridUv.y), 1.0)) * 0.35, (1.0 - min(min(majorUv.x, majorUv.y), 1.0)) * 0.75);
  vec3 blueprintCol = vec3(0.02, 0.05, 0.08) + vec3(0.20, 0.86, 1.0) * grid * 0.65;
  waterColor = mix(waterColor, blueprintCol + causticCol * 0.3, 1.0 - smoothstep(0.0, 0.92, uMaterialize));

  float dist = length(cameraPosition - vWorldPos);
  waterColor = mix(waterColor, uFogColor, clamp(1.0 - exp(-pow(dist * 0.026, 2.0)), 0.0, 0.98));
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
  return (n1 + n2) * ((0.16 + 0.24 * uTurbulence) + uPulse * 0.14);
}

void main() {
  vec3 basePos = position;
  vec3 baseNorm = normalize(normal);
  vec3 refUp = abs(baseNorm.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangent = normalize(cross(refUp, baseNorm));
  vec3 bitangent = cross(baseNorm, tangent);
  float eps = 0.025;
  float d0 = evalDisplacement(basePos);
  vec3 displaced = basePos + baseNorm * d0;
  vec3 pT = (basePos + tangent * eps) + baseNorm * evalDisplacement(basePos + tangent * eps);
  vec3 pB = (basePos + bitangent * eps) + baseNorm * evalDisplacement(basePos + bitangent * eps);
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
  vec3 cyan = vec3(0.16, 0.88, 1.00);
  vec3 amber = vec3(1.00, 0.66, 0.24);
  vec3 violet = vec3(0.64, 0.30, 1.00);
  float phase = fract(t);
  if (phase < 0.3333) return mix(cyan, amber, smoothstep(0.0, 0.3333, phase));
  if (phase < 0.6666) return mix(amber, violet, smoothstep(0.3333, 0.6666, phase));
  return mix(violet, cyan, smoothstep(0.6666, 1.0, phase));
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - NdotV, 2.8);
  float rimSharp = pow(1.0 - NdotV, 5.2);
  float filmPhase = (1.0 - NdotV) * 1.15 + vDisp * 1.45 + uTime * 0.08;
  vec3 iridescence = vec3(opticalSpectrum(filmPhase - 0.045).r, opticalSpectrum(filmPhase).g, opticalSpectrum(filmPhase + 0.045).b);
  vec3 glassCore = mix(vec3(0.03, 0.06, 0.11), vec3(0.08, 0.15, 0.24), smoothstep(-0.25, 0.35, vDisp));

  vec3 H1 = normalize(normalize(vec3(0.55, 0.70, 0.46)) + V);
  vec3 H2 = normalize(normalize(vec3(-0.62, 0.30, 0.72)) + V);
  vec3 H3 = normalize(normalize(vec3(0.15, 0.45, -0.88)) + V);
  vec3 color = glassCore + iridescence * (0.28 + fresnel * 1.25) * uIridescence;
  color += vec3(0.90, 0.96, 1.00) * (pow(max(dot(N, H1), 0.0), 32.0) * 0.45 + pow(max(dot(N, H1), 0.0), 180.0) * 1.35);
  color += vec3(0.42, 0.82, 1.00) * pow(max(dot(N, H2), 0.0), 64.0) * 0.42;
  color += iridescence * (pow(max(dot(N, H3), 0.0), 90.0) * 0.65 + rimSharp * 0.95 + uPulse * 0.95);

  float scan = smoothstep(0.75, 0.98, abs(sin(vWorldPos.y * 18.0 - uTime * 3.0)));
  vec3 bpColor = vec3(0.03, 0.12, 0.18) + vec3(0.24, 0.92, 1.0) * (fresnel * 1.4 + scan * 0.55);
  color = mix(color, bpColor, 1.0 - smoothstep(0.0, 0.85, uMaterialize));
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
  float t = uMorph * uMorph * (3.0 - 2.0 * uMorph);
  vec3 pos = mix(pickFormation(uFromIdx), pickFormation(uToIdx), t);
  float swirlEnv = sin(t * 3.14159265);
  float angle = swirlEnv * (1.8 + aRandom.x * 1.4);
  pos.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * pos.xz;
  pos += vec3(sin(pos.y * 0.9 + uTime * 1.4 + aRandom.x * 6.2831), cos(pos.z * 0.9 - uTime * 1.2 + aRandom.y * 6.2831), sin(pos.x * 0.9 + uTime * 1.3 + aRandom.z * 6.2831)) * (swirlEnv * 1.35 + 0.08);
  pos.y += sin(uTime * 0.7 + aRandom.x * 6.2831) * 0.08;
  if (uPulse > 0.001) {
    float pLen = length(pos);
    pos += (pLen > 0.001 ? pos / pLen : vec3(0.0, 1.0, 0.0)) * uPulse * (0.65 + aRandom.y * 0.55);
  }
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  if (uPointerActive > 0.01) {
    vec3 delta = worldPos.xyz - uMouseWorld;
    float dist = length(delta);
    if (dist < 3.2 && dist > 0.001) {
      worldPos.xyz += (delta / dist) * pow(1.0 - dist / 3.2, 2.0) * 1.65 * uPointerActive;
    }
  }
  vec4 mvPosition = viewMatrix * worldPos;
  gl_Position = projectionMatrix * mvPosition;
  float depth = max(-mvPosition.z, 0.5);
  float baseSize = mix(1.35, 3.1, aRandom.y) * (1.0 + swirlEnv * 0.35 + uPulse * 0.45);
  gl_PointSize = clamp((baseSize * uPixelRatio * 18.0) / depth, 1.0, 14.0);
  vColorPhase = fract(aRandom.z + uTime * 0.035 + swirlEnv * 0.25);
  vAlpha = mix(0.42, 0.92, aRandom.y) * mix(0.85, 1.0, uMaterialize);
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
  vec3 cyan = vec3(0.22, 0.88, 1.00);
  vec3 amber = vec3(1.00, 0.68, 0.30);
  vec3 violet = vec3(0.62, 0.38, 1.00);
  vec3 col = vColorPhase < 0.5 ? mix(cyan, amber, vColorPhase * 2.0) : mix(amber, violet, (vColorPhase - 0.5) * 2.0);
  col = mix(cyan, col, smoothstep(0.0, 0.85, uMaterialize)) + vec3(0.35, 0.75, 1.0) * uPulse * 0.45;
  gl_FragColor = vec4(col, exp(-r2 * 3.8) * vAlpha);
}
`;

export class AetherScene {
  constructor(container) {
    if (!container) throw new Error('AetherScene requires a valid DOM container element.');
    this.container = container;
    this._disposed = false;
    this._rafId = null;
    this._clock = new THREE.Clock();
    this._elapsed = 0;
    this._fpsFrames = 0;
    this._fpsAccumulator = 0;
    this._fps = 60;
    this._materialize = 0.0;
    this._materializeTarget = 1.0;
    this._autoMaterializing = true;
    this._autoMaterializeDuration = 2.6;
    this._autoMaterializeElapsed = 0.0;
    this._params = { turbulence: 0.48, iridescence: 1.0, rippleStrength: 1.0 };
    this._pulse = 0.0;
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
    this._ripples = Array.from({ length: RIPPLE_SLOTS }, () => new THREE.Vector4(0, 0, -100, 0));
    this._fromFormation = 0;
    this._toFormation = 0;
    this._morphProgress = 1.0;
    this._morphDuration = 1.65;
    this._scrollTarget = 0.0;
    this._scrollSmooth = 0.0;
    this._cameraPoints = [
      { pos: new THREE.Vector3(0.0, 1.8, 14.5), look: new THREE.Vector3(0.0, 1.2, 0.0) },
      { pos: new THREE.Vector3(8.2, 4.0, 7.6), look: new THREE.Vector3(0.0, 1.4, -0.5) },
      { pos: new THREE.Vector3(-4.5, 0.35, 5.4), look: new THREE.Vector3(0.0, 1.45, 0.0) },
      { pos: new THREE.Vector3(0.0, 9.2, 11.8), look: new THREE.Vector3(0.0, 0.3, -2.0) },
    ];
    this._camPosScratch = new THREE.Vector3();
    this._camLookScratch = new THREE.Vector3();
    this._rayHitScratch = new THREE.Vector3();

    this._initRenderer();
    this._initScene();
    this._buildAtrium();
    this._buildVolumetricShafts();
    this._buildWaterFloor();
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
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    else if ('outputEncoding' in this.renderer && THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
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
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 140);
    this.camera.position.copy(this._cameraPoints[0].pos);
    this.camera.lookAt(this._cameraPoints[0].look);
  }

  _buildAtrium() {
    this._atriumGroup = new THREE.Group();
    this.scene.add(this._atriumGroup);
    this._atriumSolidMat = new THREE.ShaderMaterial({ vertexShader: ATRIUM_SOLID_VERT, fragmentShader: ATRIUM_SOLID_FRAG, transparent: true, depthWrite: true, uniforms: { uTime: { value: 0 }, uMaterialize: { value: 0 }, uPulse: { value: 0 }, uFogColor: { value: this._fogColor } } });
    this._atriumWireMat = new THREE.ShaderMaterial({ vertexShader: ATRIUM_WIRE_VERT, fragmentShader: ATRIUM_WIRE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uMaterialize: { value: 0 }, uPulse: { value: 0 } } });
    const addArchBlock = (w, h, d, x, y, z) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const solid = new THREE.Mesh(geo, this._atriumSolidMat);
      solid.position.set(x, y, z);
      this._atriumGroup.add(solid);
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(geo), this._atriumWireMat);
      wire.position.set(x, y, z);
      this._atriumGroup.add(wire);
    };
    [-18, -11.5, -5, 1.5, 8, 14.5].forEach((z) => {
      addArchBlock(1.4, 14.4, 1.8, -8.5, 4.0, z);
      addArchBlock(1.4, 14.4, 1.8, 8.5, 4.0, z);
      addArchBlock(18.4, 0.9, 1.2, 0, 10.9, z);
    });
    addArchBlock(1.6, 1.1, 36.0, -8.5, 10.6, -1.75);
    addArchBlock(1.6, 1.1, 36.0, 8.5, 10.6, -1.75);
  }

  _buildVolumetricShafts() {
    this._shaftMat = new THREE.ShaderMaterial({ vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uMaterialize: { value: 0 }, uPulse: { value: 0 } } });
    const shaftGeo = new THREE.PlaneGeometry(5.6, 16.5);
    [{ x: -2.2, y: 4.5, z: -6.5, rz: -0.22, ry: 0.15 }, { x: 1.8, y: 4.8, z: -1.5, rz: -0.18, ry: -0.2 }, { x: -1.2, y: 4.4, z: 3.8, rz: -0.24, ry: 0.28 }].forEach((cfg) => {
      const mesh = new THREE.Mesh(shaftGeo, this._shaftMat);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.rotation.set(0, cfg.ry, cfg.rz);
      this.scene.add(mesh);
    });
  }

  _buildWaterFloor() {
    const waterGeo = new THREE.PlaneGeometry(96, 96, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this._waterMat = new THREE.ShaderMaterial({ vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, uniforms: { uTime: { value: 0 }, uMaterialize: { value: 0 }, uMouse: { value: new THREE.Vector2(0, 0) }, uRippleTime: { value: 10.0 }, uRippleStrength: { value: this._params.rippleStrength }, uRipples: { value: this._ripples }, uPulse: { value: 0 }, uFogColor: { value: this._fogColor } } });
    this._waterMesh = new THREE.Mesh(waterGeo, this._waterMat);
    this._waterMesh.position.y = -3.2;
    this.scene.add(this._waterMesh);
  }

  _buildMonolith() {
    const geo = new THREE.IcosahedronGeometry(1.55, 5);
    this._monolithMat = new THREE.ShaderMaterial({ vertexShader: MONOLITH_VERT, fragmentShader: MONOLITH_FRAG, uniforms: { uTime: { value: 0 }, uMaterialize: { value: 0 }, uTurbulence: { value: this._params.turbulence }, uIridescence: { value: this._params.iridescence }, uPulse: { value: 0 } } });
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
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const u = i / PARTICLE_COUNT;
      const r1 = Math.random(), r2 = Math.random(), r3 = Math.random();
      rnd[i3] = r1; rnd[i3 + 1] = r2; rnd[i3 + 2] = r3;
      const t = u * Math.PI * 6.0;
      const rk = 3.2 + Math.cos(5.0 * t / 3.0) * 1.15;
      pos0[i3] = Math.cos(t) * rk + (r1 - 0.5) * 0.65;
      pos0[i3 + 1] = Math.sin(5.0 * t / 3.0) * 1.45 + 1.45 + (r2 - 0.5) * 0.65;
      pos0[i3 + 2] = Math.sin(t) * rk + (r3 - 0.5) * 0.65;
      const hNorm = u * 2.0 - 1.0;
      const th1 = hNorm * Math.PI * 5.0 + (i % 2 === 0 ? 0 : Math.PI);
      const rad1 = 2.6 + (r1 - 0.5) * 0.55;
      pos1[i3] = Math.cos(th1) * rad1; pos1[i3 + 1] = hNorm * 4.4 + 1.5; pos1[i3 + 2] = Math.sin(th1) * rad1;
      if (r1 < 0.32) {
        const phi = Math.acos(2.0 * r2 - 1.0), lam = r3 * Math.PI * 2.0, rc = 1.9 + Math.random() * 0.45;
        pos2[i3] = rc * Math.sin(phi) * Math.cos(lam); pos2[i3 + 1] = rc * Math.cos(phi) + 1.45; pos2[i3 + 2] = rc * Math.sin(phi) * Math.sin(lam);
      } else {
        const ang = r2 * Math.PI * 2.0, rr = 3.2 + r3 * 3.4, tilt = 0.34, rx = Math.cos(ang) * rr, rz = Math.sin(ang) * rr, ry = (Math.random() - 0.5) * 0.18;
        pos2[i3] = rx; pos2[i3 + 1] = ry * Math.cos(tilt) - rz * Math.sin(tilt) + 1.45; pos2[i3 + 2] = ry * Math.sin(tilt) + rz * Math.cos(tilt);
      }
      const gx = (r1 - 0.5) * 13.5, gz = (r2 - 0.5) * 13.5;
      pos3[i3] = gx; pos3[i3 + 1] = Math.sin(gx * 0.65) * Math.cos(gz * 0.65) * 1.45 + Math.sin((gx + gz) * 0.35) * 0.65 + 0.3; pos3[i3 + 2] = gz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
    geo.setAttribute('aPos0', new THREE.BufferAttribute(pos0, 3));
    geo.setAttribute('aPos1', new THREE.BufferAttribute(pos1, 3));
    geo.setAttribute('aPos2', new THREE.BufferAttribute(pos2, 3));
    geo.setAttribute('aPos3', new THREE.BufferAttribute(pos3, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(rnd, 3));
    this._particleMat = new THREE.ShaderMaterial({ vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uFromIdx: { value: 0 }, uToIdx: { value: 0 }, uMorph: { value: 1.0 }, uMaterialize: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }, uPulse: { value: 0 }, uMouseWorld: { value: this._mouseWorldPos }, uPointerActive: { value: 0 } } });
    this._particles = new THREE.Points(geo, this._particleMat);
    this.scene.add(this._particles);
  }

  setScrollProgress(p) { this._scrollTarget = Math.max(0, Math.min(1, Number(p) || 0)); }
  setPointer(nx, ny) {
    this._pointerTarget.set(Math.max(-1, Math.min(1, Number(nx) || 0)), Math.max(-1, Math.min(1, Number(ny) || 0)));
    this._pointerActive = 1.0;
    this._raycaster.setFromCamera(this._pointerTarget, this.camera);
    if (this._raycaster.ray.intersectPlane(this._waterPlane, this._rayHitScratch)) {
      this._mouseWaterPos.copy(this._rayHitScratch);
      this._rippleTime = 0.0;
      const dx = this._rayHitScratch.x - this._lastRipplePos.x, dz = this._rayHitScratch.z - this._lastRipplePos.y;
      if (dx * dx + dz * dz > 1.8) {
        this._ripples[this._rippleCursor].set(this._rayHitScratch.x, this._rayHitScratch.z, this._elapsed, 1.0);
        this._rippleCursor = (this._rippleCursor + 1) % RIPPLE_SLOTS;
        this._lastRipplePos.set(this._rayHitScratch.x, this._rayHitScratch.z);
      }
    }
    if (this._raycaster.ray.intersectPlane(this._focalPlane, this._rayHitScratch)) this._mouseWorldPos.copy(this._rayHitScratch);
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
  setBlueprintMode(isBlueprint) { this._autoMaterializing = false; this._materializeTarget = isBlueprint ? 0.0 : 1.0; }
  setParams({ turbulence, iridescence, rippleStrength } = {}) {
    if (typeof turbulence === 'number') { this._params.turbulence = turbulence; this._monolithMat.uniforms.uTurbulence.value = turbulence; }
    if (typeof iridescence === 'number') { this._params.iridescence = iridescence; this._monolithMat.uniforms.uIridescence.value = iridescence; }
    if (typeof rippleStrength === 'number') { this._params.rippleStrength = rippleStrength; this._waterMat.uniforms.uRippleStrength.value = rippleStrength; }
  }
  triggerPulse() { this._pulse = 1.0; }
  getFps() { return this._fps; }
  resize() {
    if (this._disposed) return;
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    if (this._particleMat) this._particleMat.uniforms.uPixelRatio.value = dpr;
  }
  _updateCamera(dt) {
    this._scrollSmooth += (this._scrollTarget - this._scrollSmooth) * (1 - Math.exp(-5.0 * dt));
    this._pointerSmooth.lerp(this._pointerTarget, 1 - Math.exp(-6.5 * dt));
    const pts = this._cameraPoints, scaled = this._scrollSmooth * (pts.length - 1), i0 = Math.min(pts.length - 2, Math.floor(scaled)), lt = scaled - i0, st = lt * lt * (3.0 - 2.0 * lt);
    this._camPosScratch.lerpVectors(pts[i0].pos, pts[i0 + 1].pos, st);
    this._camLookScratch.lerpVectors(pts[i0].look, pts[i0 + 1].look, st);
    this._camPosScratch.x += this._pointerSmooth.x * 1.15;
    this._camPosScratch.y += this._pointerSmooth.y * 0.65;
    this.camera.position.copy(this._camPosScratch);
    this.camera.lookAt(this._camLookScratch);
  }
  _animate() {
    if (this._disposed) return;
    this._rafId = window.requestAnimationFrame(this._animate);
    const dt = Math.min(0.05, this._clock.getDelta());
    this._elapsed += dt;
    this._fpsFrames += 1; this._fpsAccumulator += dt;
    if (this._fpsAccumulator >= 0.5) { this._fps = Math.round(this._fpsFrames / this._fpsAccumulator); this._fpsFrames = 0; this._fpsAccumulator = 0; }
    if (this._autoMaterializing) {
      this._autoMaterializeElapsed += dt;
      const t = Math.min(1, this._autoMaterializeElapsed / this._autoMaterializeDuration);
      this._materialize = t * t * (3.0 - 2.0 * t);
      if (t >= 1) this._autoMaterializing = false;
    } else {
      this._materialize += (this._materializeTarget - this._materialize) * (1 - Math.exp(-3.6 * dt));
    }
    if (this._morphProgress < 1.0) this._morphProgress = Math.min(1.0, this._morphProgress + dt / this._morphDuration);
    this._pulse = Math.max(0.0, this._pulse - dt * 0.72);
    this._rippleTime += dt;
    this._pointerActive = Math.max(0.0, this._pointerActive - dt * 0.25);
    this._updateCamera(dt);
    this._monolithMesh.position.y = 1.45 + Math.sin(this._elapsed * 0.9) * 0.22;
    this._monolithMesh.rotation.y = this._elapsed * 0.18 + this._pointerSmooth.x * 0.25;
    this._monolithMesh.rotation.x = Math.sin(this._elapsed * 0.45) * 0.12 - this._pointerSmooth.y * 0.15;
    this._particles.rotation.y = this._elapsed * 0.06;
    [this._atriumSolidMat, this._atriumWireMat, this._shaftMat, this._waterMat, this._monolithMat, this._particleMat].forEach((m) => {
      m.uniforms.uTime.value = this._elapsed;
      m.uniforms.uMaterialize.value = this._materialize;
      m.uniforms.uPulse.value = this._pulse;
    });
    this._waterMat.uniforms.uMouse.value.set(this._mouseWaterPos.x, this._mouseWaterPos.z);
    this._waterMat.uniforms.uRippleTime.value = this._rippleTime;
    this._particleMat.uniforms.uMorph.value = this._morphProgress;
    this._particleMat.uniforms.uPointerActive.value = this._pointerActive;
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._rafId !== null) window.cancelAnimationFrame(this._rafId);
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose()); else o.material.dispose(); } });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) this.container.removeChild(this.renderer.domElement);
  }
}
export default AetherScene;
