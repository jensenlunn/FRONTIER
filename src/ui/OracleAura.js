/**
 * OracleAura — Restrained, Borderless Apple Intelligence Laminar Edge Aura (WebGL1)
 *
 * Calibrated in CSS pixels via uDpr so the glow hugs the screen perimeter cleanly
 * on mobile, laptop, and ultrawide displays without invading the center content.
 *
 * States:
 *  - 'idle'    : Closed — retracts smoothly into the trigger orb (or fades cleanly) and pauses RAF.
 *  - 'ambient' : Open (before asking & after answering) — whisper-quiet silk glow (~19–24px).
 *  - 'active'  : Query submitted through full answer completion — vivid surging edge glow (~36–48px).
 */

const VERTEX_SHADER_SRC = `
attribute vec2 aPosition;

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform float uTime;        // Integrated laminar glide phase (CPU-accumulated)
uniform vec2  uResolution;  // Drawing buffer size in device pixels (width, height)
uniform float uDpr;         // Canvas DPR (capped <= 1.5)
uniform float uIntensity;   // [0.0..1.0] — 0.0 ambient, 1.0 active/generating
uniform float uVisibility;  // [0.0..1.0] — 0.0 closed/transparent, 1.0 open
uniform float uOpenWave;        // [0.0..1.0] — decaying pulse: 1.0 on open -> 0.0 over 1250ms
uniform float uCloseWave;       // [0.0..1.0] — decaying pulse: 1.0 on close -> 0.0 over 920ms
uniform float uSubmitWave;      // [0.0..1.0] — decaying pulse: 1.0 on submit -> 0.0 over 1150ms
uniform float uIntroWave;       // [0.0..1.0] — decaying one-shot entry reveal wave from top-right dot
uniform vec2  uOrigin;          // Trigger center in CSS px (DOM top-left coordinates)
uniform vec2  uSubmitOrigin;    // Live text caret (caretX, caretY) in DOM top-left CSS px
uniform float uSubmitBaseInten; // Intensity snapshot at submit time for causal edge surge

// Smooth 6-stop Apple Intelligence Siri pastel-luminous palette
vec3 siriPalette(float t) {
  float p = fract(t) * 6.0;
  float idx = floor(p);
  float f = p - idx;
  float s = f * f * (3.0 - 2.0 * f);

  const vec3 c0 = vec3(0.7373, 0.5098, 0.9529); // #BC82F3 soft violet
  const vec3 c1 = vec3(0.5529, 0.6235, 1.0000); // #8D9FFF periwinkle
  const vec3 c2 = vec3(0.3098, 0.6745, 0.9961); // #4FACFE sky blue
  const vec3 c3 = vec3(0.9608, 0.7255, 0.9176); // #F5B9EA blush pearl
  const vec3 c4 = vec3(1.0000, 0.4039, 0.4706); // #FF6778 coral rose
  const vec3 c5 = vec3(1.0000, 0.7294, 0.4431); // #FFBA71 warm peach

  if (idx < 1.0) return mix(c0, c1, s);
  if (idx < 2.0) return mix(c1, c2, s);
  if (idx < 3.0) return mix(c2, c3, s);
  if (idx < 4.0) return mix(c3, c4, s);
  if (idx < 5.0) return mix(c4, c5, s);
  return mix(c5, c0, s);
}

// Proposal A optical bridge: Warm-Key (#fb923c / #f3e6d6) -> Glacial Ice (#d8e4ed) -> Cold-Echo (#7cc8f0 / #38bdf8)
vec3 warmKeyColdEcho(float u) {
  const vec3 cAmber = vec3(0.9843, 0.5725, 0.2353); // #fb923c Fresnel Amber
  const vec3 cIvory = vec3(0.9529, 0.9020, 0.8392); // #f3e6d6 Warm Alabaster
  const vec3 cIce   = vec3(0.8471, 0.8941, 0.9294); // #d8e4ed Glacial Starlight
  const vec3 cMist  = vec3(0.4863, 0.7843, 0.9412); // #7cc8f0 Cool Mist
  const vec3 cCyan  = vec3(0.2196, 0.7412, 0.9725); // #38bdf8 Sky Cyan

  if (u < 0.22) return mix(cAmber, cIvory, smoothstep(0.0, 0.22, u));
  if (u < 0.46) return mix(cIvory, cIce,   smoothstep(0.22, 0.46, u));
  if (u < 0.72) return mix(cIce,   cMist,  smoothstep(0.46, 0.72, u));
  return mix(cMist, cCyan, smoothstep(0.72, 1.0, u));
}

// Feather-soft Gaussian-exponential falloff: 1.000 at edge, 0.223 at w, 0.009 at 2w
float edgeFalloff(float dPx, float widthPx) {
  float s = max(dPx, 0.0) / max(widthPx, 0.001);
  return exp(-s * (0.65 + 0.85 * s));
}

void main() {
  float vis = clamp(uVisibility, 0.0, 1.0);
  float introW = clamp(uIntroWave, 0.0, 1.0);
  float introWeight = (introW > 0.001) ? (1.0 - smoothstep(0.0, 0.08, vis)) : 0.0;
  bool introOnly = (introWeight > 0.001);
  if (vis <= 0.0005 && introW <= 0.001) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
    return;
  }

  float dpr = max(uDpr, 0.25);
  vec2 resCss = max(uResolution / dpr, vec2(1.0));
  vec2 fragCss = gl_FragCoord.xy / dpr;
  float minDimCss = min(resCss.x, resCss.y);

  // Normalized elliptical coordinates & seamless perimeter direction (no atan seam, aspect-safe)
  vec2 nPos = (fragCss - 0.5 * resCss) / max(0.5 * resCss, vec2(1.0));
  float nLen = sqrt(max(dot(nPos, nPos), 0.0));
  vec2 qDir = nPos / max(nLen, 0.0001);

  // Exact CSS-pixel distances to all 4 viewport edges
  float edgeL = fragCss.x;
  float edgeR = resCss.x - fragCss.x;
  float edgeB = fragCss.y;
  float edgeT = resCss.y - fragCss.y;

  // C-infinity Log-Sum-Exp smooth perimeter distance in CSS px (soft corners, zero hard border)
  const float refW = 12.0;
  float invSum =
    exp(-edgeL / refW) +
    exp(-edgeR / refW) +
    exp(-edgeB / refW) +
    exp(-edgeT / refW);
  float dPerimPx = max(-log(max(invSum, 0.000001)) * refW, 0.0);

  // Gentle clamped scale so ultrawide stays razor-sleek and mobile stays proportionate
  float scale = clamp(minDimCss / 900.0, 0.85, 1.12);

  float inten = clamp(uIntensity, 0.0, 1.0);
  float openW = clamp(uOpenWave, 0.0, 1.0);
  float closeW = clamp(uCloseWave, 0.0, 1.0);
  float submitW = clamp(uSubmitWave, 0.0, 1.0);
  float t = uTime;

  // Pre-evaluate caret point-source wavefront so perimeter edges surge ONLY as the wave arrives
  float effInten = inten;
  float subProg = 0.0;
  float subRem = 0.0;
  float subDOrig = 0.0;
  float subMaxDist = 1.0;
  float subWaveR = 0.0;
  float subWaveW = 1.0;
  float subEdgeSurge = 1.0;
  bool hasSubmitWave = (submitW > 0.001 && openW <= 0.001 && closeW <= 0.001);

  if (hasSubmitWave) {
    subProg = clamp(1.0 - submitW, 0.0, 1.0);
    subRem = max(1.0 - subProg, 0.0);

    // Crisp tactile impulse on submit, monotonic silk deceleration at perimeter lock-in
    float cubicOut = 1.0 - subRem * subRem * subRem;
    float sCurve = subProg * subProg * (3.0 - 2.0 * subProg);
    float easeSubmit = mix(sCurve, cubicOut, 0.65);

    // Convert DOM top-left CSS px uSubmitOrigin into WebGL bottom-left CSS px space
    vec2 caretCss = vec2(uSubmitOrigin.x, resCss.y - uSubmitOrigin.y);
    vec2 farCorner = max(abs(caretCss), abs(resCss - caretCss));
    subMaxDist = max(length(farCorner), 1.0);
    subDOrig = length(fragCss - caretCss);

    subWaveR = easeSubmit * subMaxDist * 1.18;
    subWaveW = max(mix(0.08, 0.27, easeSubmit) * subMaxDist, 1.0);

    // Physical causality: gate t=0 to prevent near-edge bleed on narrow mobile viewports
    float edgeArrival = smoothstep(subDOrig - subWaveW * 1.10, subDOrig + subWaveW * 0.35, subWaveR);
    subEdgeSurge = edgeArrival * smoothstep(0.0, 0.04, subProg);
    effInten = mix(clamp(uSubmitBaseInten, 0.0, 1.0), inten, subEdgeSurge);
  }

  // Broad, silky harmonic thickness breathing (+/-24% depth glide, zero noise/blobs)
  float h1 = sin(qDir.x * 2.0 + qDir.y * 1.0 - t * 1.15);
  float h2 = sin(-qDir.x * 1.0 + qDir.y * 2.0 + t * 0.85 + 1.3);
  float breath = 1.0 + 0.24 * (0.60 * h1 + 0.40 * h2);

  // CSS-pixel calibrated edge glow widths (ambient: ~19-24px | active: ~36-48px)
  float wc = mix(11.0, 20.0, effInten) * scale * breath;
  float wb = mix(18.0, 31.0, effInten) * scale * breath;

  float coreGlow  = edgeFalloff(dPerimPx, wc);
  float bloomGlow = edgeFalloff(dPerimPx, wb);
  float edgeMask  = 0.60 * coreGlow + 0.40 * bloomGlow;

  // Smooth laminar color progression gliding around all 4 edges
  float huePhase =
    0.26 * (qDir.x * 0.85 + qDir.y * 0.72) +
    0.07 * sin(qDir.x * 2.0 - qDir.y * 2.0 + t * 0.6) +
    0.095 * t;

  vec3 cEdge  = siriPalette(huePhase);
  vec3 cBloom = siriPalette(huePhase + 0.14);
  vec3 baseCol = mix(cBloom, cEdge, coreGlow * 0.65 + 0.35);

  // Luminous silk intensity (ambient: 0.46 | active: 0.88); suppressed during one-shot intro reveal
  float peakAlpha = mix(0.46, 0.88, effInten);
  float alpha = introOnly ? 0.0 : (edgeMask * peakAlpha);
  vec3 col = introOnly ? vec3(0.0) : (baseCol * (0.94 + 0.10 * coreGlow) * alpha);

  // One-shot page-entry radial flow-light wave (uIntroWave: 1.0 -> 0.0, zero persistent border glow)
  if (introOnly) {
    float prog = clamp(1.0 - introW, 0.0, 1.0);
    float rem = max(1.0 - prog, 0.0);
    float quadOut = 1.0 - rem * rem;
    float sCurve = prog * prog * (3.0 - 2.0 * prog);
    float easeOut = mix(sCurve, quadOut, 0.58);

    vec2 originCss = vec2(uOrigin.x, resCss.y - uOrigin.y);
    vec2 farCorner = max(abs(originCss), abs(resCss - originCss));
    float maxDist = max(length(farCorner), 1.0);
    float dOrig = length(fragCss - originCss);

    float waveR = easeOut * maxDist * 1.20;
    float waveW = max(mix(0.14, 0.28, easeOut) * maxDist, 1.0);

    float sFront = (dOrig - waveR) / waveW;
    float frontGlow = exp(-sFront * sFront * 1.55);
    float washMask = 1.0 - smoothstep(waveR - waveW * 0.54, waveR + waveW * 0.48, dOrig);
    float fadeIn = smoothstep(0.0, 0.08, prog);
    float frontEnv = fadeIn * pow(max(rem, 0.0001), 1.12) * step(0.0005, rem);
    float washEnv = fadeIn * pow(max(rem, 0.0001), 1.60) * step(0.0005, rem);

    // Brief ignition spark right at the top-right orb (0-22% of wave)
    float sparkNorm = clamp(prog / 0.22, 0.0, 1.0);
    float sparkEnv = smoothstep(0.0, 0.20, sparkNorm) * (1.0 - smoothstep(0.32, 1.0, sparkNorm));
    float sparkR = mix(14.0, 44.0, sparkNorm) * scale;
    float sSpark = dOrig / max(sparkR, 1.0);
    float sparkAlpha = exp(-sSpark * sSpark * 1.50) * sparkEnv * 0.52;

    // Transient perimeter kiss as the reveal wave reaches the viewport edges
    float edgeArrival = smoothstep(dOrig - waveW * 1.05, dOrig + waveW * 0.35, waveR);
    float edgeKissEnv = edgeArrival * pow(max(rem, 0.0001), 1.35) * step(0.0005, rem);
    float edgeKissAlpha = edgeFalloff(dPerimPx, 28.0 * scale) * edgeKissEnv * 0.32;

    float radNorm = dOrig / maxDist;
    vec3 cBloomWave = siriPalette(huePhase + 0.20 * prog + 0.34 * radNorm);
    vec3 cWash = siriPalette(huePhase + 0.08 + 0.24 * radNorm);
    vec3 cSpark = min(siriPalette(huePhase + 0.28) * 1.18, vec3(1.0));

    float waveAlpha = frontGlow * frontEnv * 0.44;
    float washAlpha = washMask * washEnv * 0.16;

    col = min(cBloomWave * 1.14, vec3(1.0)) * waveAlpha
        + cWash * washAlpha
        + cSpark * sparkAlpha
        + baseCol * edgeKissAlpha;
    alpha = waveAlpha + washAlpha + sparkAlpha + edgeKissAlpha;
  } else if (openW > 0.001) {
    float prog = clamp(1.0 - openW, 0.0, 1.0);
    float rem = max(1.0 - prog, 0.0);

    // Strictly monotonic graceful ease-out (0.0 -> 1.0, purely outward — never reverses)
    float quadOut = 1.0 - rem * rem;
    float sCurve = prog * prog * (3.0 - 2.0 * prog);
    float easeOut = mix(sCurve, quadOut, 0.58);

    // Convert DOM top-left CSS px uOrigin into WebGL bottom-left CSS px space
    vec2 originCss = vec2(uOrigin.x, resCss.y - uOrigin.y);
    vec2 farCorner = max(abs(originCss), abs(resCss - originCss));
    float maxDist = max(length(farCorner), 1.0);
    float dOrig = length(fragCss - originCss);

    // Expand smoothly from trigger origin past the farthest viewport corner
    float waveR = easeOut * maxDist * 1.20;
    float waveW = max(mix(0.15, 0.30, easeOut) * maxDist, 1.0);

    // Wide feathery Gaussian wavefront (rich optical light sweep, zero hard ring)
    float sFront = (dOrig - waveR) / waveW;
    float frontGlow = exp(-sFront * sFront * 1.50);

    // Soft iridescent optical wash behind the crest (dissolves cleanly from center)
    float washMask = 1.0 - smoothstep(waveR - waveW * 0.58, waveR + waveW * 0.52, dOrig);
    float fadeIn = smoothstep(0.0, 0.09, prog);
    float washEnv = fadeIn * pow(max(rem, 0.0001), 1.55) * step(0.0005, rem);
    float frontEnv = fadeIn * pow(max(rem, 0.0001), 1.15) * step(0.0005, rem);

    // Wake baseline perimeter glow organically as the radial bloom reaches each edge
    float edgeArrival = smoothstep(dOrig - waveW * 1.15, dOrig + waveW * 0.35, waveR);
    float edgeWake = mix(0.15, 1.0, edgeArrival);
    alpha *= edgeWake;
    col *= edgeWake;

    // Seamless perimeter handoff glow settling into ambient edge aura
    float igniteEnv = edgeArrival * pow(max(rem, 0.0001), 1.30) * step(0.0005, rem);
    float igniteAlpha = edgeFalloff(dPerimPx, 34.0 * scale) * igniteEnv * 0.46;

    float radNorm = dOrig / maxDist;
    vec3 cBloomWave = siriPalette(huePhase + 0.20 * prog + 0.34 * radNorm);
    vec3 cWash = siriPalette(huePhase + 0.08 + 0.24 * radNorm);

    float waveAlpha = frontGlow * frontEnv * 0.36;
    float washAlpha = washMask * washEnv * 0.20;

    col += min(cBloomWave * 1.12, vec3(1.0)) * waveAlpha + cWash * washAlpha + baseCol * igniteAlpha;
    alpha += waveAlpha + washAlpha + igniteAlpha;
  } else if (closeW > 0.001) {
    // Origin-anchored inward radial retraction (uCloseWave: 1.0 -> 0.0 over 920ms)
    float prog = clamp(1.0 - closeW, 0.0, 1.0);
    float rem = max(1.0 - prog, 0.0);

    // Monotonic inward glide: gentle gather at perimeter -> fluid sweep -> cushioned absorption
    float sCurve = prog * prog * (3.0 - 2.0 * prog);
    float easeIn = prog * prog;
    float easeClose = mix(sCurve, easeIn, 0.28);

    // Convert DOM top-left CSS px uOrigin into WebGL bottom-left CSS px space
    vec2 originCss = vec2(uOrigin.x, resCss.y - uOrigin.y);
    vec2 farCorner = max(abs(originCss), abs(resCss - originCss));
    float maxDist = max(length(farCorner), 1.0);
    float dOrig = length(fragCss - originCss);

    // Collapse smoothly from farthest viewport corner directly into the orb center
    float waveR = (1.0 - easeClose) * maxDist * 1.14;
    float waveW = max(mix(0.26, 0.085, easeClose) * maxDist, 18.0);

    // Peel baseline perimeter aura away cleanly as the inward wavefront passes each edge
    float edgeRemain = smoothstep(dOrig - waveW * 0.42, dOrig + waveW * 0.88, waveR);
    float endFade = pow(max(rem, 0.0001), 0.72) * step(0.0005, rem);
    float edgeMaskRetract = edgeRemain * endFade;
    alpha *= edgeMaskRetract;
    col *= edgeMaskRetract;

    // Feathery inward-converging Gaussian wavefront
    float sFront = (dOrig - waveR) / waveW;
    float frontGlow = exp(-sFront * sFront * 1.55);

    float fadeIn = smoothstep(0.0, 0.13, prog);
    float frontEnv = fadeIn * pow(max(rem, 0.0001), 1.02) * step(0.0005, rem);
    float washEnv = fadeIn * pow(max(rem, 0.0001), 1.42) * step(0.0005, rem);

    // Subtle iridescent optical veil pulling inward inside the collapsing radius
    float washMask = 1.0 - smoothstep(waveR - waveW * 0.50, waveR + waveW * 0.46, dOrig);

    // Brief luminous condensation halo right at the orb as the wave finishes returning
    float absorbPhase = smoothstep(0.56, 0.82, prog) * (1.0 - smoothstep(0.82, 1.0, prog));
    float absorbR = mix(38.0, 14.0, smoothstep(0.56, 1.0, prog)) * scale;
    float sAbs = dOrig / max(absorbR, 1.0);
    float orbAbsorb = exp(-sAbs * sAbs * 1.55) * absorbPhase * 0.44;

    float radNorm = dOrig / maxDist;
    vec3 cCloseWave = siriPalette(huePhase - 0.18 * prog + 0.34 * radNorm);
    vec3 cCloseWash = siriPalette(huePhase + 0.08 + 0.24 * radNorm);
    vec3 cOrbPulse  = min(siriPalette(huePhase + 0.30) * 1.18, vec3(1.0));

    float waveAlpha = frontGlow * frontEnv * 0.35;
    float washAlpha = washMask * washEnv * 0.17;

    col += min(cCloseWave * 1.12, vec3(1.0)) * waveAlpha + cCloseWash * washAlpha + cOrbPulse * orbAbsorb;
    alpha += waveAlpha + washAlpha + orbAbsorb;
  } else if (hasSubmitWave) {
    // Single-point radial shockwave from exact live caret (uSubmitWave: 1.0 -> 0.0 over 1150ms)
    // Departs in Proposal A Warm-Key (#fb923c / #f3e6d6), cools through Glacial Ice,
    // and locks seamlessly into the active perimeter answering aura on impact.
    float sFront = (subDOrig - subWaveR) / subWaveW;
    float frontGlow = exp(-sFront * sFront * 1.55);

    // Restrained inner wash dissolves quickly so center typography stays razor-crisp
    float washMask = 1.0 - smoothstep(subWaveR - subWaveW * 0.55, subWaveR + subWaveW * 0.48, subDOrig);
    float fadeIn = smoothstep(0.0, 0.07, subProg);
    float frontEnv = fadeIn * pow(max(subRem, 0.0001), 1.15) * step(0.0005, subRem);
    float washEnv = fadeIn * pow(max(subRem, 0.0001), 1.65) * step(0.0005, subRem);

    // Subtle perimeter impact bloom (0.24 cap avoids double-flash over active 0.88)
    float igniteEnv = subEdgeSurge * pow(max(subRem, 0.0001), 1.35) * step(0.0005, subRem);
    float igniteAlpha = edgeFalloff(dPerimPx, 32.0 * scale) * igniteEnv * 0.24;

    // Brief Caret Ignition Pinpoint Halo (0–180ms out of 1150ms => subProg in [0.0, 0.1565])
    float sparkNorm = clamp(subProg / 0.1565, 0.0, 1.0);
    float sparkEnv = smoothstep(0.0, 0.18, sparkNorm) * (1.0 - smoothstep(0.28, 1.0, sparkNorm));
    float sparkR = mix(14.0, 34.0, sparkNorm) * scale;
    float sSpark = subDOrig / max(sparkR, 1.0);
    float sparkAlpha = exp(-sSpark * sSpark * 1.65) * sparkEnv * 0.48;
    const vec3 cSparkAmber = vec3(0.9843, 0.5725, 0.2353); // #fb923c Fresnel Amber
    const vec3 cSparkIvory = vec3(0.9529, 0.9020, 0.8392); // #f3e6d6 Warm Ivory
    vec3 cSpark = mix(cSparkIvory, cSparkAmber, smoothstep(0.0, 0.72, sSpark));

    float radNorm = clamp(subDOrig / subMaxDist, 0.0, 1.0);
    float chromaU = clamp(0.58 * radNorm + 0.42 * subProg, 0.0, 1.0);
    vec3 cWarmCold = warmKeyColdEcho(chromaU);
    vec3 cSiriWave = siriPalette(huePhase + 0.16 * subProg + 0.28 * radNorm);
    vec3 cWave = mix(cWarmCold, cSiriWave, smoothstep(0.32, 0.88, radNorm));
    vec3 cWash = mix(warmKeyColdEcho(chromaU * 0.82), baseCol, 0.35);

    float waveAlpha = frontGlow * frontEnv * 0.34;
    float washAlpha = washMask * washEnv * 0.11;

    col += min(cWave * 1.08, vec3(1.0)) * waveAlpha
         + cWash * washAlpha
         + baseCol * igniteAlpha
         + cSpark * sparkAlpha;
    alpha += waveAlpha + washAlpha + igniteAlpha + sparkAlpha;
  }

  // Strict premultiplied-alpha invariant with hue preservation (rgb <= alpha)
  float effVis = introOnly ? introWeight : vis;
  alpha = clamp(alpha * effVis, 0.0, 1.0);
  col = max(col * effVis, vec3(0.0));
  float maxC = max(col.r, max(col.g, col.b));
  if (maxC > alpha && maxC > 0.0001) {
    col *= (alpha / maxC);
  }

  gl_FragColor = vec4(col, alpha);
}
`;

const AMBIENT_INTENSITY = 0.0;
const ACTIVE_INTENSITY = 1.0;
const OPEN_WAVE_DURATION_MS = 1250;
const CLOSE_WAVE_DURATION_MS = 920;
const SUBMIT_WAVE_DURATION_MS = 1150;
const INTRO_WAVE_DURATION_MS = 920;
const PHASE_WRAP = 628.3185307;

export class OracleAura {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.program = null;
    this.vbo = null;
    this.uniforms = null;

    this._state = 'idle';
    this._targetVisibility = 0.0;
    this._targetIntensity = AMBIENT_INTENSITY;
    this._curVisibility = 0.0;
    this._curIntensity = AMBIENT_INTENSITY;
    this._phase = 0.0;
    this._dpr = 1.0;
    this._openWaveStartMs = -1;
    this._closeWaveStartMs = -1;
    this._submitWaveStartMs = -1;
    this._introWaveStartMs = -1;
    this._introWaveDurationMs = INTRO_WAVE_DURATION_MS;
    this._introMaxDist = 1.0;
    this._introOnProgress = null;
    this._introOnComplete = null;
    this._closeStartVis = 1.0;
    this._originX = -1;
    this._originY = -1;
    this._submitOriginX = -1;
    this._submitOriginY = -1;
    this._submitBaseInten = AMBIENT_INTENSITY;

    this._rafId = 0;
    this._lastMs = 0;
    this._contextLost = false;
    this._cssW = 1;
    this._cssH = 1;
    this._posLoc = -1;
    this._stripVbo = null;
    this._activeVbo = null;
    this._wasWaveFrame = false;

    this._motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this._reducedMotion = Boolean(this._motionQuery && this._motionQuery.matches);

    this._onResize = this._resize.bind(this);
    this._onFrame = this._frame.bind(this);
    this._onContextLost = this._handleContextLost.bind(this);
    this._onContextRestored = this._handleContextRestored.bind(this);
    this._onVisibilityChange = () => {
      if (!this.gl || this._contextLost) return;
      if (document.hidden) {
        this._stopLoop();
      } else if (
        this._curVisibility > 0.0005 ||
        this._targetVisibility > 0.0 ||
        this._openWaveStartMs >= 0 ||
        this._closeWaveStartMs >= 0 ||
        this._submitWaveStartMs >= 0 ||
        this._introWaveStartMs >= 0
      ) {
        this._ensureLoop();
      }
    };
    this._onMotionChange = (e) => {
      this._reducedMotion = e.matches;
      if (this._reducedMotion) {
        this._openWaveStartMs = -1;
        this._closeWaveStartMs = -1;
        this._submitWaveStartMs = -1;
        this.cancelIntroWave({ silent: false });
      }
    };

    if (!this.canvas) return;
    if (!this._initWebGL()) return;

    this._bindEvents();
    this._resize();
  }

  _initWebGL() {
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    });

    if (!gl) return false;
    this.gl = gl;

    const vs = this._compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return false;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return false;
    }

    this.program = program;
    gl.useProgram(program);

    // Fullscreen single triangle avoids quad diagonal seam
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    this.vbo = vbo;

    // 4-edge perimeter strips VBO for steady-state ambient/active frames (skips dead center)
    this._stripVbo = gl.createBuffer();
    this._activeVbo = vbo;

    const posLoc = gl.getAttribLocation(program, 'aPosition');
    this._posLoc = posLoc;
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    this.uniforms = {
      uTime: gl.getUniformLocation(program, 'uTime'),
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uDpr: gl.getUniformLocation(program, 'uDpr'),
      uIntensity: gl.getUniformLocation(program, 'uIntensity'),
      uVisibility: gl.getUniformLocation(program, 'uVisibility'),
      uOpenWave: gl.getUniformLocation(program, 'uOpenWave'),
      uCloseWave: gl.getUniformLocation(program, 'uCloseWave'),
      uSubmitWave: gl.getUniformLocation(program, 'uSubmitWave'),
      uIntroWave: gl.getUniformLocation(program, 'uIntroWave'),
      uOrigin: gl.getUniformLocation(program, 'uOrigin'),
      uSubmitOrigin: gl.getUniformLocation(program, 'uSubmitOrigin'),
      uSubmitBaseInten: gl.getUniformLocation(program, 'uSubmitBaseInten'),
    };

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return true;
  }

  _compileShader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  _bindEvents() {
    window.addEventListener('resize', this._onResize, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this._onResize, { passive: true });
    }
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    if (this._motionQuery && typeof this._motionQuery.addEventListener === 'function') {
      this._motionQuery.addEventListener('change', this._onMotionChange);
    }
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  get isReady() {
    return Boolean(this.gl && !this._contextLost);
  }

  _handleContextLost(e) {
    e.preventDefault();
    this._contextLost = true;
    this.cancelIntroWave({ silent: false });
    this._stopLoop();
  }

  _handleContextRestored() {
    this._contextLost = false;
    if (this._initWebGL()) {
      this._resize();
      if (this._targetVisibility > 0 || this._curVisibility > 0.002 || this._closeWaveStartMs >= 0) {
        this._ensureLoop();
      }
    }
  }

  _resize() {
    if (!this.gl || this._contextLost) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width || window.innerWidth || 1;
    const cssH = rect.height || window.innerHeight || 1;
    // Soft laminar edge glow is visually identical at 0.5x CSS resolution (9x fewer pixels vs DPR 1.5)
    const RENDER_SCALE = 0.5;
    this._dpr = RENDER_SCALE;
    this._cssW = cssW;
    this._cssH = cssH;

    const w = Math.max(1, Math.round(cssW * RENDER_SCALE));
    const h = Math.max(1, Math.round(cssH * RENDER_SCALE));

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
    this._updateStripGeometry(cssW, cssH);
  }

  _updateStripGeometry(cssW, cssH) {
    if (!this.gl || !this._stripVbo) return;
    // 104px CSS band exceeds worst-case 8-bit zero cutoff (91.3px) with >12px safety margin
    const STRIP_BAND_CSS_PX = 104.0;
    const bx = Math.min(1.0, (STRIP_BAND_CSS_PX / Math.max(cssW, 1)) * 2.0);
    const by = Math.min(1.0, (STRIP_BAND_CSS_PX / Math.max(cssH, 1)) * 2.0);
    const xL = -1.0 + bx;
    const xR = 1.0 - bx;
    const yB = -1.0 + by;
    const yT = 1.0 - by;
    const verts = new Float32Array([
      // Top strip (full width)
      -1, yT, 1, yT, 1, 1, -1, yT, 1, 1, -1, 1,
      // Bottom strip (full width)
      -1, -1, 1, -1, 1, yB, -1, -1, 1, yB, -1, yB,
      // Left strip (between yB and yT)
      -1, yB, xL, yB, xL, yT, -1, yB, xL, yT, -1, yT,
      // Right strip (between yB and yT)
      xR, yB, 1, yB, 1, yT, xR, yB, 1, yT, xR, yT,
    ]);
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this._stripVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    this._activeVbo = null;
  }

  _setOrigin(origin) {
    const rect = this.canvas.getBoundingClientRect();
    if (origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)) {
      this._originX = origin.x - rect.left;
      this._originY = origin.y - rect.top;
    } else {
      this._originX = (rect.width || window.innerWidth || 1) * 0.5;
      this._originY = (rect.height || window.innerHeight || 1) * 0.5;
    }
  }

  _setSubmitOrigin(origin) {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width || window.innerWidth || 1;
    const cssH = rect.height || window.innerHeight || 1;
    if (origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)) {
      this._submitOriginX = origin.x - rect.left;
      this._submitOriginY = origin.y - rect.top;
    } else {
      this._submitOriginX = cssW * 0.5;
      this._submitOriginY = cssH * 0.45;
    }
  }

  setState(state) {
    this._state = state;
    if (state === 'active') {
      this._targetVisibility = 1.0;
      this._targetIntensity = ACTIVE_INTENSITY;
      this._closeWaveStartMs = -1;
    } else if (state === 'ambient') {
      this._targetVisibility = 1.0;
      this._targetIntensity = AMBIENT_INTENSITY;
      this._closeWaveStartMs = -1;
    } else {
      this._targetVisibility = 0.0;
      this._targetIntensity = AMBIENT_INTENSITY;
      this._openWaveStartMs = -1;
      this._submitWaveStartMs = -1;
    }

    if (
      this.gl &&
      !this._contextLost &&
      (this._targetVisibility > 0 || this._curVisibility > 0.002 || this._closeWaveStartMs >= 0)
    ) {
      this._resize();
      this._ensureLoop();
    }
  }

  cancelIntroWave({ silent = true } = {}) {
    const cb = silent ? null : this._introOnComplete;
    this._introWaveStartMs = -1;
    this._introOnProgress = null;
    this._introOnComplete = null;
    if (typeof cb === 'function') {
      try { cb(); } catch (_) {}
    }
  }

  triggerIntroWave(origin, { durationMs = INTRO_WAVE_DURATION_MS, onProgress = null, onComplete = null } = {}) {
    if (this._reducedMotion || !this.gl || this._contextLost) return false;
    this._resize();
    this._setOrigin(origin);
    this._introWaveDurationMs = Math.max(200, Number(durationMs) || INTRO_WAVE_DURATION_MS);
    this._introOnProgress = onProgress;
    this._introOnComplete = onComplete;
    this._openWaveStartMs = -1;
    this._closeWaveStartMs = -1;
    this._submitWaveStartMs = -1;
    // Sentinel 0: latched to the first rAF timestamp in _frame() so elapsed is never negative
    this._introWaveStartMs = 0;
    this._ensureLoop();
    return true;
  }

  triggerActivationWave(origin) {
    this.cancelIntroWave({ silent: false });
    if (this._reducedMotion) return;
    this._setOrigin(origin);
    this._closeWaveStartMs = -1;
    this._submitWaveStartMs = -1;
    this._openWaveStartMs = performance.now();
    if (this.gl && !this._contextLost) {
      this._resize();
      this._ensureLoop();
    }
  }

  triggerSubmitWave(origin) {
    if (this._reducedMotion) return;
    this._setSubmitOrigin(origin);
    // Cancel any overlapping open/close wave to prevent additive whiteout
    this._openWaveStartMs = -1;
    this._closeWaveStartMs = -1;
    this._submitBaseInten = this._curIntensity;
    this._submitWaveStartMs = performance.now();
    if (this.gl && !this._contextLost) {
      this._resize();
      this._ensureLoop();
    }
  }

  triggerDeactivationWave(origin) {
    if (this._reducedMotion) return;
    if (this._curVisibility <= 0.01) return;
    this._setOrigin(origin);
    this._openWaveStartMs = -1;
    this._submitWaveStartMs = -1;
    this._closeStartVis = Math.min(Math.max(this._curVisibility, 0.05), 1.0);
    this._closeWaveStartMs = performance.now();
    if (this.gl && !this._contextLost) {
      this._resize();
      this._ensureLoop();
    }
  }

  _ensureLoop() {
    if (this._rafId) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this._lastMs = performance.now();
    this._rafId = requestAnimationFrame(this._onFrame);
  }

  _stopLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
  }

  _frame(nowMs) {
    this._rafId = 0;
    if (!this.gl || this._contextLost) return;

    const dt = Math.min(Math.max((nowMs - this._lastMs) * 0.001, 0.0), 0.05);
    this._lastMs = nowMs;

    // Decaying closing retraction pulse (1.0 -> 0.0 over 920ms)
    let closeWave = 0.0;
    if (!this._reducedMotion && this._closeWaveStartMs >= 0) {
      const elapsed = nowMs - this._closeWaveStartMs;
      if (elapsed < CLOSE_WAVE_DURATION_MS) {
        closeWave = 1.0 - elapsed / CLOSE_WAVE_DURATION_MS;
      } else {
        this._closeWaveStartMs = -1;
        if (this._targetVisibility <= 0.0) {
          this._curVisibility = 0.0;
        }
      }
    }

    // Smooth exponential damping for visibility and intensity
    if (closeWave > 0.001 && this._targetVisibility <= 0.0) {
      // Hold visibility while the shader's inward radial envelope extinguishes light to 0
      this._curVisibility = this._closeStartVis;
    } else {
      const visRate = this._targetVisibility > this._curVisibility ? 11.0 : 4.2;
      this._curVisibility += (this._targetVisibility - this._curVisibility) * (1.0 - Math.exp(-visRate * dt));
    }

    const intRate = this._targetIntensity > this._curIntensity ? 6.0 : 3.2;
    this._curIntensity += (this._targetIntensity - this._curIntensity) * (1.0 - Math.exp(-intRate * dt));

    // Integrate laminar glide phase smoothly on CPU (unhurried 0.16 -> alive 0.44 rad/s)
    if (!this._reducedMotion) {
      const flowSpeed = 0.16 + 0.28 * this._curIntensity;
      this._phase = (this._phase + dt * flowSpeed) % PHASE_WRAP;
    }

    // Decaying opening activation pulse (1.0 -> 0.0 over 1250ms)
    let openWave = 0.0;
    if (!this._reducedMotion && this._openWaveStartMs >= 0) {
      const elapsed = nowMs - this._openWaveStartMs;
      if (elapsed < OPEN_WAVE_DURATION_MS) {
        openWave = 1.0 - elapsed / OPEN_WAVE_DURATION_MS;
      } else {
        this._openWaveStartMs = -1;
      }
    }

    // Decaying caret point-source submit shockwave (1.0 -> 0.0 over 1150ms)
    let submitWave = 0.0;
    if (!this._reducedMotion && this._submitWaveStartMs >= 0) {
      const elapsed = nowMs - this._submitWaveStartMs;
      if (elapsed < SUBMIT_WAVE_DURATION_MS) {
        submitWave = 1.0 - elapsed / SUBMIT_WAVE_DURATION_MS;
      } else {
        this._submitWaveStartMs = -1;
      }
    }

    // Decaying one-shot page-entry reveal wave (1.0 -> 0.0)
    let introWave = 0.0;
    let introCompleted = false;
    if (!this._reducedMotion && this._introWaveStartMs >= 0) {
      if (this._introWaveStartMs === 0) {
        this._introWaveStartMs = nowMs;
      }
      const elapsed = Math.max(0, nowMs - this._introWaveStartMs);
      if (elapsed < this._introWaveDurationMs) {
        introWave = 1.0 - elapsed / this._introWaveDurationMs;
      } else {
        this._introWaveStartMs = -1;
        introCompleted = true;
      }
    }

    const gl = this.gl;
    const u = this.uniforms;
    gl.uniform1f(u.uTime, this._phase);
    gl.uniform2f(u.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uDpr, this._dpr);
    gl.uniform1f(u.uIntensity, this._curIntensity);
    const cssW = this._cssW || (this.canvas.width / Math.max(this._dpr, 0.25));
    const cssH = this._cssH || (this.canvas.height / Math.max(this._dpr, 0.25));
    const ox = this._originX >= 0 ? this._originX : cssW * 0.5;
    const oy = this._originY >= 0 ? this._originY : cssH * 0.5;
    const sx = this._submitOriginX >= 0 ? this._submitOriginX : cssW * 0.5;
    const sy = this._submitOriginY >= 0 ? this._submitOriginY : cssH * 0.45;
    gl.uniform1f(u.uVisibility, this._curVisibility);
    gl.uniform1f(u.uOpenWave, openWave);
    gl.uniform1f(u.uCloseWave, closeWave);
    gl.uniform1f(u.uSubmitWave, submitWave);
    gl.uniform1f(u.uIntroWave, introWave);
    gl.uniform2f(u.uOrigin, ox, oy);
    gl.uniform2f(u.uSubmitOrigin, sx, sy);
    gl.uniform1f(u.uSubmitBaseInten, this._submitBaseInten);

    // Use fullscreen triangle only during radial wave transitions; 4-edge strips in steady-state
    const isWaveFrame =
      openWave > 0.001 || closeWave > 0.001 || submitWave > 0.001 || introWave > 0.001;
    if (!isWaveFrame && this._wasWaveFrame) {
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    this._wasWaveFrame = isWaveFrame;

    const targetVbo = isWaveFrame ? this.vbo : this._stripVbo;
    if (this._activeVbo !== targetVbo) {
      gl.bindBuffer(gl.ARRAY_BUFFER, targetVbo);
      gl.vertexAttribPointer(this._posLoc, 2, gl.FLOAT, false, 0, 0);
      this._activeVbo = targetVbo;
    }
    gl.drawArrays(gl.TRIANGLES, 0, isWaveFrame ? 3 : 24);

    if (introWave > 0.001 && typeof this._introOnProgress === 'function') {
      const prog = Math.min(Math.max(1.0 - introWave, 0.0), 1.0);
      const rem = 1.0 - prog;
      const quadOut = 1.0 - rem * rem;
      const sCurve = prog * prog * (3.0 - 2.0 * prog);
      const easeOut = sCurve + (quadOut - sCurve) * 0.58;
      const farX = Math.max(ox, cssW - ox);
      const farY = Math.max(oy, cssH - oy);
      const liveMaxDist = Math.max(Math.hypot(farX, farY), 1.0);
      this._introOnProgress({ prog, easeOut, maxDist: liveMaxDist, originX: ox, originY: oy });
    } else if (introCompleted) {
      const cb = this._introOnComplete;
      this._introOnProgress = null;
      this._introOnComplete = null;
      if (typeof cb === 'function') cb();
    }

    if (
      this._curVisibility > 0.0005 ||
      this._targetVisibility > 0.0 ||
      openWave > 0.001 ||
      closeWave > 0.001 ||
      submitWave > 0.001 ||
      introWave > 0.001
    ) {
      this._rafId = requestAnimationFrame(this._onFrame);
    } else {
      this._curVisibility = 0.0;
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }
}

export default OracleAura;
