/**
 * SwarmTextMorph — Ultra-Silky, Zero-Flash Quantum Particle Swarm Text Morph
 *
 * Strictly scoped to Section 2 (.zone-left) and Section 3 (.zone-right)
 * portal link text elements. Uses persistent pre-rendered high-DPI glyph sprites
 * (zero DOM<->Canvas handoff after font load, zero per-frame shadowBlur/fillText),
 * in-flight particle culling (zero additive overexposure), and 3-bucket batched paths.
 *
 * Also coordinates cross-page Oracle spotlight linkage: dims sibling labs,
 * illuminates the targeted lab with a luminous arrival beam + FRONTIER AI telemetry tag,
 * and seamlessly hands control back on user pointer hover.
 */

function smootherstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

const BUCKET_STROKE = [
  'rgba(224, 242, 254, 0.86)', // 0: ice starlight
  'rgba(56, 189, 248, 0.92)',  // 1: electric cyan
  'rgba(251, 146, 60, 0.88)',  // 2: plasma amber
];

const BUCKET_FILL = [
  'rgba(244, 247, 252, 0.95)',
  'rgba(125, 211, 252, 0.94)',
  'rgba(253, 186, 116, 0.92)',
];

class MorphInstance {
  constructor(linkEl, nameEl, targetText, alignRight, onUserInteract) {
    this.linkEl = linkEl;
    this.nameEl = nameEl;
    this.zoneEl = linkEl.closest('.portal-zone');
    this.sourceText = nameEl.textContent.trim();
    this.targetText = targetText;
    this.alignRight = alignRight;
    this.onUserInteract = onUserInteract;

    this.padX = 68;
    this.padY = 44;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.progress = 0; // 0 = source lab name, 1 = target flagship model
    this.targetProgress = 0;
    this.isHovered = false;
    this.isOracleFocused = false;
    this.isActive = false;
    this.isCanvasReady = false;
    this.time = Math.random() * 100;
    this._focusTimer = null;

    // Flat typed-array particle buffers for zero-GC 120fps iteration
    this.count = 0;
    this.sx = null; this.sy = null;
    this.dx = null; this.dy = null;
    this.cx = null; this.cy = null;
    this.px = null; this.py = null;
    this.delay = null;
    this.size = null;
    this.phase = null;
    this.freq = null;
    this.swirl = null;
    this.bucket = null;

    this.embers = [];
    this.srcSprite = null;
    this.dstSprite = null;
    this.totalW = 0;
    this.totalH = 0;

    this.srcWidth = 0;
    this.dstWidth = 0;
    this.boxWidth = 0;
    this.boxHeight = 0;
    this.fontSize = 48;
    this.targetFontSize = 48;
    this.fontFamily = "'Syne', sans-serif";
    this.fontWeight = '700';
    this.letterSpacing = 'normal';
    this.baselineY = 0;

    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this._setupDOM();
    this._bindEvents();
  }

  _setupDOM() {
    this.nameEl.classList.add('has-swarm');
    this.linkEl.setAttribute('aria-label', `${this.sourceText} — ${this.targetText}`);

    const label = document.createElement('span');
    label.className = 'link-name-label';
    label.textContent = this.sourceText;

    this.nameEl.textContent = '';
    this.nameEl.appendChild(label);
    this.labelEl = label;

    const canvas = document.createElement('canvas');
    canvas.className = 'swarm-text-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    this.nameEl.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });

    // Whisper-light Oracle arrival lock tag (visible only during cross-page focus)
    const tag = document.createElement('span');
    tag.className = 'oracle-lock-tag';
    tag.setAttribute('aria-hidden', 'true');
    tag.innerHTML = '<span class="oracle-lock-dot"></span><span>FRONTIER AI</span>';
    if (this.alignRight) {
      this.linkEl.insertBefore(tag, this.linkEl.firstChild);
    } else {
      this.linkEl.appendChild(tag);
    }
    this.lockTagEl = tag;
  }

  _bindEvents() {
    this._onEnter = () => {
      if (typeof this.onUserInteract === 'function') {
        this.onUserInteract(this);
      }
      this.clearOracleFocus({ resetMorph: false });
      this.isHovered = true;
      this.targetProgress = 1;
      if (this.reducedMotion) {
        this.labelEl.textContent = this.targetText;
        return;
      }
      if (!this.count) {
        this.sample();
      }
      this.isActive = true;
      this._syncWidth(true);
    };

    this._onLeave = () => {
      this.isHovered = false;
      this.targetProgress = 0;
      if (this.reducedMotion) {
        this.labelEl.textContent = this.sourceText;
        return;
      }
      this._syncWidth(false);
    };

    this.linkEl.addEventListener('pointerenter', this._onEnter);
    this.linkEl.addEventListener('pointerleave', this._onLeave);
    this.linkEl.addEventListener('focus', this._onEnter);
    this.linkEl.addEventListener('blur', this._onLeave);
  }

  clearOracleFocus({ resetMorph = true } = {}) {
    if (this._focusTimer) {
      clearTimeout(this._focusTimer);
      this._focusTimer = null;
    }
    if (this.isOracleFocused) {
      this.isOracleFocused = false;
      this.linkEl.classList.remove('is-oracle-focused');
      if (this.zoneEl) {
        this.zoneEl.classList.remove('has-oracle-focus');
      }
    }
    if (resetMorph && !this.isHovered) {
      this.targetProgress = 0;
      if (this.reducedMotion) {
        this.labelEl.textContent = this.sourceText;
      } else {
        this._syncWidth(false);
      }
    }
  }

  pulseFocus(durationMs = 6200) {
    if (this._focusTimer) {
      clearTimeout(this._focusTimer);
      this._focusTimer = null;
    }

    this.isOracleFocused = true;
    // Restart arrival sweep keyframe cleanly on repeated jumps to the same lab
    this.linkEl.classList.remove('is-oracle-focused');
    void this.linkEl.offsetWidth;
    this.linkEl.classList.add('is-oracle-focused');
    if (this.zoneEl) {
      this.zoneEl.classList.add('has-oracle-focus');
    }

    this.targetProgress = 1;
    if (this.reducedMotion) {
      this.labelEl.textContent = this.targetText;
    } else {
      if (!this.count) this.sample();
      this.isActive = true;
      this._syncWidth(true);
    }

    this._focusTimer = setTimeout(() => {
      this._focusTimer = null;
      this.clearOracleFocus({ resetMorph: true });
    }, durationMs);
  }

  _renderResting() {
    if (!this.srcSprite || !this.totalW || !this.totalH) return;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.totalW, this.totalH);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.srcSprite, 0, 0, this.totalW, this.totalH);
  }

  _syncWidth(toTarget) {
    if (!this.srcWidth || !this.dstWidth) return;
    const w = toTarget ? this.dstWidth : this.srcWidth;
    this.nameEl.style.width = `${toTarget ? Math.ceil(w) : w.toFixed(2)}px`;
  }

  _buildFont(size) {
    return `${this.fontWeight} ${size}px ${this.fontFamily}`;
  }

  sample() {
    if (this.reducedMotion) return;

    const prevWidth = this.nameEl.style.width;
    this.nameEl.style.width = '';

    const style = window.getComputedStyle(this.nameEl);
    this.fontSize = parseFloat(style.fontSize) || 44;
    this.fontWeight = style.fontWeight || '700';
    this.fontFamily = style.fontFamily || "'Syne', sans-serif";
    this.letterSpacing = style.letterSpacing || 'normal';
    const lineHeight = parseFloat(style.lineHeight) || this.fontSize * 1.04;

    const zone = this.linkEl.closest('.portal-zone');
    const zoneW = zone ? zone.getBoundingClientRect().width : window.innerWidth * 0.5;
    const maxTextWidth = Math.max(160, zoneW - 110);

    const nameRect = this.nameEl.getBoundingClientRect();
    const labelRect = this.labelEl.getBoundingClientRect();

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if ('letterSpacing' in mCtx) mCtx.letterSpacing = this.letterSpacing;

    mCtx.font = this._buildFont(this.fontSize);
    const srcMetrics = mCtx.measureText(this.sourceText);
    this.srcWidth = labelRect.width > 1 ? labelRect.width : srcMetrics.width;

    let tSize = this.fontSize;
    mCtx.font = this._buildFont(tSize);
    let dstW = mCtx.measureText(this.targetText).width;
    if (dstW > maxTextWidth) {
      tSize = Math.max(this.fontSize * 0.66, this.fontSize * (maxTextWidth / dstW));
      mCtx.font = this._buildFont(tSize);
      dstW = mCtx.measureText(this.targetText).width;
    }
    this.targetFontSize = tSize;
    this.dstWidth = Math.ceil(dstW);

    this.boxWidth = Math.ceil(Math.max(this.srcWidth, this.dstWidth));
    const domH = labelRect.height > 1 ? labelRect.height : lineHeight;
    this.boxHeight = Math.ceil(domH + 10);

    const ascent = srcMetrics.fontBoundingBoxAscent || this.fontSize * 0.80;
    const descent = srcMetrics.fontBoundingBoxDescent || this.fontSize * 0.20;
    const halfLeading = (domH - (ascent + descent)) * 0.5;
    const offsetTop = labelRect.height > 1 ? (labelRect.top - nameRect.top) : 0;
    this.baselineY = this.padY + offsetTop + halfLeading + ascent;

    if (prevWidth && (this.isHovered || this.targetProgress > 0.5)) {
      this.nameEl.style.width = `${Math.ceil(this.dstWidth)}px`;
    } else {
      this.nameEl.style.width = `${this.srcWidth.toFixed(2)}px`;
    }

    const totalW = this.boxWidth + this.padX * 2;
    const totalH = this.boxHeight + this.padY * 2;
    this.totalW = totalW;
    this.totalH = totalH;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.ceil(totalW * this.dpr);
    this.canvas.height = Math.ceil(totalH * this.dpr);
    this.canvas.style.width = `${totalW}px`;
    this.canvas.style.height = `${totalH}px`;
    this.canvas.style.top = `${-this.padY}px`;
    if (this.alignRight) {
      this.canvas.style.right = `${-this.padX}px`;
      this.canvas.style.left = 'auto';
    } else {
      this.canvas.style.left = `${-this.padX}px`;
      this.canvas.style.right = 'auto';
    }

    this.srcSprite = this._createGlyphSprite(this.sourceText, this.fontSize, false);
    this.dstSprite = this._createGlyphSprite(this.targetText, this.targetFontSize, true);

    const srcPts = this._rasterizePoints(this.sourceText, this.fontSize, totalW, totalH);
    const dstPts = this._rasterizePoints(this.targetText, this.targetFontSize, totalW, totalH);

    this._buildParticles(srcPts, dstPts, totalW);
    this._buildEmbers(dstPts);

    if (this.isActive || this.progress > 0.0005) {
      this._render();
    } else {
      this._renderResting();
    }

    if (!this.isCanvasReady) {
      this.isCanvasReady = true;
      this.nameEl.classList.add('is-canvas-ready');
    }
  }

  _createGlyphSprite(text, fontSize, isTarget) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(this.totalW * this.dpr);
    c.height = Math.ceil(this.totalH * this.dpr);
    const ctx = c.getContext('2d', { alpha: true });

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if ('letterSpacing' in ctx) ctx.letterSpacing = this.letterSpacing;
    ctx.font = this._buildFont(fontSize);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = this.alignRight ? 'right' : 'left';
    const drawX = this.alignRight ? this.totalW - this.padX : this.padX;

    if (isTarget) {
      const grad = ctx.createLinearGradient(
        this.alignRight ? drawX - this.dstWidth : drawX,
        this.baselineY - fontSize,
        this.alignRight ? drawX : drawX + this.dstWidth,
        this.baselineY
      );
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#e0f4ff');
      grad.addColorStop(1, '#fff1e2');

      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(56, 189, 248, 0.50)';
      ctx.shadowBlur = 22;
      ctx.fillText(text, drawX, this.baselineY);
      ctx.shadowBlur = 0;
      ctx.fillText(text, drawX, this.baselineY);
    } else {
      ctx.fillStyle = '#f4f7fc';
      ctx.shadowColor = 'rgba(4, 7, 12, 0.72)';
      ctx.shadowOffsetY = 4;
      ctx.shadowBlur = 24;
      ctx.fillText(text, drawX, this.baselineY);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillText(text, drawX, this.baselineY);
    }

    return c;
  }

  _rasterizePoints(text, fontSize, w, h) {
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true });

    ctx.clearRect(0, 0, w, h);
    if ('letterSpacing' in ctx) ctx.letterSpacing = this.letterSpacing;
    ctx.font = this._buildFont(fontSize);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';

    const drawX = this.alignRight ? w - this.padX : this.padX;
    ctx.textAlign = this.alignRight ? 'right' : 'left';
    ctx.fillText(text, drawX, this.baselineY);

    const img = ctx.getImageData(0, 0, w, h).data;
    const pts = [];
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        if (img[(y * w + x) * 4 + 3] > 96) {
          pts.push({ x, y });
        }
      }
    }

    const maxPts = 1350;
    if (pts.length > maxPts) {
      const stride = pts.length / maxPts;
      const sampled = [];
      for (let i = 0; i < maxPts; i++) {
        sampled.push(pts[Math.floor(i * stride)]);
      }
      return sampled;
    }
    return pts;
  }

  _buildParticles(srcPts, dstPts, totalW) {
    if (!srcPts.length || !dstPts.length) {
      this.count = 0;
      return;
    }

    const dir = this.alignRight ? -1 : 1;
    srcPts.sort((a, b) => (a.x - b.x) * dir + (a.y - b.y) * 0.15);
    dstPts.sort((a, b) => (a.x - b.x) * dir + (a.y - b.y) * 0.15);

    const count = Math.max(srcPts.length, dstPts.length);
    this.count = count;

    this.sx = new Float32Array(count);
    this.sy = new Float32Array(count);
    this.dx = new Float32Array(count);
    this.dy = new Float32Array(count);
    this.cx = new Float32Array(count);
    this.cy = new Float32Array(count);
    this.px = new Float32Array(count);
    this.py = new Float32Array(count);
    this.delay = new Float32Array(count);
    this.size = new Float32Array(count);
    this.phase = new Float32Array(count);
    this.freq = new Float32Array(count);
    this.swirl = new Float32Array(count);
    this.bucket = new Uint8Array(count);

    for (let i = 0; i < count; i++) {
      const s = srcPts[Math.floor((i / count) * srcPts.length)];
      const d = dstPts[Math.floor((i / count) * dstPts.length)];

      const r1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const rand1 = r1 - Math.floor(r1);
      const r2 = Math.sin(i * 78.233 + 1.9191) * 43758.5453;
      const rand2 = r2 - Math.floor(r2);
      const r3 = Math.sin(i * 39.425 + 9.2713) * 43758.5453;
      const rand3 = r3 - Math.floor(r3);

      const mx = (s.x + d.x) * 0.5;
      const my = (s.y + d.y) * 0.5;
      const angle = (rand1 - 0.5) * Math.PI * 2;
      const burstRadius = 16 + rand2 * 40;

      const normX = this.alignRight
        ? clamp((totalW - this.padX - s.x) / Math.max(1, this.boxWidth), 0, 1)
        : clamp((s.x - this.padX) / Math.max(1, this.boxWidth), 0, 1);

      this.sx[i] = s.x;
      this.sy[i] = s.y;
      this.dx[i] = d.x;
      this.dy[i] = d.y;
      this.px[i] = s.x;
      this.py[i] = s.y;
      this.cx[i] = mx + Math.cos(angle) * burstRadius * 1.12 + dir * (9 + rand3 * 18);
      this.cy[i] = my + Math.sin(angle) * burstRadius * 0.82 - (rand2 - 0.45) * 24;

      this.delay[i] = normX * 0.16 + rand3 * 0.06;
      this.size[i] = 1.05 + rand2 * 1.05;
      this.phase[i] = rand1 * Math.PI * 2;
      this.freq[i] = 2.1 + rand3 * 2.5;
      this.swirl[i] = (rand2 - 0.5) * 16;
      this.bucket[i] = rand1 < 0.22 ? 2 : rand1 < 0.72 ? 1 : 0;
    }
  }

  _buildEmbers(dstPts) {
    this.embers = [];
    if (!dstPts.length) return;
    const emberCount = 20;
    for (let i = 0; i < emberCount; i++) {
      const anchor = dstPts[Math.floor((i / emberCount) * dstPts.length)];
      this.embers.push({
        ax: anchor.x,
        ay: anchor.y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.9 + Math.random() * 1.25,
        rx: 4 + Math.random() * 9,
        ry: 5 + Math.random() * 13,
        amber: i % 4 === 0,
        size: 0.9 + Math.random() * 1.0,
      });
    }
  }

  update(dt) {
    if (this.reducedMotion || !this.isActive) return;

    this.time += dt;

    const diff = this.targetProgress - this.progress;
    const baseSpeed = this.targetProgress > this.progress ? 1.65 : 1.85;
    const tailScale = 0.35 + 0.65 * Math.min(1, Math.abs(diff) * 3.5);
    const step = baseSpeed * tailScale * dt;

    if (Math.abs(diff) <= step) {
      this.progress = this.targetProgress;
    } else {
      this.progress += Math.sign(diff) * step;
    }

    if (this.progress <= 0.0005 && this.targetProgress === 0) {
      this.progress = 0;
      this._renderResting();
      this.isActive = false;
      return;
    }

    this._render();
  }

  _render() {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const w = this.totalW;
    const h = this.totalH;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const p = this.progress;

    if (p < 0.20 && this.srcSprite) {
      ctx.globalAlpha = 1 - smootherstep(p / 0.20);
      ctx.drawImage(this.srcSprite, 0, 0, w, h);
    }

    if (p > 0.68 && this.dstSprite) {
      ctx.globalAlpha = smootherstep((p - 0.68) / 0.27);
      ctx.drawImage(this.dstSprite, 0, 0, w, h);
    }

    const swarmAlpha =
      p < 0.10
        ? smootherstep(p / 0.10)
        : p > 0.74
          ? 1 - smootherstep((p - 0.74) / 0.24)
          : 1;

    if (swarmAlpha > 0.005 && this.count > 0) {
      const n = this.count;
      const sx = this.sx, sy = this.sy;
      const dx = this.dx, dy = this.dy;
      const cx = this.cx, cy = this.cy;
      const px = this.px, py = this.py;
      const delay = this.delay;
      const size = this.size;
      const phase = this.phase;
      const freq = this.freq;
      const swirl = this.swirl;
      const bucket = this.bucket;
      const span = 0.64;
      const nowT = this.time;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = swarmAlpha;

      for (let b = 0; b < 3; b++) {
        ctx.strokeStyle = BUCKET_STROKE[b];
        ctx.fillStyle = BUCKET_FILL[b];
        ctx.lineWidth = b === 1 ? 1.55 : 1.35;
        ctx.lineCap = 'round';

        ctx.beginPath();
        let hasStrokes = false;

        for (let i = 0; i < n; i++) {
          if (bucket[i] !== b) continue;

          const t = smootherstep((p - delay[i]) / span);
          if (t <= 0.003 || t >= 0.997) continue;
          const inv = 1 - t;

          let x = inv * inv * sx[i] + 2 * inv * t * cx[i] + t * t * dx[i];
          let y = inv * inv * sy[i] + 2 * inv * t * cy[i] + t * t * dy[i];

          const energy = Math.sin(Math.PI * t);
          if (energy > 0.002) {
            const wave = nowT * freq[i] + phase[i];
            x += Math.cos(wave) * swirl[i] * energy;
            y += Math.sin(wave * 1.15) * swirl[i] * 0.72 * energy;
          }

          const vx = x - px[i];
          const vy = y - py[i];
          const speedSq = vx * vx + vy * vy;

          if (speedSq > 1.8 && energy > 0.08) {
            ctx.moveTo(x - vx * 1.45, y - vy * 1.45);
            ctx.lineTo(x, y);
            hasStrokes = true;
          } else {
            const sz = size[i] * (1 + energy * 0.45);
            ctx.fillRect(x - sz * 0.5, y - sz * 0.5, sz, sz);
          }

          px[i] = x;
          py[i] = y;
        }

        if (hasStrokes) ctx.stroke();
      }

      ctx.restore();
    }

    if (p > 0.80) {
      const emberAlpha = smootherstep((p - 0.80) / 0.20);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.embers.length; i++) {
        const e = this.embers[i];
        const ph = this.time * e.speed + e.phase;
        const ex = e.ax + Math.cos(ph) * e.rx;
        const ey = e.ay + Math.sin(ph * 1.3) * e.ry - 4;
        const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(ph * 2.1));
        ctx.globalAlpha = emberAlpha * pulse * 0.72;
        ctx.fillStyle = e.amber ? '#fb923c' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(ex, ey, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.globalAlpha = 1;
  }

  destroy() {
    this.clearOracleFocus({ resetMorph: false });
    this.linkEl.removeEventListener('pointerenter', this._onEnter);
    this.linkEl.removeEventListener('pointerleave', this._onLeave);
    this.linkEl.removeEventListener('focus', this._onEnter);
    this.linkEl.removeEventListener('blur', this._onLeave);
    if (this.lockTagEl && this.lockTagEl.parentNode) {
      this.lockTagEl.parentNode.removeChild(this.lockTagEl);
    }
    this.nameEl.classList.remove('is-canvas-ready', 'has-swarm');
    this.isCanvasReady = false;
    this.isActive = false;
  }
}

export class SwarmTextMorph {
  constructor(modelMap = {}, selector = '.zone-left .portal-link, .zone-right .portal-link') {
    this.modelMap = modelMap;
    this.instances = [];
    this._resizeTimer = null;

    const handleUserInteract = (activeInst) => {
      for (let i = 0; i < this.instances.length; i++) {
        const inst = this.instances[i];
        if (inst !== activeInst && inst.isOracleFocused) {
          inst.clearOracleFocus({ resetMorph: true });
        }
      }
    };

    const links = document.querySelectorAll(selector);
    links.forEach((linkEl) => {
      const nameEl = linkEl.querySelector('.link-name');
      if (!nameEl) return;

      const labName = nameEl.textContent.trim();
      const targetModel = linkEl.dataset.model || nameEl.dataset.model || this.modelMap[labName];
      if (!targetModel) return;

      const alignRight = Boolean(linkEl.closest('.zone-right'));
      this.instances.push(new MorphInstance(linkEl, nameEl, targetModel, alignRight, handleUserInteract));
    });

    const sampleAll = () => {
      for (let i = 0; i < this.instances.length; i++) {
        this.instances[i].sample();
      }
    };

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(sampleAll);
    } else {
      sampleAll();
    }

    this._onResize = () => {
      clearTimeout(this._resizeTimer);
      this._resizeTimer = setTimeout(sampleAll, 160);
    };
    window.addEventListener('resize', this._onResize, { passive: true });
  }

  clearFocus() {
    for (let i = 0; i < this.instances.length; i++) {
      this.instances[i].clearOracleFocus({ resetMorph: true });
    }
  }

  focusLab(labName, durationMs = 6200) {
    if (!labName) return false;
    const target = String(labName).trim().toLowerCase();
    const match = this.instances.find((inst) => inst.sourceText.toLowerCase() === target);
    if (!match) return false;

    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      if (inst !== match && inst.isOracleFocused) {
        inst.clearOracleFocus({ resetMorph: true });
      }
    }

    match.pulseFocus(durationMs);
    return true;
  }

  update(dt) {
    for (let i = 0; i < this.instances.length; i++) {
      this.instances[i].update(dt);
    }
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    clearTimeout(this._resizeTimer);
    this.instances.forEach((inst) => inst.destroy());
    this.instances = [];
  }
}

export default SwarmTextMorph;
