export class InteractionEngine {
  constructor(options = {}) {
    this._scrollDamping = options.scrollDamping ?? 7.5;
    this._pointerDamping = options.pointerDamping ?? 10;
    this._velocityDecay = options.velocityDecay ?? 6.5;
    this._velocityScale = options.velocityScale ?? 0.045;

    this._destroyed = false;
    this._paused = false;
    this._rafId = null;
    this._lastTime = 0;

    this._targetScroll = 0;
    this._smoothScroll = 0;
    this._targetPointerX = 0;
    this._targetPointerY = 0;
    this._smoothPointerX = 0;
    this._smoothPointerY = 0;
    this._lastClientX = null;
    this._lastClientY = null;
    this._rawPointerSpeed = 0;
    this._pointerVelocity = 0;

    this._vw = 1;
    this._vh = 1;
    this._subscribers = new Set();
    this._ac = new AbortController();

    // Reusable frame-state container to avoid per-frame object allocation
    this._state = {
      scroll: 0,
      targetScroll: 0,
      pointer: { x: 0, y: 0 },
      pointerVelocity: 0,
    };

    if (typeof options.onUpdate === 'function') {
      this._subscribers.add(options.onUpdate);
    }

    this._onScroll = () => this._syncScrollTarget();
    this._onResize = () => {
      this._vw = Math.max(1, window.innerWidth);
      this._vh = Math.max(1, window.innerHeight);
      this._syncScrollTarget();
    };
    this._onPointerMove = (e) => {
      this._targetPointerX = Math.max(-1, Math.min(1, (e.clientX / this._vw) * 2 - 1));
      this._targetPointerY = Math.max(-1, Math.min(1, -((e.clientY / this._vh) * 2 - 1)));
      if (this._lastClientX !== null) {
        const s = Math.min(
          1,
          Math.hypot(e.clientX - this._lastClientX, e.clientY - this._lastClientY) *
            this._velocityScale
        );
        if (s > this._rawPointerSpeed) this._rawPointerSpeed = s;
      }
      this._lastClientX = e.clientX;
      this._lastClientY = e.clientY;
    };
    this._onPointerLeave = () => {
      this._lastClientX = null;
      this._lastClientY = null;
      this._rawPointerSpeed = 0;
    };
    this._onVisibilityChange = () => {
      if (document.hidden) {
        this.pause();
      } else {
        this.resume();
      }
    };

    this._tick = this._loop.bind(this);

    if (typeof window !== 'undefined') {
      const { signal } = this._ac;
      const passive = { passive: true, signal };
      this._onResize();
      this._smoothScroll = this._targetScroll;

      window.addEventListener('scroll', this._onScroll, passive);
      window.addEventListener('resize', this._onResize, passive);
      window.addEventListener('pointermove', this._onPointerMove, passive);
      document.addEventListener('pointerleave', this._onPointerLeave, passive);
      document.addEventListener('visibilitychange', this._onVisibilityChange, { signal });

      if (document.hidden) {
        this._paused = true;
      } else {
        this._startLoop();
      }
    }
  }

  get isPaused() {
    return this._paused;
  }

  onUpdate(cb) {
    if (typeof cb === 'function') this._subscribers.add(cb);
    return () => this._subscribers.delete(cb);
  }

  pause() {
    if (this._paused) return;
    this._paused = true;
    if (this._rafId !== null) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  resume() {
    if (this._destroyed || !this._paused) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this._paused = false;
    this._syncScrollTarget();
    this._startLoop();
  }

  _startLoop() {
    if (this._destroyed || this._paused || this._rafId !== null) return;
    this._lastTime = performance.now();
    this._rafId = window.requestAnimationFrame(this._tick);
  }

  _syncScrollTarget() {
    const maxS = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    this._targetScroll = maxS > 0 ? Math.min(1, Math.max(0, window.scrollY / maxS)) : 0;
  }

  _loop(now) {
    this._rafId = null;
    if (this._destroyed || this._paused) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;

    this._smoothScroll +=
      (this._targetScroll - this._smoothScroll) * (1 - Math.exp(-this._scrollDamping * dt));

    const pa = 1 - Math.exp(-this._pointerDamping * dt);
    this._smoothPointerX += (this._targetPointerX - this._smoothPointerX) * pa;
    this._smoothPointerY += (this._targetPointerY - this._smoothPointerY) * pa;

    this._rawPointerSpeed *= Math.exp(-this._velocityDecay * dt);
    this._pointerVelocity +=
      (this._rawPointerSpeed - this._pointerVelocity) * (1 - Math.exp(-12 * dt));

    this._state.scroll = this._smoothScroll;
    this._state.targetScroll = this._targetScroll;
    this._state.pointer.x = this._smoothPointerX;
    this._state.pointer.y = this._smoothPointerY;
    this._state.pointerVelocity = this._pointerVelocity;

    this._subscribers.forEach((cb) => cb(this._state, dt));
    if (!this._destroyed && !this._paused) {
      this._rafId = window.requestAnimationFrame(this._tick);
    }
  }

  destroy() {
    this._destroyed = true;
    this.pause();
    this._ac.abort();
    this._subscribers.clear();
  }
}

export default InteractionEngine;
