/**
 * SwarmTextMorph — Ultra-Silky, Zero-Flash Quantum Particle Swarm Text Morph
 *
 * Strictly scoped to Section 2 (.zone-left) and Section 3 (.zone-right)
 * portal link text elements. Uses persistent pre-rendered high-DPI glyph sprites
 * (zero DOM<->Canvas handoff after font load, zero per-frame shadowBlur/fillText),
 * lazy morph sampling, 2-phase batched DOM layout reads, bucket-partitioned SoA
 * particle buffers, batched Canvas2D rect fills, and IntersectionObserver culling.
 *
 * Also coordinates cross-page Frontier AI spotlight linkage: dims sibling labs,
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

const MAX_MORPH_PTS = 1350;
const EMBER_COUNT = 20;

function createEmberSprite(color) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d', { alpha: true });
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(8, 8, 6.5, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

class MorphInstance {
  constructor(linkEl, nameEl, targetText, alignRight, onUserInteract, shared) {
    this.linkEl = linkEl;
    this.nameEl = nameEl;
    this.zoneEl = linkEl.closest('.portal-zone');
    this.sourceText = nameEl.textContent.trim();
    this.defaultTargetText = targetText;
    this.targetText = targetText;
    this.alignRight = alignRight;
    this.onUserInteract = onUserInteract;
    this.shared = shared;

    this.padX = 68;
    this.padY = 44;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.progress = 0; // 0 = source lab name, 1 = target flagship model
    this.targetProgress = 0;
    this.isHovered = false;
    this.isFrontierFocused = false;
    this.isActive = false;
    this.isCanvasReady = false;
    this._inView = true;
    this._morphDirty = true;
    this._layoutSig = '';
    this._prevWidthSnapshot = '';
    this.time = Math.random() * 100;
    this._focusTimer = null;

    // Bucket-partitioned flat typed-array particle buffers (zero-GC iteration)
    this.count = 0;
    this.bucketStart = new Int32Array(4);
    this.sx = null; this.sy = null;
    this.dx = null; this.dy = null;
    this.cx = null; this.cy = null;
    this.px = null; this.py = null;
    this.delay = null;
    this.size = null;
    this.phase = null;
    this.freq = null;
    this.swirl = null;

    // SoA ambient embers (20 entries, zero JS object alloc)
    this.emberCount = 0;
    this.emberAx = new Float32Array(EMBER_COUNT);
    this.emberAy = new Float32Array(EMBER_COUNT);
    this.emberPhase = new Float32Array(EMBER_COUNT);
    this.emberSpeed = new Float32Array(EMBER_COUNT);
    this.emberRx = new Float32Array(EMBER_COUNT);
    this.emberRy = new Float32Array(EMBER_COUNT);
    this.emberSize = new Float32Array(EMBER_COUNT);
    this.emberAmber = new Uint8Array(EMBER_COUNT);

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

    // Whisper-light Frontier AI arrival lock tag (visible only during cross-page focus)
    const tag = document.createElement('span');
    tag.className = 'frontier-lock-tag';
    tag.setAttribute('aria-hidden', 'true');
    tag.innerHTML = '<span class="frontier-lock-dot"></span><span>FRONTIER AI</span>';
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
      this.clearFrontierFocus({ resetMorph: false });
      this._setTargetText(this.defaultTargetText);
      this.isHovered = true;
      this.targetProgress = 1;
      if (this.reducedMotion) {
        this.labelEl.textContent = this.targetText;
        return;
      }
      if (!this.isCanvasReady) {
        this.sample(false);
      }
      this.ensureMorphReady();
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

  clearFrontierFocus({ resetMorph = true } = {}) {
    if (this._focusTimer) {
      clearTimeout(this._focusTimer);
      this._focusTimer = null;
    }
    if (this.isFrontierFocused) {
      this.isFrontierFocused = false;
      this.linkEl.classList.remove('is-frontier-focused');
      if (this.zoneEl) {
        this.zoneEl.classList.remove('has-frontier-focus');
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

  _setTargetText(nextText) {
    const resolved = String(nextText || '').trim() || this.defaultTargetText;
    if (this.targetText === resolved) return;
    this.targetText = resolved;
    this._morphDirty = true;
    this._layoutSig = '';
    if (this.isCanvasReady) {
      this.sample(false);
    }
  }

  pulseFocus(durationMs = 6200, overrideModel = null) {
    if (this._focusTimer) {
      clearTimeout(this._focusTimer);
      this._focusTimer = null;
    }

    this._setTargetText(overrideModel || this.defaultTargetText);
    this.isFrontierFocused = true;
    // Restart arrival sweep keyframe cleanly on repeated jumps to the same lab
    this.linkEl.classList.remove('is-frontier-focused');
    void this.linkEl.offsetWidth;
    this.linkEl.classList.add('is-frontier-focused');
    if (this.zoneEl) {
      this.zoneEl.classList.add('has-frontier-focus');
    }

    this.targetProgress = 1;
    if (this.reducedMotion) {
      this.labelEl.textContent = this.targetText;
    } else {
      if (!this.isCanvasReady) this.sample(false);
      this.ensureMorphReady();
      this.isActive = true;
      this._syncWidth(true);
    }

    this._focusTimer = setTimeout(() => {
      this._focusTimer = null;
      this.clearFrontierFocus({ resetMorph: true });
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

  // Phase 1 of batched sampleAll(): clear inline width before DOM reads
  _prepareMeasure() {
    if (this.reducedMotion) return;
    this._prevWidthSnapshot = this.nameEl.style.width;
    this.nameEl.style.width = '';
  }

  // Phase 2 of batched sampleAll(): pure DOM reads (zero DOM writes)
  _readMetrics() {
    if (this.reducedMotion) return null;
    const style = window.getComputedStyle(this.nameEl);
    const fontSize = parseFloat(style.fontSize) || 44;
    const fontWeight = style.fontWeight || '700';
    const fontFamily = style.fontFamily || "'Syne', sans-serif";
    const letterSpacing = style.letterSpacing || 'normal';
    const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.04;

    const zone = this.zoneEl || this.linkEl.closest('.portal-zone');
    const zoneW = zone ? zone.getBoundingClientRect().width : window.innerWidth * 0.5;
    const nameRect = this.nameEl.getBoundingClientRect();
    const labelRect = this.labelEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    return {
      fontSize,
      fontWeight,
      fontFamily,
      letterSpacing,
      lineHeight,
      zoneW,
      nameRect,
      labelRect,
      dpr,
    };
  }

  // Phase 3 of batched sampleAll(): pure DOM/canvas writes + lazy morph flag
  _applyMetrics(m, eagerMorph = false) {
    if (!m || this.reducedMotion) return;

    const sig = `${Math.round(m.zoneW)}|${m.fontSize}|${m.fontWeight}|${m.fontFamily}|${m.letterSpacing}|${m.dpr}|${this.sourceText}|${this.targetText}`;
    if (sig === this._layoutSig && this.isCanvasReady) {
      // Restore inline width cleared in _prepareMeasure()
      if (this._prevWidthSnapshot && (this.isHovered || this.targetProgress > 0.5)) {
        this.nameEl.style.width = `${Math.ceil(this.dstWidth)}px`;
      } else if (this.srcWidth) {
        this.nameEl.style.width = `${this.srcWidth.toFixed(2)}px`;
      }
      if (eagerMorph) this.ensureMorphReady();
      return;
    }
    this._layoutSig = sig;

    this.fontSize = m.fontSize;
    this.fontWeight = m.fontWeight;
    this.fontFamily = m.fontFamily;
    this.letterSpacing = m.letterSpacing;

    const maxTextWidth = Math.max(160, m.zoneW - 110);
    const mCtx = this.shared.scratchCtx;
    if ('letterSpacing' in mCtx) mCtx.letterSpacing = this.letterSpacing;

    mCtx.font = this._buildFont(this.fontSize);
    const srcMetrics = mCtx.measureText(this.sourceText);
    this.srcWidth = m.labelRect.width > 1 ? m.labelRect.width : srcMetrics.width;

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
    const domH = m.labelRect.height > 1 ? m.labelRect.height : m.lineHeight;
    this.boxHeight = Math.ceil(domH + 10);

    const ascent = srcMetrics.fontBoundingBoxAscent || this.fontSize * 0.80;
    const descent = srcMetrics.fontBoundingBoxDescent || this.fontSize * 0.20;
    const halfLeading = (domH - (ascent + descent)) * 0.5;
    const offsetTop = m.labelRect.height > 1 ? (m.labelRect.top - m.nameRect.top) : 0;
    this.baselineY = this.padY + offsetTop + halfLeading + ascent;

    if (this._prevWidthSnapshot && (this.isHovered || this.targetProgress > 0.5)) {
      this.nameEl.style.width = `${Math.ceil(this.dstWidth)}px`;
    } else {
      this.nameEl.style.width = `${this.srcWidth.toFixed(2)}px`;
    }

    const totalW = this.boxWidth + this.padX * 2;
    const totalH = this.boxHeight + this.padY * 2;
    this.totalW = totalW;
    this.totalH = totalH;
    this.dpr = m.dpr;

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
    this._morphDirty = true;

    if (eagerMorph || this.isActive || this.isHovered || this.isFrontierFocused || this.progress > 0.0005) {
      this.ensureMorphReady();
      if (this.isActive || this.progress > 0.0005) {
        this._render();
      } else {
        this._renderResting();
      }
    } else {
      this._renderResting();
    }

    if (!this.isCanvasReady) {
      this.isCanvasReady = true;
      this.nameEl.classList.add('is-canvas-ready');
    }
  }

  sample(eagerMorph = true) {
    if (this.reducedMotion) return;
    this._prepareMeasure();
    const m = this._readMetrics();
    this._applyMetrics(m, eagerMorph);
  }

  ensureMorphReady() {
    if (this.reducedMotion || !this._morphDirty || !this.totalW || !this.totalH) return;
    this._morphDirty = false;
    this.dstSprite = this._createGlyphSprite(this.targetText, this.targetFontSize, true);

    const srcPts = this._rasterizePoints(this.sourceText, this.fontSize, this.totalW, this.totalH);
    const dstPts = this._rasterizePoints(this.targetText, this.targetFontSize, this.totalW, this.totalH);

    this._buildParticles(srcPts, dstPts, this.totalW);
    this._buildEmbers(dstPts);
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
    const scratch = this.shared.scratch;
    if (scratch.width < w) scratch.width = w;
    if (scratch.height < h) scratch.height = h;
    const ctx = this.shared.scratchCtx;

    ctx.clearRect(0, 0, w, h);
    if ('letterSpacing' in ctx) ctx.letterSpacing = this.letterSpacing;
    ctx.font = this._buildFont(fontSize);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';

    const drawX = this.alignRight ? w - this.padX : this.padX;
    ctx.textAlign = this.alignRight ? 'right' : 'left';
    ctx.fillText(text, drawX, this.baselineY);

    const img = ctx.getImageData(0, 0, w, h).data;
    const rawPts = [];
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        if (img[(y * w + x) * 4 + 3] > 96) {
          rawPts.push(x, y);
        }
      }
    }

    const total = rawPts.length >> 1;
    const outCount = total > MAX_MORPH_PTS ? MAX_MORPH_PTS : total;
    const xs = new Int16Array(outCount);
    const ys = new Int16Array(outCount);

    if (total <= MAX_MORPH_PTS) {
      for (let i = 0; i < outCount; i++) {
        xs[i] = rawPts[i * 2];
        ys[i] = rawPts[i * 2 + 1];
      }
    } else {
      const stride = total / MAX_MORPH_PTS;
      for (let i = 0; i < MAX_MORPH_PTS; i++) {
        const idx = Math.floor(i * stride) * 2;
        xs[i] = rawPts[idx];
        ys[i] = rawPts[idx + 1];
      }
    }

    // Sort by sweep axis (dir * x + 0.15 * y) without creating {x, y} objects
    const dir = this.alignRight ? -1 : 1;
    const order = new Int32Array(outCount);
    const keys = new Float32Array(outCount);
    for (let i = 0; i < outCount; i++) {
      order[i] = i;
      keys[i] = xs[i] * dir + ys[i] * 0.15;
    }
    order.sort((a, b) => keys[a] - keys[b]);

    const sortedX = new Int16Array(outCount);
    const sortedY = new Int16Array(outCount);
    for (let i = 0; i < outCount; i++) {
      const idx = order[i];
      sortedX[i] = xs[idx];
      sortedY[i] = ys[idx];
    }
    return { x: sortedX, y: sortedY, length: outCount };
  }

  _buildParticles(srcPts, dstPts, totalW) {
    if (!srcPts.length || !dstPts.length) {
      this.count = 0;
      this.bucketStart.fill(0);
      return;
    }

    const dir = this.alignRight ? -1 : 1;
    const count = Math.max(srcPts.length, dstPts.length);
    this.count = count;

    // Temporary unsorted SoA arrays before bucket + delay partitioning
    const tSx = new Float32Array(count);
    const tSy = new Float32Array(count);
    const tDx = new Float32Array(count);
    const tDy = new Float32Array(count);
    const tCx = new Float32Array(count);
    const tCy = new Float32Array(count);
    const tDelay = new Float32Array(count);
    const tSize = new Float32Array(count);
    const tPhase = new Float32Array(count);
    const tFreq = new Float32Array(count);
    const tSwirl = new Float32Array(count);
    const tBucket = new Uint8Array(count);
    const bucketCounts = [0, 0, 0];

    for (let i = 0; i < count; i++) {
      const si = Math.floor((i / count) * srcPts.length);
      const di = Math.floor((i / count) * dstPts.length);
      const sX = srcPts.x[si];
      const sY = srcPts.y[si];
      const dX = dstPts.x[di];
      const dY = dstPts.y[di];

      const r1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const rand1 = r1 - Math.floor(r1);
      const r2 = Math.sin(i * 78.233 + 1.9191) * 43758.5453;
      const rand2 = r2 - Math.floor(r2);
      const r3 = Math.sin(i * 39.425 + 9.2713) * 43758.5453;
      const rand3 = r3 - Math.floor(r3);

      const mx = (sX + dX) * 0.5;
      const my = (sY + dY) * 0.5;
      const angle = (rand1 - 0.5) * Math.PI * 2;
      const burstRadius = 16 + rand2 * 40;

      const normX = this.alignRight
        ? clamp((totalW - this.padX - sX) / Math.max(1, this.boxWidth), 0, 1)
        : clamp((sX - this.padX) / Math.max(1, this.boxWidth), 0, 1);

      tSx[i] = sX;
      tSy[i] = sY;
      tDx[i] = dX;
      tDy[i] = dY;
      tCx[i] = mx + Math.cos(angle) * burstRadius * 1.12 + dir * (9 + rand3 * 18);
      tCy[i] = my + Math.sin(angle) * burstRadius * 0.82 - (rand2 - 0.45) * 24;

      tDelay[i] = normX * 0.16 + rand3 * 0.06;
      tSize[i] = 1.05 + rand2 * 1.05;
      tPhase[i] = rand1 * Math.PI * 2;
      tFreq[i] = 2.1 + rand3 * 2.5;
      tSwirl[i] = (rand2 - 0.5) * 16;

      const b = rand1 < 0.22 ? 2 : rand1 < 0.72 ? 1 : 0;
      tBucket[i] = b;
      bucketCounts[b]++;
    }

    // Partition contiguously by bucket [0, 1, 2] and sort each bucket by delay
    this.bucketStart[0] = 0;
    this.bucketStart[1] = bucketCounts[0];
    this.bucketStart[2] = bucketCounts[0] + bucketCounts[1];
    this.bucketStart[3] = count;

    const perm = new Int32Array(count);
    const cursors = [this.bucketStart[0], this.bucketStart[1], this.bucketStart[2]];
    for (let i = 0; i < count; i++) {
      const b = tBucket[i];
      perm[cursors[b]++] = i;
    }
    for (let b = 0; b < 3; b++) {
      const sub = perm.subarray(this.bucketStart[b], this.bucketStart[b + 1]);
      sub.sort((a, c) => tDelay[a] - tDelay[c]);
    }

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

    for (let dst = 0; dst < count; dst++) {
      const src = perm[dst];
      this.sx[dst] = tSx[src];
      this.sy[dst] = tSy[src];
      this.dx[dst] = tDx[src];
      this.dy[dst] = tDy[src];
      this.px[dst] = tSx[src];
      this.py[dst] = tSy[src];
      this.cx[dst] = tCx[src];
      this.cy[dst] = tCy[src];
      this.delay[dst] = tDelay[src];
      this.size[dst] = tSize[src];
      this.phase[dst] = tPhase[src];
      this.freq[dst] = tFreq[src];
      this.swirl[dst] = tSwirl[src];
    }
  }

  _buildEmbers(dstPts) {
    if (!dstPts.length) {
      this.emberCount = 0;
      return;
    }
    this.emberCount = EMBER_COUNT;
    for (let i = 0; i < EMBER_COUNT; i++) {
      const anchorIdx = Math.floor((i / EMBER_COUNT) * dstPts.length);
      this.emberAx[i] = dstPts.x[anchorIdx];
      this.emberAy[i] = dstPts.y[anchorIdx];
      this.emberPhase[i] = Math.random() * Math.PI * 2;
      this.emberSpeed[i] = 0.9 + Math.random() * 1.25;
      this.emberRx[i] = 4 + Math.random() * 9;
      this.emberRy[i] = 5 + Math.random() * 13;
      this.emberAmber[i] = i % 4 === 0 ? 1 : 0;
      this.emberSize[i] = 0.9 + Math.random() * 1.0;
    }
  }

  update(dt) {
    if (this.reducedMotion || !this.isActive) return;
    if (!this._inView && !this.isFrontierFocused) return;

    this.time += dt;

    const diff = this.targetProgress - this.progress;
    if (Math.abs(diff) > 0) {
      const baseSpeed = this.targetProgress > this.progress ? 1.65 : 1.85;
      const tailScale = 0.35 + 0.65 * Math.min(1, Math.abs(diff) * 3.5);
      const step = baseSpeed * tailScale * dt;

      if (Math.abs(diff) <= step) {
        this.progress = this.targetProgress;
      } else {
        this.progress += Math.sign(diff) * step;
      }
    }

    if (this.progress <= 0.0005 && this.targetProgress === 0) {
      this.progress = 0;
      this._renderResting();
      if (!this.isFrontierFocused && !this.isHovered && this.targetText !== this.defaultTargetText) {
        this._setTargetText(this.defaultTargetText);
      }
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
      const sx = this.sx, sy = this.sy;
      const dx = this.dx, dy = this.dy;
      const cx = this.cx, cy = this.cy;
      const px = this.px, py = this.py;
      const delay = this.delay;
      const size = this.size;
      const phase = this.phase;
      const freq = this.freq;
      const swirl = this.swirl;
      const dotX = this.shared.dotX;
      const dotY = this.shared.dotY;
      const dotS = this.shared.dotS;
      const invSpan = 1 / 0.64;
      const nowT = this.time;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = swarmAlpha;

      for (let b = 0; b < 3; b++) {
        const bStart = this.bucketStart[b];
        const bEnd = this.bucketStart[b + 1];
        if (bStart >= bEnd) continue;

        ctx.strokeStyle = BUCKET_STROKE[b];
        ctx.fillStyle = BUCKET_FILL[b];
        ctx.lineWidth = b === 1 ? 1.55 : 1.35;
        ctx.lineCap = 'round';

        ctx.beginPath();
        let hasStrokes = false;
        let dotCount = 0;

        for (let i = bStart; i < bEnd; i++) {
          const d = delay[i];
          if (p <= d) break; // sorted by delay within bucket
          const t = smootherstep((p - d) * invSpan);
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
            dotX[dotCount] = x;
            dotY[dotCount] = y;
            dotS[dotCount] = size[i] * (1 + energy * 0.45);
            dotCount++;
          }

          px[i] = x;
          py[i] = y;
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

      ctx.restore();
    }

    if (p > 0.80 && this.emberCount > 0) {
      const emberAlpha = smootherstep((p - 0.80) / 0.20);
      const cyanSprite = this.shared.emberCyan;
      const amberSprite = this.shared.emberAmber;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.emberCount; i++) {
        const ph = this.time * this.emberSpeed[i] + this.emberPhase[i];
        const ex = this.emberAx[i] + Math.cos(ph) * this.emberRx[i];
        const ey = this.emberAy[i] + Math.sin(ph * 1.3) * this.emberRy[i] - 4;
        const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(ph * 2.1));
        const r = this.emberSize[i];
        const diam = r * 2.46;
        ctx.globalAlpha = emberAlpha * pulse * 0.72;
        ctx.drawImage(this.emberAmber[i] ? amberSprite : cyanSprite, ex - diam * 0.5, ey - diam * 0.5, diam, diam);
      }
      ctx.restore();
    }

    ctx.globalAlpha = 1;
  }

  destroy() {
    this.clearFrontierFocus({ resetMorph: false });
    this.linkEl.removeEventListener('pointerenter', this._onEnter);
    this.linkEl.removeEventListener('pointerleave', this._onLeave);
    this.linkEl.removeEventListener('focus', this._onEnter);
    this.linkEl.removeEventListener('blur', this._onLeave);
    if (this.lockTagEl && this.lockTagEl.parentNode) {
      this.lockTagEl.parentNode.removeChild(this.lockTagEl);
    }
    if (this.srcSprite) {
      this.srcSprite.width = 0;
      this.srcSprite.height = 0;
      this.srcSprite = null;
    }
    if (this.dstSprite) {
      this.dstSprite.width = 0;
      this.dstSprite.height = 0;
      this.dstSprite = null;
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
    this._idleHandle = null;
    this._observer = null;
    this._instByEl = new Map();

    // Shared scratch canvas, dot batch buffers, and ember sprites across all lab instances
    const scratch = document.createElement('canvas');
    this._shared = {
      scratch,
      scratchCtx: scratch.getContext('2d', { willReadFrequently: true }),
      dotX: new Float32Array(MAX_MORPH_PTS),
      dotY: new Float32Array(MAX_MORPH_PTS),
      dotS: new Float32Array(MAX_MORPH_PTS),
      emberCyan: createEmberSprite('#38bdf8'),
      emberAmber: createEmberSprite('#fb923c'),
    };

    const handleUserInteract = (activeInst) => {
      for (let i = 0; i < this.instances.length; i++) {
        const inst = this.instances[i];
        if (inst !== activeInst && inst.isFrontierFocused) {
          inst.clearFrontierFocus({ resetMorph: true });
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
      const inst = new MorphInstance(linkEl, nameEl, targetModel, alignRight, handleUserInteract, this._shared);
      this.instances.push(inst);
      this._instByEl.set(linkEl, inst);
    });

    if (typeof IntersectionObserver !== 'undefined') {
      this._observer = new IntersectionObserver(
        (entries) => {
          for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            const inst = this._instByEl.get(entry.target);
            if (!inst) continue;
            inst._inView = entry.isIntersecting;
            if (entry.isIntersecting && !inst.isCanvasReady && this._fontsReady) {
              inst.sample(false);
            }
          }
        },
        { rootMargin: '250px 0px' }
      );
      for (let i = 0; i < this.instances.length; i++) {
        this._observer.observe(this.instances[i].linkEl);
      }
    }

    this._fontsReady = false;
    const sampleAll = () => {
      this._fontsReady = true;
      const list = this.instances;
      // Pass 1: Clear widths (pure writes)
      for (let i = 0; i < list.length; i++) {
        if (list[i]._inView || list[i].isCanvasReady || list[i].isFrontierFocused) {
          list[i]._prepareMeasure();
        }
      }
      // Pass 2: Read styles & rects (1 forced layout total instead of 10)
      const metrics = new Array(list.length);
      for (let i = 0; i < list.length; i++) {
        if (list[i]._inView || list[i].isCanvasReady || list[i].isFrontierFocused) {
          metrics[i] = list[i]._readMetrics();
        }
      }
      // Pass 3: Apply widths, resize canvases, render resting srcSprite (morph stays lazy)
      for (let i = 0; i < list.length; i++) {
        if (metrics[i]) {
          list[i]._applyMetrics(metrics[i], false);
        }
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
      this.instances[i].clearFrontierFocus({ resetMorph: true });
    }
  }

  focusLab(labName, durationMs = 6200, overrideModel = null) {
    if (!labName) return false;
    const target = String(labName).trim().toLowerCase();
    const match = this.instances.find((inst) => inst.sourceText.toLowerCase() === target);
    if (!match) return false;

    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      if (inst !== match && inst.isFrontierFocused) {
        inst.clearFrontierFocus({ resetMorph: true });
      }
    }

    match.pulseFocus(durationMs, overrideModel);
    return true;
  }

  update(dt) {
    if (typeof document !== 'undefined' && document.hidden) return;
    for (let i = 0; i < this.instances.length; i++) {
      this.instances[i].update(dt);
    }
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    clearTimeout(this._resizeTimer);
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
    this._instByEl.clear();
    this.instances.forEach((inst) => inst.destroy());
    this.instances = [];
    if (this._shared) {
      this._shared.scratch.width = 0;
      this._shared.scratch.height = 0;
      this._shared.emberCyan.width = 0;
      this._shared.emberCyan.height = 0;
      this._shared.emberAmber.width = 0;
      this._shared.emberAmber.height = 0;
    }
  }
}

export default SwarmTextMorph;
