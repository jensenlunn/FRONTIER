/**
 * ParticleTextStream — Quantum Particle-to-Glyph Streaming Text Engine
 *
 * Every streaming token in FRONTIER Oracle materializes out of swirling
 * starlight, electric cyan, and plasma amber micro-particles that converge
 * directly onto the rasterized strokes of each word or CJK character,
 * then crystallize seamlessly into razor-sharp selectable DOM typography.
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
const CONDENSE_DURATION = 0.56; // seconds for particles -> solid glyph
const MAX_ACTIVE_PARTICLES = 1600;

/**
 * Tokenize mixed English & CJK streaming deltas into crisp visual units:
 * - CJK characters in 1-2 char clusters so Chinese streams smoothly char-by-char
 * - Latin words as cohesive units
 * - Whitespace preserved verbatim
 */
function tokenizeChunk(chunk) {
  const regex = /(\s+|[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]|[^\s\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]+)/g;
  return chunk.match(regex) || [chunk];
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

    // Active condensing token entries & particles
    this.tokens = [];
    this.particles = [];

    // Living quantum emitter head that leads the streaming frontier
    this.headX = 12;
    this.headY = 18;
    this.targetHeadX = 12;
    this.targetHeadY = 18;
    this.headAlpha = 0;
    this.headEmbers = [];
    for (let i = 0; i < 18; i++) {
      this.headEmbers.push({
        angle: (i / 18) * Math.PI * 2,
        radius: 3 + (i % 5) * 2.4,
        speed: 2.4 + (i % 4) * 0.9,
        size: 1.0 + (i % 3) * 0.45,
        bucket: i % 5 === 0 ? 2 : i % 2 === 0 ? 1 : 0,
      });
    }

    // Reusable offscreen scratch canvas for glyph stroke sampling
    this._scratch = document.createElement('canvas');
    this._scratchCtx = this._scratch.getContext('2d', { willReadFrequently: true });

    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  reset() {
    this.isStreaming = false;
    this._stopLoop();
    this.tokens = [];
    this.particles = [];
    this.headAlpha = 0;
    this.headX = 12;
    this.headY = 18;
    this.targetHeadX = 12;
    this.targetHeadY = 18;
    if (this.answerEl) this.answerEl.innerHTML = '';
    this._clearCanvas();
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
      for (const t of this.tokens) {
        t.el.classList.add('is-solid');
        t.el.style.opacity = '';
      }
      this.tokens = [];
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

    for (const piece of pieces) {
      if (/^\s+$/.test(piece)) {
        frag.appendChild(document.createTextNode(piece));
      } else {
        const span = document.createElement('span');
        span.className = this.reducedMotion ? 'oracle-ptoken is-solid' : 'oracle-ptoken';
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

      const tokenEntry = {
        el,
        age: -s * 0.022, // subtle cascade when a multi-word chunk arrives at once
        duration: CONDENSE_DURATION,
        done: false,
      };
      this.tokens.push(tokenEntry);

      this._spawnTokenParticles(text, relX, relY, rect.width, rect.height, fontStr, fontSize, s * 0.022);
    }

    this._ensureLoop();
  }

  _syncCanvasSize() {
    if (!this.stageEl || !this.canvas) return;
    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(120, Math.ceil(rect.width));
    const h = Math.max(56, Math.ceil(rect.height));

    if (w === this.stageW && h <= this.stageH && this.totalW > 0) return;

    this.stageW = w;
    this.stageH = Math.max(this.stageH, h);
    this.totalW = this.stageW + PAD_X * 2;
    this.totalH = this.stageH + PAD_Y * 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.ceil(this.totalW * this.dpr);
    this.canvas.height = Math.ceil(this.totalH * this.dpr);
    this.canvas.style.width = `${this.totalW}px`;
    this.canvas.style.height = `${this.totalH}px`;
    this.canvas.style.left = `${-PAD_X}px`;
    this.canvas.style.top = `${-PAD_Y}px`;
  }

  _sampleGlyphPoints(text, boxW, boxH, fontStr, fontSize) {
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
    const step = fontSize >= 18 ? 2 : 1;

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

    if (totalPts <= maxPts) return pts;

    const sampled = [];
    const stride = totalPts / maxPts;
    for (let i = 0; i < maxPts; i++) {
      const idx = Math.floor(i * stride) * 2;
      sampled.push(pts[idx], pts[idx + 1]);
    }
    return sampled;
  }

  _spawnTokenParticles(text, relX, relY, boxW, boxH, fontStr, fontSize, staggerDelay) {
    const pts = this._sampleGlyphPoints(text, boxW, boxH, fontStr, fontSize);
    const numPts = pts.length >> 1;
    if (numPts === 0) return;

    // Respect global particle cap by gracefully dropping oldest settled tail if flooded
    const overflow = this.particles.length + numPts - MAX_ACTIVE_PARTICLES;
    if (overflow > 0) {
      this.particles.splice(0, Math.min(overflow, this.particles.length));
    }

    for (let i = 0; i < numPts; i++) {
      const gx = pts[i * 2];
      const gy = pts[i * 2 + 1];
      const dx = PAD_X + relX + gx;
      const dy = PAD_Y + relY + gy;

      // Deterministic-feeling organic scatter emerging from ahead/around the glyph
      const r1 = Math.random();
      const r2 = Math.random();
      const r3 = Math.random();

      const angle = (r1 - 0.5) * Math.PI * 1.65;
      const dist = 14 + r2 * 28;
      const sx = dx + Math.cos(angle) * dist + 10 + r3 * 12;
      const sy = dy + Math.sin(angle) * dist * 0.78 + (r1 - 0.5) * 14;

      // Quadratic Bezier control point for silky curved orbital convergence
      const cx = (sx + dx) * 0.5 + (r2 - 0.5) * 22;
      const cy = (sy + dy) * 0.5 + (r3 - 0.5) * 20;

      const normX = boxW > 1 ? gx / boxW : 0;
      const delay = staggerDelay + normX * 0.08 + r3 * 0.04;

      this.particles.push({
        sx,
        sy,
        cx,
        cy,
        dx,
        dy,
        px: sx,
        py: sy,
        age: -delay,
        duration: CONDENSE_DURATION * (0.86 + r2 * 0.24),
        size: 1.05 + r1 * 1.1,
        swirl: (r2 - 0.5) * 8.5,
        phase: r1 * Math.PI * 2,
        freq: 5.5 + r3 * 4.5,
        bucket: r1 < 0.20 ? 2 : r1 < 0.72 ? 1 : 0,
      });
    }
  }

  _ensureLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.clock += dt;

      const alive = this._updateAndRender(dt);
      if (alive) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
        this._clearCanvas();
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
    // 1. Advance DOM token crystallization (cross-fade right as particles land)
    let activeTokens = 0;
    for (let i = 0; i < this.tokens.length; i++) {
      const t = this.tokens[i];
      if (t.done) continue;
      t.age += dt;
      if (t.age < 0) {
        activeTokens++;
        continue;
      }

      const p = t.age / t.duration;
      if (p >= 1) {
        t.done = true;
        t.el.classList.add('is-solid');
        t.el.style.opacity = '';
        t.el.style.textShadow = '';
      } else {
        activeTokens++;
        // Particles dominate 0..0.52, DOM glyph crystallizes smoothly 0.50..0.94
        const reveal = smootherstep((p - 0.50) / 0.44);
        t.el.style.opacity = reveal.toFixed(3);
        const glow = Math.sin(Math.PI * reveal);
        if (glow > 0.04) {
          t.el.style.textShadow = `0 0 ${(10 * glow).toFixed(1)}px rgba(142, 202, 230, ${(0.42 * glow).toFixed(2)}), 0 1px 14px rgba(4, 7, 12, 0.75)`;
        }
      }
    }
    if (activeTokens === 0 && this.tokens.length > 0) {
      this.tokens.length = 0;
    }

    // 2. Smoothly track quantum emitter head
    const headDamp = 1 - Math.exp(-16 * dt);
    this.headX += (this.targetHeadX - this.headX) * headDamp;
    this.headY += (this.targetHeadY - this.headY) * headDamp;
    const targetAlpha = this.isStreaming ? 1 : 0;
    this.headAlpha += (targetAlpha - this.headAlpha) * (1 - Math.exp(-9 * dt));

    // 3. Render particles in 3 batched color passes (zero per-particle stroke calls)
    const ctx = this.ctx;
    if (!ctx || !this.totalW || !this.totalH) {
      return this.isStreaming || activeTokens > 0;
    }

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.totalW, this.totalH);

    // Compact dead particles in-place
    let writeIdx = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age < pt.duration) {
        this.particles[writeIdx++] = pt;
      }
    }
    this.particles.length = writeIdx;

    if (this.particles.length > 0 || this.headAlpha > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let b = 0; b < 3; b++) {
        ctx.strokeStyle = BUCKET_STROKE[b];
        ctx.fillStyle = BUCKET_FILL[b];
        ctx.lineWidth = b === 1 ? 1.45 : 1.25;
        ctx.lineCap = 'round';

        ctx.beginPath();
        let hasStrokes = false;

        for (let i = 0; i < this.particles.length; i++) {
          const pt = this.particles[i];
          if (pt.bucket !== b || pt.age < 0) continue;

          const rawT = pt.age / pt.duration;
          const t = smootherstep(rawT);
          const inv = 1 - t;

          // Fade in quickly at birth, dissolve seamlessly into the solid glyph at 0.72..1.0
          const alpha =
            rawT < 0.14
              ? smootherstep(rawT / 0.14)
              : rawT > 0.70
                ? 1 - smootherstep((rawT - 0.70) / 0.30)
                : 1;
          if (alpha <= 0.02) continue;

          let x = inv * inv * pt.sx + 2 * inv * t * pt.cx + t * t * pt.dx;
          let y = inv * inv * pt.sy + 2 * inv * t * pt.cy + t * t * pt.dy;

          const energy = Math.sin(Math.PI * t);
          if (energy > 0.01) {
            const wave = this.clock * pt.freq + pt.phase;
            x += Math.cos(wave) * pt.swirl * energy;
            y += Math.sin(wave * 1.15) * pt.swirl * 0.72 * energy;
          }

          const vx = x - pt.px;
          const vy = y - pt.py;
          const speedSq = vx * vx + vy * vy;

          if (speedSq > 2.2 && energy > 0.12 && alpha > 0.35) {
            ctx.moveTo(x - vx * 1.45, y - vy * 1.45);
            ctx.lineTo(x, y);
            hasStrokes = true;
          } else {
            const sz = pt.size * (0.75 + 0.55 * alpha);
            ctx.fillRect(x - sz * 0.5, y - sz * 0.5, sz, sz);
          }

          pt.px = x;
          pt.py = y;
        }

        if (hasStrokes) ctx.stroke();

        // Living micro-particle vortex at the streaming frontier
        if (this.headAlpha > 0.02) {
          ctx.globalAlpha = this.headAlpha * 0.85;
          const hx = PAD_X + this.headX;
          const hy = PAD_Y + this.headY;
          for (let e = 0; e < this.headEmbers.length; e++) {
            const emb = this.headEmbers[e];
            if (emb.bucket !== b) continue;
            const ang = emb.angle + this.clock * emb.speed;
            const breathe = 0.75 + 0.35 * Math.sin(this.clock * 3.2 + emb.angle);
            const ex = hx + Math.cos(ang) * emb.radius * breathe;
            const ey = hy + Math.sin(ang * 1.2) * emb.radius * 0.8 * breathe;
            const sz = emb.size * this.headAlpha;
            ctx.fillRect(ex - sz * 0.5, ey - sz * 0.5, sz, sz);
          }
          ctx.globalAlpha = 1;
        }
      }

      ctx.restore();
    }

    return this.isStreaming || this.particles.length > 0 || activeTokens > 0 || this.headAlpha > 0.02;
  }
}

export default ParticleTextStream;
