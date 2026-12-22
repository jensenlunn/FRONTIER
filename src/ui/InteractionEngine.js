export class InteractionEngine {
  constructor(options = {}) {
    this._scrollDamping = options.scrollDamping ?? 7.5;
    this._pointerDamping = options.pointerDamping ?? 10;
    this._velocityDecay = options.velocityDecay ?? 6.5;
    this._velocityScale = options.velocityScale ?? 0.045;
    this._destroyed = false; this._rafId = null; this._lastTime = 0;
    this._targetScroll = 0; this._smoothScroll = 0; this._scrollVelocity = 0;
    this._targetPointerX = 0; this._targetPointerY = 0; this._smoothPointerX = 0; this._smoothPointerY = 0;
    this._lastClientX = null; this._lastClientY = null; this._rawPointerSpeed = 0; this._pointerVelocity = 0;
    this._vw = 1; this._vh = 1; this._maxScroll = 0; this._paused = false;
    this._subscribers = new Set(); this._magneticItems = new Map();
    this._state = { scroll: 0, targetScroll: 0, scrollVelocity: 0, pointer: { x: 0, y: 0 }, pointerVelocity: 0 };
    if (typeof options.onUpdate === 'function') this._subscribers.add(options.onUpdate);
    this._onScroll = () => this._syncScrollTarget();
    this._refreshMaxScroll = () => {
      this._maxScroll = Math.max(0, document.documentElement.scrollHeight - this._vh);
      this._syncScrollTarget();
    };
    this._onResize = () => {
      this._vw = Math.max(1, window.innerWidth);
      this._vh = Math.max(1, window.innerHeight);
      this._refreshMaxScroll();
    };
    this._onVisibilityChange = () => {
      if (this._destroyed) return;
      if (document.hidden) {
        this._paused = true;
        if (this._rafId !== null) {
          window.cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
      } else if (this._paused) {
        this._paused = false;
        this._lastTime = performance.now();
        if (this._rafId === null) {
          this._rafId = window.requestAnimationFrame(this._tick);
        }
      }
    };
    this._onPointerMove = (e) => {
      this._targetPointerX = Math.max(-1, Math.min(1, (e.clientX / this._vw) * 2 - 1));
      this._targetPointerY = Math.max(-1, Math.min(1, -((e.clientY / this._vh) * 2 - 1)));
      if (this._lastClientX !== null) {
        const s = Math.min(1, Math.hypot(e.clientX - this._lastClientX, e.clientY - this._lastClientY) * this._velocityScale);
        if (s > this._rawPointerSpeed) this._rawPointerSpeed = s;
      }
      this._lastClientX = e.clientX; this._lastClientY = e.clientY;
    };
    this._onPointerLeave = () => { this._lastClientX = null; this._lastClientY = null; this._rawPointerSpeed = 0; };
    this._tick = this._loop.bind(this);
    if (typeof window !== 'undefined') {
      this._onResize(); this._smoothScroll = this._targetScroll;
      window.addEventListener('scroll', this._onScroll, { passive: true });
      window.addEventListener('resize', this._onResize, { passive: true });
      window.addEventListener('pointermove', this._onPointerMove, { passive: true });
      document.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
      document.addEventListener('visibilitychange', this._onVisibilityChange);
      if (typeof ResizeObserver === 'function' && document.documentElement) {
        this._ro = new ResizeObserver(this._refreshMaxScroll);
        this._ro.observe(document.documentElement);
      }
      this._lastTime = performance.now();
      if (!document.hidden) {
        this._rafId = window.requestAnimationFrame(this._tick);
      } else {
        this._paused = true;
      }
    }
  }
  onUpdate(cb) { if (typeof cb === 'function') this._subscribers.add(cb); return () => this._subscribers.delete(cb); }
  bindMagnetic(selector, options = {}) {
    const strength = options.strength ?? 0.32, maxOffset = options.maxOffset ?? 18, damping = options.damping ?? 12;
    document.querySelectorAll(selector).forEach((el) => {
      const item = { el, strength, maxOffset, damping, tx: 0, ty: 0, cx: 0, cy: 0, active: false, isCleared: true };
      item.onMove = (e) => {
        if (e.pointerType === 'touch') return;
        const r = el.getBoundingClientRect();
        item.tx = Math.max(-maxOffset, Math.min(maxOffset, (e.clientX - (r.left + r.width * 0.5)) * strength));
        item.ty = Math.max(-maxOffset, Math.min(maxOffset, (e.clientY - (r.top + r.height * 0.5)) * strength));
        item.active = true;
      };
      item.onLeave = () => { item.tx = 0; item.ty = 0; item.active = false; };
      el.addEventListener('pointermove', item.onMove, { passive: true });
      el.addEventListener('pointerleave', item.onLeave, { passive: true });
      this._magneticItems.set(el, item);
    });
  }
  _syncScrollTarget() {
    const maxS = this._maxScroll;
    this._targetScroll = maxS > 0 ? Math.min(1, Math.max(0, window.scrollY / maxS)) : 0;
  }
  _loop(now) {
    if (this._destroyed) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    const prev = this._smoothScroll;
    this._smoothScroll += (this._targetScroll - this._smoothScroll) * (1 - Math.exp(-this._scrollDamping * dt));
    this._scrollVelocity = (this._smoothScroll - prev) / dt;
    const pa = 1 - Math.exp(-this._pointerDamping * dt);
    this._smoothPointerX += (this._targetPointerX - this._smoothPointerX) * pa;
    this._smoothPointerY += (this._targetPointerY - this._smoothPointerY) * pa;
    this._rawPointerSpeed *= Math.exp(-this._velocityDecay * dt);
    this._pointerVelocity += (this._rawPointerSpeed - this._pointerVelocity) * (1 - Math.exp(-12 * dt));
    this._magneticItems.forEach((item) => {
      const ma = 1 - Math.exp(-item.damping * dt);
      item.cx += (item.tx - item.cx) * ma; item.cy += (item.ty - item.cy) * ma;
      if (!item.active && Math.abs(item.cx) < 0.05 && Math.abs(item.cy) < 0.05) {
        if (!item.isCleared) {
          item.el.style.transform = '';
          item.isCleared = true;
        }
      } else {
        item.isCleared = false;
        item.el.style.transform = `translate3d(${item.cx.toFixed(2)}px, ${item.cy.toFixed(2)}px, 0)`;
      }
    });
    const state = this._state;
    state.scroll = this._smoothScroll;
    state.targetScroll = this._targetScroll;
    state.scrollVelocity = this._scrollVelocity;
    state.pointer.x = this._smoothPointerX;
    state.pointer.y = this._smoothPointerY;
    state.pointerVelocity = this._pointerVelocity;
    this._subscribers.forEach((cb) => cb(state, dt));
    if (!this._paused && !this._destroyed) {
      this._rafId = window.requestAnimationFrame(this._tick);
    }
  }
  destroy() {
    this._destroyed = true;
    if (this._rafId !== null) window.cancelAnimationFrame(this._rafId);
    if (this._ro) this._ro.disconnect();
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }
}
export default InteractionEngine;
