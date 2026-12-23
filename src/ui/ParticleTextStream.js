/**
 * ParticleTextStream — Quantum Particle-to-Glyph Streaming Text Engine
 *
 * Every streaming token in FRONTIER AI materializes out of swirling
 * starlight, electric cyan, and plasma amber micro-particles that converge
 * directly onto the rasterized strokes of each word or CJK character,
 * then crystallize seamlessly into razor-sharp selectable DOM typography.
 *
 * Architecture:
 * - Fixed-capacity SoA ring buffer (0 heap allocations per frame, O(1) overflow)
 * - 256-entry Uint16Array glyph-point LRU cache (skips repeat fillText/getImageData)
 * - 3-bucket pre-partitioned draw pass with batched ctx.rect() + single ctx.fill()
 * - Visibility-aware rAF pause/resume & DPR-change-safe canvas sizing
 */

function smootherstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

const BUCKET_STROKE = [
  'rgba(216, 228, 237, 0.86)', // 0: glacial starlight (exact handoff match to #d8e4ed)
  'rgba(56, 189, 248, 0.72)',  // 1: restrained Aether cyan seed
  'rgba(232, 173, 126, 0.68)', // 2: muted Fresnel amber whisper
];

const BUCKET_FILL = [
  'rgba(216, 228, 237, 0.94)',
  'rgba(142, 202, 230, 0.90)', // frosted aqua-ice condensation
  'rgba(243, 230, 214, 0.84)', // warm alabaster micro-glint
];

const PAD_X = 36;
const PAD_Y = 28;
const CONDENSE_DURATION = 0.42; // seconds for particles -> solid glyph
const MAX_ACTIVE_PARTICLES = 1600;
const GLYPH_CACHE_MAX = 256;
const HEAD_EMBER_COUNT = 18;

const TOKENIZE_REGEX = /(\s+|[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef\u{20000}-\u{2ffff}]|[^\s\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef\u{20000}-\u{2ffff}]+)/gu;

/**
 * Tokenize mixed English & CJK streaming deltas into crisp visual units:
 * - CJK characters in 1-2 char clusters so Chinese streams smoothly char-by-char
 * - Latin words as cohesive units
 * - Whitespace preserved verbatim
 */
function tokenizeChunk(chunk) {
  return chunk.match(TOKENIZE_REGEX) || [chunk];
}

export class ParticleTextStream {
  constructor(stageEl, answerEl, canvasEl) {
    this.stageEl = stageEl;
    this.answerEl = answerEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d', { alpha: true }) : null;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.stageW = 0;
    this.stageH = 0;
    this.totalW = 0;
    this.totalH = 0;

    this.isStreaming = false;
    this.rafId = null;
    this.lastTime = 0;
    this.clock = 0;
    this._disposed = false;

    // Active condensing token entries
    this.tokens = [];

    // Fixed-capacity SoA ring buffer (0 heap allocations/frame during streaming)
    const cap = MAX_ACTIVE_PARTICLES;
    this._cap = cap;
    this._head = 0;
    this._count = 0;
    this._sx = new Float32Array(cap);
    this._sy = new Float32Array(cap);
    this._cx = new Float32Array(cap);
    this._cy = new Float32Array(cap);
    this._dx = new Float32Array(cap);
    this._dy = new Float32Array(cap);
    this._px = new Float32Array(cap);
    this._py = new Float32Array(cap);
    this._age = new Float32Array(cap);
    this._duration = new Float32Array(cap);
    this._size = new Float32Array(cap);
    this._swirl = new Float32Array(cap);
    this._phase = new Float32Array(cap);
    this._freq = new Float32Array(cap);
    this._bucket = new Uint8Array(cap);

    // Pre-allocated bucket index lists & dot batch scratch
    this._bucketIdx = [new Int16Array(cap), new Int16Array(cap), new Int16Array(cap)];
    this._bucketCounts = new Int32Array(3);
    this._dotX = new Float32Array(cap);
    this._dotY = new Float32Array(cap);
    this._dotS = new Float32Array(cap);

    // Living quantum emitter head (SoA embers)
    this.headX = 12;
    this.headY = 18;
    this.targetHeadX = 12;
    this.targetHeadY = 18;
    this.headAlpha = 0;
    this._heAngle = new Float32Array(HEAD_EMBER_COUNT);
    this._heRadius = new Float32Array(HEAD_EMBER_COUNT);
    this._heSpeed = new Float32Array(HEAD_EMBER_COUNT);
    this._heSize = new Float32Array(HEAD_EMBER_COUNT);
    this._heBucket = new Uint8Array(HEAD_EMBER_COUNT);
    for (let i = 0; i < HEAD_EMBER_COUNT; i++) {
      this._heAngle[i] = (i / HEAD_EMBER_COUNT) * Math.PI * 2;
      this._heRadius[i] = 3 + (i % 5) * 2.4;
      this._heSpeed[i] = 2.4 + (i % 4) * 0.9;
      this._heSize[i] = 1.0 + (i % 3) * 0.45;
      this._heBucket[i] = i % 5 === 0 ? 2 : i % 2 === 0 ? 1 : 0;
    }

    // Reusable offscreen scratch canvas + 256-entry glyph-point LRU cache
    this._scratch = document.createElement('canvas');
    this._scratchCtx = this._scratch.getContext('2d', { willReadFrequently: true });
    this._glyphCache = new Map();

    this._motionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotion = Boolean(this._motionQuery && this._motionQuery.matches);

    this._onMotionChange = (e) => {
      if (this._disposed) return;
      this.reducedMotion = Boolean(e.matches);
      if (this.reducedMotion) {
        for (let i = 0; i < this.tokens.length; i++) {
          const t = this.tokens[i];
          t.el.classList.add('is-solid');
          t.el.style.opacity = '';
          t.el.style.textShadow = '';
        }
        this.tokens.length = 0;
        this._head = 0;
        this._count = 0;
        this.headAlpha = 0;
        this._clearCanvas();
        this._stopLoop();
      } else if (this.isStreaming) {
        this._ensureLoop();
      }
    };
    if (this._motionQuery && typeof this._motionQuery.addEventListener === 'function') {
      this._motionQuery.addEventListener('change', this._onMotionChange);
    }

    this._resizeObserver = null;
    this._resizeRafId = null;
    if (typeof ResizeObserver !== 'undefined' && this.stageEl) {
      this._resizeObserver = new ResizeObserver(() => {
        if (this._disposed || this._resizeRafId !== null) return;
        this._resizeRafId = requestAnimationFrame(() => {
          this._resizeRafId = null;
          if (!this._disposed) this._syncCanvasSize();
        });
      });
      this._resizeObserver.observe(this.stageEl);
    }

    this._onVisibilityChange = () => {
      if (this._disposed) return;
      if (document.hidden) {
        this._stopLoop();
      } else if (
        !this.reducedMotion &&
        (this.isStreaming || this._count > 0 || this.tokens.length > 0 || this.headAlpha > 0.02)
      ) {
        this._ensureLoop();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    }
  }

  reset() {
    this.isStreaming = false;
    this._stopLoop();
    this.tokens.length = 0;
    this._head = 0;
    this._count = 0;
    this.headAlpha = 0;
    this.headX = 12;
    this.headY = 18;
    this.targetHeadX = 12;
    this.targetHeadY = 18;
    if (this.answerEl) this.answerEl.innerHTML = '';
    this._clearCanvas();
    this.stageW = 0;
    this.stageH = 0;
  }

  startStreaming() {
    this.reset();
    this.isStreaming = true;
    this._syncCanvasSize();
    if (!this.reducedMotion) {
      this._ensureLoop();
    }
  }

  finish() {
    this.isStreaming = false;
    // Let any in-flight particles finish condensing smoothly, then loop auto-sleeps
    if (this.reducedMotion) {
      for (let i = 0; i < this.tokens.length; i++) {
        const t = this.tokens[i];
        t.el.classList.add('is-solid');
        t.el.style.opacity = '';
        t.el.style.textShadow = '';
      }
      this.tokens.length = 0;
      this._stopLoop();
    }
  }

  setStatic(text) {
    this.reset();
    if (!this.answerEl) return;
    this.answerEl.textContent = String(text || '');
  }

  append(chunk) {
    if (!chunk || !this.answerEl) return;

    const pieces = tokenizeChunk(chunk);
    const createdSpans = [];
    const frag = document.createDocumentFragment();

    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      if (/^\s+$/.test(piece)) {
        frag.appendChild(document.createTextNode(piece));
      } else {
        const span = document.createElement('span');
        span.className = this.reducedMotion ? 'frontier-ptoken is-solid' : 'frontier-ptoken';
        span.textContent = piece;
        frag.appendChild(span);
        createdSpans.push({ el: span, text: piece });
      }
    }

    this.answerEl.appendChild(frag);
    if (this.reducedMotion || !this.ctx || !createdSpans.length) return;

    this._syncCanvasSize();

    const style = window.getComputedStyle(this.answerEl);
    const fontStr = `${style.fontWeight || '400'} ${style.fontSize || '18px'} ${style.fontFamily || 'sans-serif'}`;
    const fontSize = parseFloat(style.fontSize) || 18;
    const stageRect = this.stageEl.getBoundingClientRect();

    for (let s = 0; s < createdSpans.length; s++) {
      const { el, text } = createdSpans[s];
      const rect = el.getBoundingClientRect();
      if (rect.width < 0.5 || rect.height < 0.5) {
        el.classList.add('is-solid');
        continue;
      }

      const relX = rect.left - stageRect.left;
      const relY = rect.top - stageRect.top;

      // Update quantum emitter target to leading edge of this token
      this.targetHeadX = relX + rect.width + 6;
      this.targetHeadY = relY + rect.height * 0.52;
      if (this.headAlpha < 0.05) {
        this.headX = Math.max(8, relX - 6);
        this.headY = this.targetHeadY;
      }

      this.tokens.push({
        el,
        age: -s * 0.022, // subtle cascade when a multi-word chunk arrives at once
        duration: CONDENSE_DURATION,
        done: false,
        lastGlowQ: -1,
      });

      this._spawnTokenParticles(text, relX, relY, rect.width, rect.height, fontStr, fontSize, s * 0.022);
    }

    this._ensureLoop();
  }

  _syncCanvasSize() {
    if (!this.stageEl || !this.canvas) return;
    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(120, Math.ceil(rect.width));
    const h = Math.max(56, Math.ceil(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    if (w === this.stageW && h <= this.stageH && this.totalW > 0 && nextDpr === this.dpr) return;

    this.stageW = w;
    this.stageH = Math.max(this.stageH, h);
    this.totalW = this.stageW + PAD_X * 2;
    this.totalH = this.stageH + PAD_Y * 2;
    this.dpr = nextDpr;

    this.canvas.width = Math.ceil(this.totalW * this.dpr);
    this.canvas.height = Math.ceil(this.totalH * this.dpr);
    this.canvas.style.width = `${this.totalW}px`;
    this.canvas.style.height = `${this.totalH}px`;
    this.canvas.style.left = `${-PAD_X}px`;
    this.canvas.style.top = `${-PAD_Y}px`;
  }

  _sampleGlyphPoints(text, boxW, boxH, fontStr, fontSize) {
    const step = fontSize >= 18 ? 2 : 1;
    const cacheKey = `${text}\0${fontStr}\0${Math.round(fontSize * 10)}\0${step}`;
    const cached = this._glyphCache.get(cacheKey);
    if (cached) {
      // LRU promote
      this._glyphCache.delete(cacheKey);
      this._glyphCache.set(cacheKey, cached);
      return cached;
    }

    const w = Math.max(4, Math.ceil(boxW + 4));
    const h = Math.max(4, Math.ceil(boxH + 4));
    if (this._scratch.width < w) this._scratch.width = w;
    if (this._scratch.height < h) this._scratch.height = h;

    const ctx = this._scratchCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.font = fontStr;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, 1, h * 0.52);

    const img = ctx.getImageData(0, 0, w, h).data;
    const pts = [];

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (img[(y * w + x) * 4 + 3] > 88) {
          pts.push(x, y);
        }
      }
    }

    // Budget points per token so even fast bursts stay silky at 120fps
    const isShort = text.length <= 2;
    const maxPts = isShort ? 26 : Math.min(54, 18 + text.length * 5);
    const totalPts = pts.length >> 1;

    let packed;
    if (totalPts <= maxPts) {
      packed = new Uint16Array(pts.length);
      for (let i = 0; i < pts.length; i++) packed[i] = pts[i];
    } else {
      packed = new Uint16Array(maxPts * 2);
      const stride = totalPts / maxPts;
      for (let i = 0; i < maxPts; i++) {
        const idx = Math.floor(i * stride) * 2;
        packed[i * 2] = pts[idx];
        packed[i * 2 + 1] = pts[idx + 1];
      }
    }

    if (this._glyphCache.size >= GLYPH_CACHE_MAX) {
      const oldestKey = this._glyphCache.keys().next().value;
      this._glyphCache.delete(oldestKey);
    }
    this._glyphCache.set(cacheKey, packed);
    return packed;
  }

  _spawnTokenParticles(text, relX, relY, boxW, boxH, fontStr, fontSize, staggerDelay) {
    const pts = this._sampleGlyphPoints(text, boxW, boxH, fontStr, fontSize);
    const numPts = pts.length >> 1;
    if (numPts === 0) return;

    const cap = this._cap;
    // O(1) ring-buffer overflow drop
    const overflow = this._count + numPts - cap;
    if (overflow > 0) {
      const drop = overflow < this._count ? overflow : this._count;
      this._head = (this._head + drop) % cap;
      this._count -= drop;
    }

    const limit = numPts < cap ? numPts : cap;
    for (let i = 0; i < limit; i++) {
      const gx = pts[i * 2];
      const gy = pts[i * 2 + 1];
      const dx = PAD_X + relX + gx;
      const dy = PAD_Y + relY + gy;

      const r1 = Math.random();
      const r2 = Math.random();
      const r3 = Math.random();

      const angle = (r1 - 0.5) * Math.PI * 1.65;
      const dist = 14 + r2 * 28;
      const sx = dx + Math.cos(angle) * dist + 10 + r3 * 12;
      const sy = dy + Math.sin(angle) * dist * 0.78 + (r1 - 0.5) * 14;

      const cx = (sx + dx) * 0.5 + (r2 - 0.5) * 22;
      const cy = (sy + dy) * 0.5 + (r3 - 0.5) * 20;

      const normX = boxW > 1 ? gx / boxW : 0;
      const delay = staggerDelay + normX * 0.08 + r3 * 0.04;

      const slot = (this._head + this._count) % cap;
      this._sx[slot] = sx;
      this._sy[slot] = sy;
      this._cx[slot] = cx;
      this._cy[slot] = cy;
      this._dx[slot] = dx;
      this._dy[slot] = dy;
      this._px[slot] = sx;
      this._py[slot] = sy;
      this._age[slot] = -delay;
      this._duration[slot] = CONDENSE_DURATION * (0.86 + r2 * 0.24);
      this._size[slot] = 1.05 + r1 * 1.1;
      this._swirl[slot] = (r2 - 0.5) * 8.5;
      this._phase[slot] = r1 * Math.PI * 2;
      this._freq[slot] = 5.5 + r3 * 4.5;
      this._bucket[slot] = r1 < 0.20 ? 2 : r1 < 0.72 ? 1 : 0;
      this._count++;
    }
  }

  _ensureLoop() {
    if (this.rafId !== null || this._disposed) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.clock += dt;

      const alive = this._updateAndRender(dt);
      if (alive && !this._disposed && !(typeof document !== 'undefined' && document.hidden)) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
        if (!alive) this._clearCanvas();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _clearCanvas() {
    if (!this.ctx || !this.totalW || !this.totalH) return;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.totalW, this.totalH);
  }

  _updateAndRender(dt) {
    // 1. Advance DOM token crystallization & compact completed entries in-place
    let tokenWrite = 0;
    for (let i = 0; i < this.tokens.length; i++) {
      const t = this.tokens[i];
      if (t.done) continue;
      t.age += dt;
      if (t.age < 0) {
        this.tokens[tokenWrite++] = t;
        continue;
      }

      const p = t.age / t.duration;
      if (p >= 1) {
        t.done = true;
        t.el.classList.add('is-solid');
        t.el.style.opacity = '';
        t.el.style.textShadow = '';
      } else {
        this.tokens[tokenWrite++] = t;
        // Particles lead 0..0.22, DOM glyph crystallizes early 0.22..0.67 for crisp readability
        const reveal = smootherstep((p - 0.22) / 0.45);
        t.el.style.opacity = reveal.toFixed(3);
        const glow = Math.sin(Math.PI * reveal);
        const gq = glow > 0.04 ? Math.round(glow * 20) : 0;
        if (gq !== t.lastGlowQ) {
          t.lastGlowQ = gq;
          if (gq > 0) {
            const gVal = gq * 0.05;
            t.el.style.textShadow = `0 0 ${(10 * gVal).toFixed(1)}px rgba(142, 202, 230, ${(0.42 * gVal).toFixed(2)}), 0 1px 14px rgba(4, 7, 12, 0.75)`;
          } else {
            t.el.style.textShadow = '';
          }
        }
      }
    }
    this.tokens.length = tokenWrite;

    // 2. Smoothly track quantum emitter head
    const headDamp = 1 - Math.exp(-16 * dt);
    this.headX += (this.targetHeadX - this.headX) * headDamp;
    this.headY += (this.targetHeadY - this.headY) * headDamp;
    const targetAlpha = this.isStreaming ? 1 : 0;
    this.headAlpha += (targetAlpha - this.headAlpha) * (1 - Math.exp(-9 * dt));

    // 3. Advance, compact ring buffer & partition live visible indices by bucket in 1 pass
    const ctx = this.ctx;
    if (!ctx || !this.totalW || !this.totalH) {
      return this.isStreaming || tokenWrite > 0;
    }

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.totalW, this.totalH);

    const cap = this._cap;
    const head = this._head;
    const count = this._count;
    const sx = this._sx, sy = this._sy;
    const cx = this._cx, cy = this._cy;
    const dx = this._dx, dy = this._dy;
    const px = this._px, py = this._py;
    const age = this._age, duration = this._duration;
    const size = this._size, swirl = this._swirl;
    const phase = this._phase, freq = this._freq;
    const bucket = this._bucket;
    const bIdx0 = this._bucketIdx[0];
    const bIdx1 = this._bucketIdx[1];
    const bIdx2 = this._bucketIdx[2];
    let c0 = 0, c1 = 0, c2 = 0;

    let writeIdx = 0;
    for (let i = 0; i < count; i++) {
      const src = (head + i) % cap;
      const nextAge = age[src] + dt;
      if (nextAge < duration[src]) {
        const dst = (head + writeIdx) % cap;
        if (dst !== src) {
          sx[dst] = sx[src];
          sy[dst] = sy[src];
          cx[dst] = cx[src];
          cy[dst] = cy[src];
          dx[dst] = dx[src];
          dy[dst] = dy[src];
          px[dst] = px[src];
          py[dst] = py[src];
          duration[dst] = duration[src];
          size[dst] = size[src];
          swirl[dst] = swirl[src];
          phase[dst] = phase[src];
          freq[dst] = freq[src];
          bucket[dst] = bucket[src];
        }
        age[dst] = nextAge;
        if (nextAge >= 0) {
          const b = bucket[dst];
          if (b === 0) bIdx0[c0++] = dst;
          else if (b === 1) bIdx1[c1++] = dst;
          else bIdx2[c2++] = dst;
        }
        writeIdx++;
      }
    }
    this._count = writeIdx;
    if (writeIdx === 0) this._head = 0;

    this._bucketCounts[0] = c0;
    this._bucketCounts[1] = c1;
    this._bucketCounts[2] = c2;

    if (writeIdx > 0 || this.headAlpha > 0.02) {
      const dotX = this._dotX;
      const dotY = this._dotY;
      const dotS = this._dotS;
      const nowClock = this.clock;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let b = 0; b < 3; b++) {
        const bCount = this._bucketCounts[b];
        const hasHead = this.headAlpha > 0.02;
        if (bCount === 0 && !hasHead) continue;

        ctx.strokeStyle = BUCKET_STROKE[b];
        ctx.fillStyle = BUCKET_FILL[b];
        ctx.lineWidth = b === 1 ? 1.45 : 1.25;
        ctx.lineCap = 'round';

        const indices = this._bucketIdx[b];
        let hasStrokes = false;
        let dotCount = 0;

        if (bCount > 0) {
          ctx.beginPath();
          for (let k = 0; k < bCount; k++) {
            const idx = indices[k];
            const rawT = age[idx] / duration[idx];
            const t = smootherstep(rawT);
            const inv = 1 - t;

            const alpha =
              rawT < 0.14
                ? smootherstep(rawT / 0.14)
                : rawT > 0.55
                  ? 1 - smootherstep((rawT - 0.55) / 0.45)
                  : 1;
            if (alpha <= 0.02) continue;

            let x = inv * inv * sx[idx] + 2 * inv * t * cx[idx] + t * t * dx[idx];
            let y = inv * inv * sy[idx] + 2 * inv * t * cy[idx] + t * t * dy[idx];

            const energy = Math.sin(Math.PI * t);
            if (energy > 0.01) {
              const wave = nowClock * freq[idx] + phase[idx];
              x += Math.cos(wave) * swirl[idx] * energy;
              y += Math.sin(wave * 1.15) * swirl[idx] * 0.72 * energy;
            }

            const vx = x - px[idx];
            const vy = y - py[idx];
            const speedSq = vx * vx + vy * vy;

            if (speedSq > 2.2 && energy > 0.12 && alpha > 0.35) {
              ctx.moveTo(x - vx * 1.45, y - vy * 1.45);
              ctx.lineTo(x, y);
              hasStrokes = true;
            } else {
              dotX[dotCount] = x;
              dotY[dotCount] = y;
              dotS[dotCount] = size[idx] * (0.75 + 0.55 * alpha);
              dotCount++;
            }

            px[idx] = x;
            py[idx] = y;
          }

          if (hasStrokes) ctx.stroke();

          if (dotCount > 0) {
            ctx.beginPath();
            for (let k = 0; k < dotCount; k++) {
              const sz = dotS[k];
              ctx.rect(dotX[k] - sz * 0.5, dotY[k] - sz * 0.5, sz, sz);
            }
            ctx.fill();
          }
        }

        // Living micro-particle vortex at the streaming frontier (batched single fill per bucket)
        if (hasHead) {
          ctx.globalAlpha = this.headAlpha * 0.85;
          const hx = PAD_X + this.headX;
          const hy = PAD_Y + this.headY;
          ctx.beginPath();
          let hasHeadDots = false;
          for (let e = 0; e < HEAD_EMBER_COUNT; e++) {
            if (this._heBucket[e] !== b) continue;
            const baseAng = this._heAngle[e];
            const ang = baseAng + nowClock * this._heSpeed[e];
            const breathe = 0.75 + 0.35 * Math.sin(nowClock * 3.2 + baseAng);
            const r = this._heRadius[e] * breathe;
            const ex = hx + Math.cos(ang) * r;
            const ey = hy + Math.sin(ang * 1.2) * r * 0.8;
            const sz = this._heSize[e] * this.headAlpha;
            ctx.rect(ex - sz * 0.5, ey - sz * 0.5, sz, sz);
            hasHeadDots = true;
          }
          if (hasHeadDots) ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      ctx.restore();
    }

    return this.isStreaming || this._count > 0 || tokenWrite > 0 || this.headAlpha > 0.02;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.reset();
    if (typeof document !== 'undefined' && this._onVisibilityChange) {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    if (this._motionQuery && typeof this._motionQuery.removeEventListener === 'function') {
      this._motionQuery.removeEventListener('change', this._onMotionChange);
    }
    if (this._resizeRafId !== null) {
      cancelAnimationFrame(this._resizeRafId);
      this._resizeRafId = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    this._glyphCache.clear();
    if (this._scratch) {
      this._scratch.width = 0;
      this._scratch.height = 0;
    }
  }

  destroy() {
    this.dispose();
  }
}

export default ParticleTextStream;
