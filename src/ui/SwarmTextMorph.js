/**
 * SwarmTextMorph — Quantum Particle Swarm Text Shatter & Reassembly
 *
 * Strictly scoped to Section 2 (.zone-left) and Section 3 (.zone-right)
 * portal link text elements. Preserves crisp resting DOM typography and
 * hands off to a high-DPI particle-swarm canvas during hover/focus morphs.
 */

function smootherstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

class MorphInstance {
  constructor(linkEl, nameEl, targetText, alignRight) {
    this.linkEl = linkEl;
    this.nameEl = nameEl;
    this.sourceText = nameEl.textContent.trim();
    this.targetText = targetText;
    this.alignRight = alignRight;

    this.padX = 68;
    this.padY = 44;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.progress = 0; // 0 = source lab name, 1 = target flagship model
    this.targetProgress = 0;
    this.isHovered = false;
    this.isActive = false;
    this.time = Math.random() * 100;

    this.particles = [];
    this.embers = [];
    this.srcWidth = 0;
    this.dstWidth = 0;
    this.boxWidth = 0;
    this.boxHeight = 0;
    this.fontSize = 48;
    this.targetFontSize = 48;
    this.fontFamily = "'Syne', sans-serif";
    this.fontWeight = '700';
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
  }

  _bindEvents() {
    this._onEnter = () => {
      this.isHovered = true;
      this.targetProgress = 1;
      if (this.reducedMotion) {
        this.labelEl.textContent = this.targetText;
        return;
      }
      if (!this.particles.length) {
        this.sample();
      }
      this._setCanvasActive(true);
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

  _setCanvasActive(active) {
    this.isActive = active;
    this.nameEl.classList.toggle('is-morphing', active);
  }

  _syncWidth(toTarget) {
    if (!this.srcWidth || !this.dstWidth) return;
    const w = toTarget ? this.dstWidth : this.srcWidth;
    this.nameEl.style.width = `${Math.ceil(w)}px`;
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
    const lineHeight = parseFloat(style.lineHeight) || this.fontSize * 1.06;

    const zone = this.linkEl.closest('.portal-zone');
    const zoneW = zone ? zone.getBoundingClientRect().width : window.innerWidth * 0.5;
    const maxTextWidth = Math.max(160, zoneW - 110);

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');

    mCtx.font = this._buildFont(this.fontSize);
    const srcMetrics = mCtx.measureText(this.sourceText);
    this.srcWidth = Math.ceil(srcMetrics.width);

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

    this.boxWidth = Math.max(this.srcWidth, this.dstWidth);
    this.boxHeight = Math.ceil(lineHeight + 8);
    this.baselineY = Math.round(this.padY + this.boxHeight * 0.78);

    if (prevWidth && this.isHovered) {
      this.nameEl.style.width = `${Math.ceil(this.dstWidth)}px`;
    } else {
      this.nameEl.style.width = `${Math.ceil(this.srcWidth)}px`;
    }

    const totalW = this.boxWidth + this.padX * 2;
    const totalH = this.boxHeight + this.padY * 2;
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

    const srcPts = this._rasterizePoints(this.sourceText, this.fontSize, totalW, totalH);
    const dstPts = this._rasterizePoints(this.targetText, this.targetFontSize, totalW, totalH);

    this._buildParticles(srcPts, dstPts, totalW);
    this._buildEmbers(dstPts);
  }

  _rasterizePoints(text, fontSize, w, h) {
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true });

    ctx.clearRect(0, 0, w, h);
    ctx.font = this._buildFont(fontSize);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';

    const drawX = this.alignRight ? w - this.padX : this.padX;
    ctx.textAlign = this.alignRight ? 'right' : 'left';
    ctx.fillText(text, drawX, this.baselineY);

    const img = ctx.getImageData(0, 0, w, h).data;
    const step = 2;
    const pts = [];

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const a = img[(y * w + x) * 4 + 3];
        if (a > 96) {
          pts.push({ x, y, a: a / 255 });
        }
      }
    }

    const maxPts = 1450;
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
      this.particles = [];
      return;
    }

    const dir = this.alignRight ? -1 : 1;
    srcPts.sort((a, b) => (a.x - b.x) * dir + (a.y - b.y) * 0.15);
    dstPts.sort((a, b) => (a.x - b.x) * dir + (a.y - b.y) * 0.15);

    const count = Math.max(srcPts.length, dstPts.length);
    const particles = new Array(count);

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
      const burstRadius = 18 + rand2 * 44;

      const cx = mx + Math.cos(angle) * burstRadius * 1.15 + dir * (10 + rand3 * 20);
      const cy = my + Math.sin(angle) * burstRadius * 0.85 - (rand2 - 0.45) * 26;

      const normX = this.alignRight
        ? clamp((totalW - this.padX - s.x) / Math.max(1, this.boxWidth), 0, 1)
        : clamp((s.x - this.padX) / Math.max(1, this.boxWidth), 0, 1);

      const delay = normX * 0.24 + rand3 * 0.10;
      const colorBucket = rand1 < 0.22 ? 2 : rand1 < 0.72 ? 1 : 0;

      particles[i] = {
        sx: s.x,
        sy: s.y,
        dx: d.x,
        dy: d.y,
        cx,
        cy,
        delay,
        size: 1.05 + rand2 * 1.15,
        phase: rand1 * Math.PI * 2,
        freq: 2.2 + rand3 * 2.8,
        swirl: (rand2 - 0.5) * 18,
        colorBucket,
        px: s.x,
        py: s.y,
      };
    }

    this.particles = particles;
  }

  _buildEmbers(dstPts) {
    this.embers = [];
    if (!dstPts.length) return;
    const emberCount = 22;
    for (let i = 0; i < emberCount; i++) {
      const anchor = dstPts[Math.floor((i / emberCount) * dstPts.length)];
      this.embers.push({
        ax: anchor.x,
        ay: anchor.y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.9 + Math.random() * 1.3,
        rx: 4 + Math.random() * 10,
        ry: 6 + Math.random() * 14,
        amber: i % 4 === 0,
        size: 0.9 + Math.random() * 1.1,
      });
    }
  }

  update(dt) {
    if (this.reducedMotion || !this.isActive) return;

    this.time += dt;

    const speed = this.targetProgress > this.progress ? 1.55 : 1.75;
    const diff = this.targetProgress - this.progress;
    if (Math.abs(diff) <= speed * dt) {
      this.progress = this.targetProgress;
    } else {
      this.progress += Math.sign(diff) * speed * dt;
    }

    if (this.progress <= 0.0005 && this.targetProgress === 0) {
      this.progress = 0;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this._setCanvasActive(false);
      return;
    }

    this._render();
  }

  _render() {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const p = this.progress;
    const drawX = this.alignRight ? w - this.padX : this.padX;

    if (p < 0.14) {
      const a = 1 - smootherstep(p / 0.14);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = this._buildFont(this.fontSize);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = this.alignRight ? 'right' : 'left';
      ctx.fillStyle = '#f4f7fc';
      ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
      ctx.shadowBlur = 18;
      ctx.fillText(this.sourceText, drawX, this.baselineY);
      ctx.restore();
    }

    if (p > 0.80) {
      const a = smootherstep((p - 0.80) / 0.20);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = this._buildFont(this.targetFontSize);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = this.alignRight ? 'right' : 'left';

      const grad = ctx.createLinearGradient(
        this.alignRight ? drawX - this.dstWidth : drawX,
        this.baselineY - this.targetFontSize,
        this.alignRight ? drawX : drawX + this.dstWidth,
        this.baselineY
      );
      const shimmer = 0.5 + 0.5 * Math.sin(this.time * 1.8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(clamp(0.35 + shimmer * 0.3, 0.15, 0.85), '#d8f3ff');
      grad.addColorStop(1, '#fff3e6');

      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(56, 189, 248, 0.52)';
      ctx.shadowBlur = 24;
      ctx.fillText(this.targetText, drawX, this.baselineY);
      ctx.restore();
    }

    const swarmAlpha =
      p < 0.08
        ? smootherstep(p / 0.08)
        : p > 0.88
          ? 1 - smootherstep((p - 0.88) / 0.12)
          : 1;

    if (swarmAlpha > 0.005) {
      const pts = this.particles;
      const span = 0.66;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const rawT = (p - pt.delay) / span;
        const t = smootherstep(rawT);
        const inv = 1 - t;

        let x = inv * inv * pt.sx + 2 * inv * t * pt.cx + t * t * pt.dx;
        let y = inv * inv * pt.sy + 2 * inv * t * pt.cy + t * t * pt.dy;

        const energy = Math.sin(Math.PI * t);
        if (energy > 0.001) {
          const wave = this.time * pt.freq + pt.phase;
          x += Math.cos(wave) * pt.swirl * energy;
          y += Math.sin(wave * 1.15) * pt.swirl * 0.72 * energy;
        }

        const vx = x - pt.px;
        const vy = y - pt.py;
        const speedSq = vx * vx + vy * vy;

        let color;
        if (energy < 0.18) {
          color = 'rgba(244, 247, 252, ';
        } else if (pt.colorBucket === 2) {
          color = 'rgba(251, 146, 60, ';
        } else if (pt.colorBucket === 1) {
          color = 'rgba(56, 189, 248, ';
        } else {
          color = 'rgba(224, 242, 254, ';
        }

        const alpha = clamp(swarmAlpha * (0.45 + 0.55 * energy), 0, 1);

        if (speedSq > 2.2 && energy > 0.12) {
          ctx.strokeStyle = `${color}${(alpha * 0.88).toFixed(3)})`;
          ctx.lineWidth = pt.size * (0.85 + energy * 0.45);
          ctx.beginPath();
          ctx.moveTo(x - vx * 1.5, y - vy * 1.5);
          ctx.lineTo(x, y);
          ctx.stroke();
        } else {
          const sz = pt.size * (1 + energy * 0.55);
          ctx.fillStyle = `${color}${alpha.toFixed(3)})`;
          ctx.fillRect(x - sz * 0.5, y - sz * 0.5, sz, sz);
        }

        pt.px = x;
        pt.py = y;
      }

      ctx.restore();
    }

    if (p > 0.84) {
      const emberAlpha = smootherstep((p - 0.84) / 0.16);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.embers.length; i++) {
        const e = this.embers[i];
        const ph = this.time * e.speed + e.phase;
        const ex = e.ax + Math.cos(ph) * e.rx;
        const ey = e.ay + Math.sin(ph * 1.3) * e.ry - 4;
        const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(ph * 2.1));
        ctx.fillStyle = e.amber
          ? `rgba(251, 146, 60, ${(emberAlpha * pulse * 0.65).toFixed(3)})`
          : `rgba(56, 189, 248, ${(emberAlpha * pulse * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  destroy() {
    this.linkEl.removeEventListener('pointerenter', this._onEnter);
    this.linkEl.removeEventListener('pointerleave', this._onLeave);
    this.linkEl.removeEventListener('focus', this._onEnter);
    this.linkEl.removeEventListener('blur', this._onLeave);
  }
}

export class SwarmTextMorph {
  constructor(modelMap = {}, selector = '.zone-left .portal-link, .zone-right .portal-link') {
    this.modelMap = modelMap;
    this.instances = [];
    this._resizeTimer = null;

    const links = document.querySelectorAll(selector);
    links.forEach((linkEl) => {
      const nameEl = linkEl.querySelector('.link-name');
      if (!nameEl) return;

      const labName = nameEl.textContent.trim();
      const targetModel = linkEl.dataset.model || nameEl.dataset.model || this.modelMap[labName];
      if (!targetModel) return;

      const alignRight = Boolean(linkEl.closest('.zone-right'));
      this.instances.push(new MorphInstance(linkEl, nameEl, targetModel, alignRight));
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
