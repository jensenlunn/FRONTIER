/**
 * OracleAura — Borderless Apple Intelligence-style WebGL Liquid-Light Aura
 *
 * Renders an organic, borderless, domain-warped Simplex fBM liquid-light glow
 * along the viewport perimeter plus a full-screen chromatic activation wave
 * whenever FRONTIER Oracle opens.
 *
 * States:
 *  - 'idle'    : Oracle closed — fades smoothly to transparent and pauses RAF.
 *  - 'ambient' : Oracle open (before asking & after answering) — subtle living flow.
 *  - 'active'  : Query submitted through full answer completion — vivid surging flow.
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

uniform float uTime;        // Integrated liquid flow phase (CPU-accumulated for seamless speed changes)
uniform vec2  uResolution;  // Drawing buffer size in device pixels (width, height)
uniform float uIntensity;   // [0.0..1.0] — ~0.34 ambient, 1.0 active/generating
uniform float uVisibility;  // [0.0..1.0] — 0.0 closed/transparent, 1.0 open
uniform float uOpenWave;    // [0.0..1.0] — decaying pulse: 1.0 on open -> 0.0 over ~0.95s

// GLSL ES 1.00 safe 2D Simplex Noise (Ashima / Gustavson, no bitwise ops)
vec3 mod289v3(vec3 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec2 mod289v2(vec2 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec3 permute3(vec3 x) {
  return mod289v3(((x * 34.0) + 1.0) * x);
}

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,   // (3.0 - sqrt(3.0)) / 6.0
    0.366025403784439,   // 0.5 * (sqrt(3.0) - 1.0)
   -0.577350269189626,   // -1.0 + 2.0 * C.x
    0.024390243902439    // 1.0 / 41.0
  );

  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);

  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;

  i = mod289v2(i);
  vec3 p = permute3(
    permute3(i.y + vec3(0.0, i1.y, 1.0))
    + i.x + vec3(0.0, i1.x, 1.0)
  );

  vec3 m = max(
    0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
    0.0
  );
  m = m * m;
  m = m * m;

  vec3 x  = 2.0 * fract(p * C.www) - 1.0;
  vec3 h  = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;

  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);

  vec3 g;
  g.x  = a0.x  * x0.x   + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// 2-octave rotated fBM (organic liquid motion, mobile-friendly ALU budget)
float fbm2(vec2 p) {
  float v = 0.62 * snoise(p);
  vec2 r = vec2(
    1.62 * p.x - 1.18 * p.y + 11.7,
    1.18 * p.x + 1.62 * p.y - 7.3
  );
  v += 0.38 * snoise(r);
  return v;
}

// Seamless 6-stop Apple Intelligence liquid spectrum
vec3 applePalette(float t) {
  float p = fract(t) * 6.0;
  float idx = floor(p);
  float f = p - idx;
  float s = f * f * (3.0 - 2.0 * f);

  const vec3 c0 = vec3(0.0314, 0.5804, 1.0000); // #0894FF electric blue
  const vec3 c1 = vec3(0.4824, 0.3804, 1.0000); // #7B61FF indigo-violet
  const vec3 c2 = vec3(0.8471, 0.3608, 1.0000); // #D85CFF orchid-magenta
  const vec3 c3 = vec3(1.0000, 0.1804, 0.3882); // #FF2E63 coral-rose
  const vec3 c4 = vec3(1.0000, 0.5804, 0.1412); // #FF9424 solar amber
  const vec3 c5 = vec3(0.2196, 0.7412, 0.9725); // #38BDF8 cyan-ice

  if (idx < 1.0) return mix(c0, c1, s);
  if (idx < 2.0) return mix(c1, c2, s);
  if (idx < 3.0) return mix(c2, c3, s);
  if (idx < 4.0) return mix(c3, c4, s);
  if (idx < 5.0) return mix(c4, c5, s);
  return mix(c5, c0, s);
}

void main() {
  float vis = clamp(uVisibility, 0.0, 1.0);
  if (vis <= 0.001) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
    return;
  }

  vec2 res = max(uResolution, vec2(1.0));
  float minDim = min(res.x, res.y);
  vec2 halfExt = 0.5 * res / minDim;

  // Aspect-corrected coordinates centered at (0, 0) in shorter-dimension units
  vec2 p = (gl_FragCoord.xy - 0.5 * res) / minDim;
  float lenP = sqrt(max(dot(p, p), 0.0));
  vec2 dir = p / max(lenP, 0.0001);

  // Distances from all 4 viewport edges in shorter-dimension units
  float edgeL = gl_FragCoord.x / minDim;
  float edgeR = (res.x - gl_FragCoord.x) / minDim;
  float edgeB = gl_FragCoord.y / minDim;
  float edgeT = (res.y - gl_FragCoord.y) / minDim;

  // C-infinity Log-Sum-Exp smooth perimeter distance (no corner kink, no hard border)
  const float refW = 0.085;
  float invSum =
    exp(-edgeL / refW) +
    exp(-edgeR / refW) +
    exp(-edgeB / refW) +
    exp(-edgeT / refW);
  float dPerim = -log(max(invSum, 0.000001)) * refW;

  // Normalized elliptical distance to center (0 center, ~1 mid-edge, ~1.414 corner)
  vec2 nPos = p / max(halfExt, vec2(0.0001));
  float dCenter = sqrt(max(dot(nPos, nPos), 0.0));

  float inten = clamp(uIntensity, 0.0, 1.0);
  float openW = clamp(uOpenWave, 0.0, 1.0);
  float t = uTime;

  // Domain-warped 2D Simplex fBM for genuine liquid color advection
  vec2 ns = p * 1.65 + dir * 0.45;
  vec2 q = vec2(
    fbm2(ns + vec2( 0.35 * t, -0.27 * t)),
    fbm2(ns + vec2(-0.29 * t + 3.1, 0.31 * t + 1.9))
  );
  float warpAmt = mix(0.45, 0.80, inten);
  float flowField = fbm2(ns + warpAmt * q + vec2(0.19 * t, -0.23 * t));

  // Seamless travelling perimeter harmonic lobes (zero atan seam)
  float w1 = sin(dir.x * 3.0 + dir.y * 2.0 - t * 2.15 + q.x * 1.8);
  float w2 = sin(-dir.x * 2.0 + dir.y * 4.0 + t * 1.65 + q.y * 1.5);
  float lobeWave = 0.5 + 0.5 * (0.55 * w1 + 0.45 * w2);

  // Organic non-uniform inward lobe swelling
  float lobeReach = mix(0.032, 0.098, inten);
  float dMod = dPerim - lobeReach * (0.55 * flowField + 0.65 * lobeWave - 0.18);
  float dPos = max(dMod, 0.0);

  // Layer 1: Wide soft atmospheric bloom
  float widthWide = mix(0.115, 0.215, inten);
  float sWide = dPos / max(widthWide, 0.0001);
  float glowWide = exp(-sWide * (0.95 + 0.35 * sWide));

  // Layer 2: Soft luminous inner core (borderless shoulder, NO hard 2px ring)
  float widthCore = mix(0.034, 0.066, inten);
  float sCore = dPos / max(widthCore, 0.0001);
  float glowCore = exp(-sCore * (0.72 + 0.58 * sCore));
  glowCore *= 0.52 + 0.48 * smoothstep(-0.45, 0.65, flowField + 0.35 * w1);

  // Layer 3: Iridescent caustic filaments where warped liquid currents meet
  float ridge = exp(-4.8 * abs(flowField));
  float caustic = ridge * exp(-dPos / mix(0.085, 0.155, inten));

  // Flowing chromatic phase around perimeter + domain warp
  float huePhase =
    0.16 * (dir.x * 1.3 + dir.y * 1.1) +
    0.28 * flowField +
    0.14 * q.x +
    0.085 * t +
    0.16 * dPerim;

  vec3 cBase  = applePalette(huePhase);
  vec3 cShift = applePalette(huePhase + 0.18 + 0.08 * w2);
  vec3 cCore  = mix(cBase, cShift, 0.45) + vec3(0.22 * caustic);

  float ampWide    = mix(0.24, 0.64, inten);
  float ampCore    = mix(0.36, 0.94, inten);
  float ampCaustic = mix(0.14, 0.48, inten);

  vec3 col =
    cBase  * (glowWide * ampWide) +
    cCore  * (glowCore * ampCore) +
    cShift * (caustic  * ampCaustic);

  // Full-screen Apple Intelligence activation sweep on dialog open (uOpenWave: 1.0 -> 0.0)
  if (openW > 0.001) {
    float prog = 1.0 - openW;
    // Sweeps inward from viewport edges (1.42) to center (0.0), then retracts to edges (1.48)
    float sweepIn  = smoothstep(0.0, 0.48, prog);
    float sweepOut = smoothstep(0.42, 1.0, prog);
    float waveRadius = mix(1.42, 0.0, sweepIn) + mix(0.0, 1.48, sweepOut);

    float dWave = dCenter + 0.16 * flowField + 0.08 * q.y;
    float distToFront = abs(dWave - waveRadius);

    float envSin = sin(clamp(prog, 0.0, 1.0) * 3.14159265);
    float ringW = mix(0.38, 0.56, envSin);
    float sRing = distToFront / max(ringW, 0.0001);
    float waveRing = exp(-sRing * sRing * 1.45);

    float envelope = envSin * (0.74 + 0.26 * openW);
    float shimmer = 0.5 + 0.5 * sin(dCenter * 9.0 - prog * 14.0 + flowField * 3.2);
    // Lush full-screen chromatic wash capped to preserve dark glass text contrast
    float interiorWash = envelope * (0.11 + 0.075 * shimmer) * (1.0 - smoothstep(0.0, 1.45, dCenter) * 0.18);
    float edgeFlash = exp(-dPos / 0.18) * openW * openW * 0.48;

    vec3 cWave  = applePalette(huePhase + 0.35 * prog + 0.22 * dWave);
    vec3 cWave2 = applePalette(huePhase + 0.35 * prog + 0.22 * dWave + 0.15);
    float wMix  = mix(0.28 * envelope, 0.40 * envelope, 0.5 + 0.5 * w1);

    col += cWave  * (waveRing * wMix)
         + cWave2 * interiorWash
         + cBase  * edgeFlash;
  }

  // Soft HDR shoulder tone-map
  col = col / (vec3(1.0) + 0.42 * col);

  // Global visibility fade + strict premultiplied-alpha invariant (rgb <= alpha)
  col = clamp(col * vis, 0.0, 1.0);
  float alpha = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);

  gl_FragColor = vec4(col, alpha);
}
`;

const AMBIENT_INTENSITY = 0.34;
const ACTIVE_INTENSITY = 1.0;
const OPEN_WAVE_DURATION_MS = 950;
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
    this._openWaveStartMs = -1;

    this._rafId = 0;
    this._lastMs = 0;
    this._contextLost = false;

    this._motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this._reducedMotion = Boolean(this._motionQuery && this._motionQuery.matches);

    this._onResize = this._resize.bind(this);
    this._onFrame = this._frame.bind(this);
    this._onContextLost = this._handleContextLost.bind(this);
    this._onContextRestored = this._handleContextRestored.bind(this);
    this._onMotionChange = (e) => {
      this._reducedMotion = e.matches;
      if (this._reducedMotion) this._openWaveStartMs = -1;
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

    const posLoc = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    this.uniforms = {
      uTime: gl.getUniformLocation(program, 'uTime'),
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uIntensity: gl.getUniformLocation(program, 'uIntensity'),
      uVisibility: gl.getUniformLocation(program, 'uVisibility'),
      uOpenWave: gl.getUniformLocation(program, 'uOpenWave'),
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
  }

  _handleContextLost(e) {
    e.preventDefault();
    this._contextLost = true;
    this._stopLoop();
  }

  _handleContextRestored() {
    this._contextLost = false;
    if (this._initWebGL()) {
      this._resize();
      if (this._targetVisibility > 0 || this._curVisibility > 0.002) {
        this._ensureLoop();
      }
    }
  }

  _resize() {
    if (!this.gl || this._contextLost) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width || window.innerWidth || 1;
    const cssH = rect.height || window.innerHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }

  setState(state) {
    this._state = state;
    if (state === 'active') {
      this._targetVisibility = 1.0;
      this._targetIntensity = ACTIVE_INTENSITY;
    } else if (state === 'ambient') {
      this._targetVisibility = 1.0;
      this._targetIntensity = AMBIENT_INTENSITY;
    } else {
      this._targetVisibility = 0.0;
      this._targetIntensity = AMBIENT_INTENSITY;
      this._openWaveStartMs = -1;
    }

    if (this.gl && !this._contextLost && (this._targetVisibility > 0 || this._curVisibility > 0.002)) {
      this._resize();
      this._ensureLoop();
    }
  }

  triggerActivationWave() {
    if (this._reducedMotion) return;
    this._openWaveStartMs = performance.now();
    if (this.gl && !this._contextLost) {
      this._resize();
      this._ensureLoop();
    }
  }

  _ensureLoop() {
    if (this._rafId) return;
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

    // Smooth exponential damping for visibility and intensity
    const visRate = this._targetVisibility > this._curVisibility ? 7.0 : 4.2;
    const intRate = this._targetIntensity > this._curIntensity ? 6.5 : 3.2;
    this._curVisibility += (this._targetVisibility - this._curVisibility) * (1.0 - Math.exp(-visRate * dt));
    this._curIntensity += (this._targetIntensity - this._curIntensity) * (1.0 - Math.exp(-intRate * dt));

    // Integrate flow phase smoothly on CPU so intensity changes accelerate/decelerate cleanly
    if (!this._reducedMotion) {
      const flowSpeed = 0.28 + (0.88 - 0.28) * this._curIntensity;
      this._phase = (this._phase + dt * flowSpeed) % PHASE_WRAP;
    }

    // Decaying full-screen activation pulse (1.0 -> 0.0 over ~950ms)
    let openWave = 0.0;
    if (!this._reducedMotion && this._openWaveStartMs >= 0) {
      const elapsed = nowMs - this._openWaveStartMs;
      if (elapsed < OPEN_WAVE_DURATION_MS) {
        openWave = 1.0 - elapsed / OPEN_WAVE_DURATION_MS;
      } else {
        this._openWaveStartMs = -1;
      }
    }

    const gl = this.gl;
    const u = this.uniforms;
    gl.uniform1f(u.uTime, this._phase);
    gl.uniform2f(u.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uIntensity, this._curIntensity);
    gl.uniform1f(u.uVisibility, this._curVisibility);
    gl.uniform1f(u.uOpenWave, openWave);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (this._curVisibility > 0.002 || this._targetVisibility > 0.0) {
      this._rafId = requestAnimationFrame(this._onFrame);
    } else {
      this._curVisibility = 0.0;
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }
}

export default OracleAura;
