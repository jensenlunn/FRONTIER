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

// Brushed Dark Titanium Precision Astronomical Rings (Zero Pillars, Waterline-Flush)
const RING_SOLID_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const RING_SOLID_FRAG = /* glsl */ `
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
    mix(
      mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

void main() {
  float radialDist = length(vWorldPos.xz);
  float radialNorm = clamp(radialDist / 26.0, 0.0, 1.0);
  float sweep = uMaterialize * 1.38 - 0.19;
  float solidMask = smoothstep(radialNorm - 0.16, radialNorm + 0.12, sweep);

  if (solidMask < 0.01) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);

  // Circumferential brushed dark-titanium micro-grain
  float ang = atan(vWorldPos.z, vWorldPos.x);
  float brushFine = valueNoise(vec3(radialDist * 26.0, vWorldPos.y * 14.0, ang * 2.4));
  float brushBroad = valueNoise(vec3(radialDist * 5.5, vWorldPos.y * 3.0, ang * 1.0));

  vec3 titaniumBase = mix(vec3(0.036, 0.044, 0.058), vec3(0.088, 0.104, 0.126), brushBroad);
  titaniumBase *= mix(0.86, 1.16, brushFine);

  vec3 keyDir = normalize(vec3(0.55, 0.72, 0.44));
  vec3 fillDir = normalize(vec3(-0.62, 0.38, 0.68));
  vec3 monoVec = vec3(0.0, 1.45, 0.0) - vWorldPos;
  float monoDist = length(monoVec);
  vec3 monoDir = monoVec / max(monoDist, 0.001);
  float monoAtten = 1.0 / (1.0 + monoDist * monoDist * 0.012);

  float diffKey = max(dot(N, keyDir), 0.0);
  float diffFill = max(dot(N, fillDir), 0.0);
  float diffMono = max(dot(N, monoDir), 0.0);

  vec3 Hkey = normalize(keyDir + V);
  vec3 Hmono = normalize(monoDir + V);
  float specBroad = pow(max(dot(N, Hkey), 0.0), 22.0) * 0.34;
  float specSharp = pow(max(dot(N, Hkey), 0.0), 96.0) * 0.85 * mix(0.75, 1.25, brushFine);
  float specMono  = pow(max(dot(N, Hmono), 0.0), 64.0) * monoAtten * (0.9 + uPulse * 1.4);
  float fresnel   = pow(1.0 - max(dot(N, V), 0.0), 3.4);

  vec3 color = titaniumBase * (0.30 + diffKey * 0.85 * vec3(0.86, 0.92, 1.0) + diffFill * 0.42 * vec3(0.55, 0.72, 0.92));
  color += titaniumBase * diffMono * monoAtten * vec3(0.42, 0.86, 1.05) * (1.35 + uPulse * 2.2);
  color += vec3(0.70, 0.82, 0.94) * (specBroad + specSharp);
  color += vec3(0.28, 0.84, 1.00) * specMono;
  color += vec3(0.22, 0.44, 0.62) * fresnel * 0.52;

  // Radial materialization scan band
  float edgeFade = smoothstep(0.0, 0.12, uMaterialize) * smoothstep(1.0, 0.88, uMaterialize);
  float edgeBand = exp(-pow((radialNorm - sweep) * 11.0, 2.0)) * edgeFade;
  color += vec3(0.20, 0.88, 1.0) * edgeBand * 1.15;

  // Radial pulse wave sweeping outward along the titanium rings
  float pulseWave = exp(-pow((radialDist - (1.0 - uPulse) * 28.0) * 0.65, 2.0)) * uPulse;
  color += vec3(0.28, 0.86, 1.0) * pulseWave * 0.82;

  float dist = length(cameraPosition - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(dist * 0.020, 2.0));
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.90));

  gl_FragColor = vec4(color, solidMask);
}
`;

const RING_WIRE_VERT = /* glsl */ `
varying vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const RING_WIRE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;

varying vec3 vWorldPos;

void main() {
  float radialDist = length(vWorldPos.xz);
  float radialNorm = clamp(radialDist / 26.0, 0.0, 1.0);
  float sweep = uMaterialize * 1.38 - 0.19;

  float blueprintVis = mix(0.88, 0.10, smoothstep(0.0, 1.0, uMaterialize));
  float scanFade = smoothstep(0.0, 0.12, uMaterialize) * smoothstep(1.0, 0.88, uMaterialize);
  float scanGlow = exp(-pow((radialNorm - sweep) * 10.0, 2.0)) * scanFade;
  float blueprintScan = 0.84 + 0.16 * sin(radialDist * 1.6 - uTime * 2.2);

  float pulseWave = exp(-pow((radialDist - (1.0 - uPulse) * 28.0) * 0.65, 2.0)) * uPulse;

  float dist = length(cameraPosition - vWorldPos);
  float distFade = exp(-dist * 0.016);

  vec3 cyan = vec3(0.24, 0.88, 1.0);
  vec3 hotWhite = vec3(0.85, 0.98, 1.0);
  vec3 col = mix(cyan, hotWhite, clamp(scanGlow + pulseWave, 0.0, 1.0));

  float alpha = (blueprintVis * blueprintScan + scanGlow * 1.2 + pulseWave * 0.92) * distFade;
  if (alpha < 0.01) discard;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

// Smoked Optical Glass Prism Accents (Low-profile refractive segments along mid ring)
const PRISM_GLASS_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const PRISM_GLASS_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMaterialize;
uniform float uPulse;
uniform vec3 uFogColor;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  float radialDist = length(vWorldPos.xz);
  float radialNorm = clamp(radialDist / 26.0, 0.0, 1.0);
  float sweep = uMaterialize * 1.38 - 0.19;
  float mask = smoothstep(radialNorm - 0.16, radialNorm + 0.12, sweep);
  if (mask < 0.01) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - NdotV, 2.6);

  vec3 keyDir = normalize(vec3(0.55, 0.72, 0.44));
  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), 120.0) * 1.15;

  float pulseWave = exp(-pow((radialDist - (1.0 - uPulse) * 28.0) * 0.7, 2.0)) * uPulse;
  vec3 dispersion = mix(vec3(0.22, 0.84, 1.0), vec3(0.68, 0.42, 1.0), 0.5 + 0.5 * sin(atan(vWorldPos.z, vWorldPos.x) * 2.0 + uTime * 0.35));

  vec3 col = vec3(0.02, 0.04, 0.07) + dispersion * (0.20 + fresnel * 0.78 + pulseWave * 1.1) + vec3(0.86, 0.95, 1.0) * spec;
  float dist = length(cameraPosition - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(dist * 0.020, 2.0));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.92));

  float alpha = clamp((0.20 + fresnel * 0.58 + spec * 0.35 + pulseWave * 0.35) * mask, 0.0, 0.85);
  gl_FragColor = vec4(col, alpha);
}
`;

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
  edgeX = pow(max(edgeX, 0.0), 2.4);
  float fadeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.12, vUv.y);

  float wisps = 0.72 + 0.28 * sin(vUv.x * 11.0 + uTime * 0.35 + vUv.y * 3.0)
                     * cos(vUv.y * 7.0 - uTime * 0.22);

  float materializeGain = smoothstep(0.25, 1.0, uMaterialize);
  float intensity = edgeX * fadeY * wisps * materializeGain * (0.078 + uPulse * 0.055);

  vec3 col = mix(vec3(0.36, 0.68, 0.88), vec3(0.75, 0.92, 1.0), vUv.y);
  gl_FragColor = vec4(col, intensity);
}
`;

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

varying vec3 vWorldPos;
varying vec2 vUv;

float causticLayer(vec2 p, float t) {
  vec2 a = p * 0.42 + vec2(t * 0.14, -t * 0.11);
  vec2 b = p * 0.63 + vec2(-t * 0.17, t * 0.13);
  float w1 = sin(a.x * 2.1 + sin(a.y * 1.9 + t * 0.6));
  float w2 = cos(b.y * 2.3 + cos(b.x * 2.0 - t * 0.5));
  float c = 1.0 - abs(w1 + w2) * 0.5;
  return pow(clamp(c, 0.0, 1.0), 4.0);
}

float computeRippleHeight(vec2 xz) {
  float h = 0.0;

  float dCur = length(xz - uMouse);
  float ageCur = max(uRippleTime, 0.0);
  float envCur = exp(-dCur * 0.32) * exp(-ageCur * 1.15);
  h += sin(dCur * 5.2 - ageCur * 9.5) * envCur * 0.38;

  for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
      float d = length(xz - rp.xy);
      float radius = age * 4.4;
      float ringEnv = exp(-pow((d - radius) * 0.85, 2.0)) * exp(-age * 0.85);
      h += sin((d - radius) * 6.5) * ringEnv * rp.w * 0.45;
    }
  }

  if (uPulse > 0.001) {
    float rCenter = length(xz);
    float pulseRad = (1.0 - uPulse) * 28.0;
    float pEnv = exp(-pow((rCenter - pulseRad) * 0.55, 2.0)) * uPulse;
    h += sin((rCenter - pulseRad) * 5.0) * pEnv * 0.75;
  }

  h += (sin(xz.x * 0.9 + uTime * 0.7) * cos(xz.y * 0.8 - uTime * 0.6)) * 0.035;
  return h * uRippleStrength;
}

void main() {
  vec2 xz = vWorldPos.xz;
  float eps = 0.08;
  float hC = computeRippleHeight(xz);
  float hX = computeRippleHeight(xz + vec2(eps, 0.0));
  float hZ = computeRippleHeight(xz + vec2(0.0, eps));

  vec3 N = normalize(vec3((hC - hX) * 2.6, 1.0, (hC - hZ) * 2.6));
  vec3 V = normalize(cameraPosition - vWorldPos);

  float NdotV = max(dot(N, V), 0.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 4.2);

  vec3 deepWater = vec3(0.010, 0.016, 0.024);
  vec3 reflectSky = mix(vec3(0.045, 0.10, 0.15), vec3(0.15, 0.27, 0.38), fresnel);

  vec2 reflOffset = xz + N.xz * 2.4;
  float monoGlow = exp(-dot(reflOffset, reflOffset) * 0.046);
  vec3 monoReflCol = mix(vec3(0.18, 0.76, 0.92), vec3(0.75, 0.46, 0.85), 0.5 + 0.5 * sin(uTime * 0.6 + length(reflOffset)));
  reflectSky += monoReflCol * monoGlow * (0.46 + uPulse * 0.64);

  // Subtle metallic ring reflection sheen on water surface
  float rSurf = length(xz + N.xz * 0.55);
  float ringRefl =
    exp(-pow((rSurf - 7.4) * 2.6, 2.0)) * 0.12 +
    exp(-pow((rSurf - 13.8) * 1.8, 2.0)) * 0.10 +
    exp(-pow((rSurf - 22.0) * 1.4, 2.0)) * 0.08;
  reflectSky += vec3(0.24, 0.62, 0.82) * ringRefl * (0.45 + 0.55 * uMaterialize);

  float caust = causticLayer(xz + N.xz * 1.4, uTime) * 0.65 + causticLayer(xz * 1.45 - N.xz, -uTime * 0.8) * 0.35;
  float radialPool = exp(-dot(xz, xz) * 0.0042);
  vec3 causticCol = vec3(0.24, 0.78, 0.96) * caust * (0.14 + 0.24 * radialPool + abs(hC) * 0.55);

  vec3 keyDir = normalize(vec3(0.52, 0.72, 0.46));
  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), 110.0) * 0.85;

  vec3 waterColor = mix(deepWater, reflectSky, fresnel) + causticCol + vec3(0.65, 0.90, 1.0) * spec;

  // Blueprint polar + cartesian drafting grid
  vec2 gridUv = abs(fract(xz * 0.5 - 0.5) - 0.5) / 0.032;
  float gridLine = 1.0 - min(min(gridUv.x, gridUv.y), 1.0);
  vec2 majorUv = abs(fract(xz * 0.125 - 0.5) - 0.5) / 0.014;
  float majorLine = 1.0 - min(min(majorUv.x, majorUv.y), 1.0);
  float polarUv = abs(fract(length(xz) * 0.25 - 0.5) - 0.5) / 0.020;
  float polarRing = 1.0 - min(polarUv, 1.0);
  float grid = max(max(gridLine * 0.28, majorLine * 0.68), polarRing * 0.55);

  float blueprintAmt = 1.0 - smoothstep(0.0, 0.92, uMaterialize);
  vec3 blueprintCol = vec3(0.02, 0.05, 0.08) + vec3(0.20, 0.86, 1.0) * grid * 0.65;
  waterColor = mix(waterColor, blueprintCol + causticCol * 0.3, blueprintAmt);

  float dist = length(cameraPosition - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(dist * 0.021, 2.0));
  waterColor = mix(waterColor, uFogColor, clamp(fogFactor, 0.0, 0.98));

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

    this._initRenderer();
    this._initScene();
    this._buildInterferometerHorizon();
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
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 180);
    this.camera.position.copy(this._cameraPoints[0].pos);
    this.camera.lookAt(this._cameraPoints[0].look);
  }

  // Zero-Pillar Sunken Precision Dark-Titanium Astronomical Interferometer + Smoked Glass Prisms
  _buildInterferometerHorizon() {
    this._atriumGroup = new THREE.Group();
    this.scene.add(this._atriumGroup);

    this._atriumSolidMat = new THREE.ShaderMaterial({
      vertexShader: RING_SOLID_VERT,
      fragmentShader: RING_SOLID_FRAG,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uPulse: { value: 0 },
        uFogColor: { value: this._fogColor },
      },
    });

    this._atriumWireMat = new THREE.ShaderMaterial({
      vertexShader: RING_WIRE_VERT,
      fragmentShader: RING_WIRE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uPulse: { value: 0 },
      },
    });

    this._prismGlassMat = new THREE.ShaderMaterial({
      vertexShader: PRISM_GLASS_VERT,
      fragmentShader: PRISM_GLASS_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uMaterialize: { value: 0 },
        uPulse: { value: 0 },
        uFogColor: { value: this._fogColor },
      },
    });

    const addPrecisionMesh = (parent, geo, x = 0, y = 0, z = 0, rotY = 0, edgeThreshold = 22) => {
      const solid = new THREE.Mesh(geo, this._atriumSolidMat);
      solid.position.set(x, y, z);
      solid.rotation.y = rotY;
      parent.add(solid);

      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(geo, edgeThreshold), this._atriumWireMat);
      wire.position.set(x, y, z);
      wire.rotation.y = rotY;
      parent.add(wire);
    };

    // 1. Inner Vernier Caliper Ring (R = 7.4, grazing water at y = -2.96)
    this._ringInnerGroup = new THREE.Group();
    this._atriumGroup.add(this._ringInnerGroup);

    const innerRingGeo = new THREE.TorusGeometry(7.4, 0.24, 6, 96);
    innerRingGeo.rotateX(Math.PI / 2);
    innerRingGeo.scale(1, 0.26, 1);
    addPrecisionMesh(this._ringInnerGroup, innerRingGeo, 0, -2.96, 0, 0, 24);

    // 36 calibrated vernier ticks on inner ring
    const tickMinorGeo = new THREE.BoxGeometry(0.06, 0.08, 0.34);
    const tickMajorGeo = new THREE.BoxGeometry(0.11, 0.14, 0.68);
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2.0;
      const isMajor = i % 9 === 0;
      const r = isMajor ? 7.75 : 7.62;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const rotY = Math.atan2(-x, -z);
      addPrecisionMesh(this._ringInnerGroup, isMajor ? tickMajorGeo : tickMinorGeo, x, -2.92, z, rotY, 20);
    }

    // 2. Mid Segmented Equatorial Interferometer Ring (R = 13.8, counter-rotating)
    //    4 open arcs + smoked optical glass prism wedges at the cardinal gaps
    this._ringMidGroup = new THREE.Group();
    this._atriumGroup.add(this._ringMidGroup);

    const midRadius = 13.8;
    const arcCount = 4;
    const arcSpan = Math.PI * 0.38;
    const midArcGeo = new THREE.TorusGeometry(midRadius, 0.38, 6, 48, arcSpan);
    midArcGeo.rotateX(Math.PI / 2);
    midArcGeo.scale(1, 0.22, 1);

    const endCapGeo = new THREE.BoxGeometry(0.28, 0.22, 0.92);
    const prismGeo = new THREE.BoxGeometry(3.2, 0.34, 0.56);

    for (let i = 0; i < arcCount; i++) {
      const startAng = (i / arcCount) * Math.PI * 2.0 + 0.18;
      addPrecisionMesh(this._ringMidGroup, midArcGeo, 0, -2.98, 0, startAng, 24);

      // Precision titanium clasp caps at both ends of each arc
      [startAng, startAng + arcSpan].forEach((a) => {
        const cx = Math.cos(-a) * midRadius;
        const cz = Math.sin(-a) * midRadius;
        const rotY = Math.atan2(-cx, -cz);
        addPrecisionMesh(this._ringMidGroup, endCapGeo, cx, -2.94, cz, rotY, 20);
      });

      // Low-profile Smoked Optical Glass prism floating cleanly in the open gap
      const gapAng = -(startAng + arcSpan + (Math.PI * 0.5 - arcSpan) * 0.5);
      const px = Math.cos(gapAng) * (midRadius + 0.15);
      const pz = Math.sin(gapAng) * (midRadius + 0.15);
      const rotY = Math.atan2(-px, -pz);

      const prismMesh = new THREE.Mesh(prismGeo, this._prismGlassMat);
      prismMesh.position.set(px, -2.86, pz);
      prismMesh.rotation.y = rotY;
      this._ringMidGroup.add(prismMesh);

      const prismWire = new THREE.LineSegments(new THREE.EdgesGeometry(prismGeo, 20), this._atriumWireMat);
      prismWire.position.set(px, -2.86, pz);
      prismWire.rotation.y = rotY;
      this._ringMidGroup.add(prismWire);
    }

    // 3. Outer Horizon Datum Rail (R = 22.0, ultra-low flush horizon instrument line)
    this._ringOuterGroup = new THREE.Group();
    this._atriumGroup.add(this._ringOuterGroup);

    const outerRingGeo = new THREE.TorusGeometry(22.0, 0.32, 6, 120);
    outerRingGeo.rotateX(Math.PI / 2);
    outerRingGeo.scale(1, 0.18, 1);
    addPrecisionMesh(this._ringOuterGroup, outerRingGeo, 0, -3.05, 0, 0, 24);

    // 48 subtle outer degree graduations + 4 low horizontal azimuth blades (max height 0.55)
    const outerTickGeo = new THREE.BoxGeometry(0.08, 0.08, 0.55);
    const azimuthBladeGeo = new THREE.BoxGeometry(2.6, 0.32, 0.38);
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2.0;
      const isAzimuth = i % 12 === 0;
      const r = isAzimuth ? 22.8 : 22.42;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const rotY = Math.atan2(-x, -z);
      addPrecisionMesh(
        this._ringOuterGroup,
        isAzimuth ? azimuthBladeGeo : outerTickGeo,
        x,
        isAzimuth ? -2.92 : -3.02,
        z,
        rotY,
        20
      );
    }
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

    const shaftGeo = new THREE.PlaneGeometry(7.2, 20.0);
    const configs = [
      { x: -3.2, y: 5.6, z: -6.8, rz: -0.20, ry: 0.22 },
      { x: 2.6, y: 5.8, z: -1.8, rz: -0.16, ry: -0.24 },
      { x: -1.6, y: 5.4, z: 4.2, rz: -0.22, ry: 0.30 },
    ];

    configs.forEach((cfg) => {
      const mesh = new THREE.Mesh(shaftGeo, this._shaftMat);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.rotation.set(0, cfg.ry, cfg.rz);
      this.scene.add(mesh);
    });
  }

  _buildWaterFloor() {
    const waterGeo = new THREE.PlaneGeometry(150, 150, 1, 1);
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
        // Unbounded wide-field Aether stardust floating across the open horizon (R = 8.5 .. 21.5)
        const baseAng = r1 * Math.PI * 2.0;
        const baseRad = 8.5 + Math.pow(r2, 0.82) * 13.0;
        const baseY = -1.6 + r3 * 12.0;

        pos0[i3] = Math.cos(baseAng) * baseRad;
        pos0[i3 + 1] = baseY;
        pos0[i3 + 2] = Math.sin(baseAng) * baseRad;

        const ang1 = baseAng + 0.55;
        const rad1 = baseRad * 0.94;
        pos1[i3] = Math.cos(ang1) * rad1;
        pos1[i3 + 1] = -1.8 + ((r3 + 0.25) % 1.0) * 12.6;
        pos1[i3 + 2] = Math.sin(ang1) * rad1;

        const ang2 = baseAng + 1.15;
        const rad2 = 9.5 + r2 * 12.0;
        pos2[i3] = Math.cos(ang2) * rad2;
        pos2[i3 + 1] = 1.45 + (r3 - 0.5) * 7.2;
        pos2[i3 + 2] = Math.sin(ang2) * rad2;

        const ang3 = baseAng + 1.75;
        const rad3 = 9.0 + r2 * 12.0;
        pos3[i3] = Math.cos(ang3) * rad3;
        pos3[i3 + 1] = -1.2 + r3 * 8.6;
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

    // Counter-rotating sunken dark-titanium astronomical rings
    if (this._ringInnerGroup) this._ringInnerGroup.rotation.y = this._elapsed * 0.032;
    if (this._ringMidGroup) this._ringMidGroup.rotation.y = -this._elapsed * 0.018;
    if (this._ringOuterGroup) this._ringOuterGroup.rotation.y = this._elapsed * 0.009;

    this._monolithMesh.position.y = 1.45 + Math.sin(this._elapsed * 0.9) * 0.22;
    this._monolithMesh.rotation.y = this._elapsed * 0.18 + this._pointerSmooth.x * 0.25;
    this._monolithMesh.rotation.x = Math.sin(this._elapsed * 0.45) * 0.12 - this._pointerSmooth.y * 0.15;

    this._particles.rotation.y = this._elapsed * 0.06;

    this._atriumSolidMat.uniforms.uTime.value = this._elapsed;
    this._atriumSolidMat.uniforms.uMaterialize.value = this._materialize;
    this._atriumSolidMat.uniforms.uPulse.value = this._pulse;

    this._atriumWireMat.uniforms.uTime.value = this._elapsed;
    this._atriumWireMat.uniforms.uMaterialize.value = this._materialize;
    this._atriumWireMat.uniforms.uPulse.value = this._pulse;

    this._prismGlassMat.uniforms.uTime.value = this._elapsed;
    this._prismGlassMat.uniforms.uMaterialize.value = this._materialize;
    this._prismGlassMat.uniforms.uPulse.value = this._pulse;

    this._shaftMat.uniforms.uTime.value = this._elapsed;
    this._shaftMat.uniforms.uMaterialize.value = this._materialize;
    this._shaftMat.uniforms.uPulse.value = this._pulse;

    this._waterMat.uniforms.uTime.value = this._elapsed;
    this._waterMat.uniforms.uMaterialize.value = this._materialize;
    this._waterMat.uniforms.uMouse.value.set(this._mouseWaterPos.x, this._mouseWaterPos.z);
    this._waterMat.uniforms.uRippleTime.value = this._rippleTime;
    this._waterMat.uniforms.uPulse.value = this._pulse;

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
