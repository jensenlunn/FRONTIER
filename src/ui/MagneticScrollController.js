/**
 * MagneticScrollController — Zero-Hijack, Post-Inertia 4-Stage Center Alignment
 *
 * Design principles (peer-reviewed for FRONTIER's 4 full-viewport stages):
 * 1. 100% Native Scroll Ownership: NEVER calls preventDefault() on wheel/touch.
 * 2. True Momentum Settle: Uses Baseline `scrollend` + EMA velocity + contact/scrollbar
 *    guards + gentle 140ms confirmation window so macOS trackpad inertia and multi-notch
 *    mouse wheel scrolling are never interrupted or fought.
 * 3. Zero-Frame-Lag Yield: Any wheel, touch, scrollbar grab, scroll key, or external
 *    scrollY divergence (> 2.5px) cancels the glide synchronously on the same frame.
 * 4. Unhurried Luxury Glide: Distance-scaled C2 quintic curve (720ms–1180ms) with
 *    feather-soft deceleration and directional hysteresis so deliberate scrolls never
 *    yank backward.
 */

const State = Object.freeze({
  IDLE: 'IDLE',
  USER_SCROLL: 'USER_SCROLL',
  SETTLE_WAIT: 'SETTLE_WAIT',
  MAGNETIC_GLIDE: 'MAGNETIC_GLIDE',
  SUSPENDED: 'SUSPENDED',
});

const SCROLL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

const SMALL_STEP_KEYS = new Set(['ArrowUp', 'ArrowDown']);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class MagneticScrollController {
  #state = State.IDLE;
  #supportsScrollEnd = typeof window !== 'undefined' && 'onscrollend' in window;
  #anchors = [0, 0, 0, 0];
  #stageEls = [];

  // Kinematics & settle tracking
  #lastY = 0;
  #vEma = 0;
  #lastScrollDir = 1;
  #lastScrollTime = 0;
  #quietMs = 0;
  #nativeScrollEnd = false;
  #deferredScrollEnd = false;
  #lastInputSource = 'wheel'; // 'wheel' | 'touch' | 'key-step' | 'key-page' | 'scrollbar'

  // Contact & self-write guards
  #activeTouches = 0;
  #isScrollbarDragging = false;
  #isKeyHeld = false;
  #lastWrittenY = null;
  #ignoreTrailingScrollUntil = 0;

  // Active glide state
  #glide = null;

  // Lifecycle
  #ac = new AbortController();
  #ro = null;
  #mql = null;

  constructor({
    selectors = ['#vista', '.stage-left', '.stage-right', '#horizon'],
    portalSelector = '.portal-zone',
  } = {}) {
    if (typeof window === 'undefined') return;

    this.#lastY = window.scrollY;
    this.#mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.#stageEls = selectors.map((sel) => {
      const root = document.querySelector(sel);
      return { root, portal: root?.querySelector(portalSelector) ?? root };
    });

    if (this.#mql.matches || document.hidden) {
      this.#state = State.SUSPENDED;
    }

    this.recomputeAnchors();
    this.#bindEvents();
  }

  get state() {
    return this.#state;
  }

  recomputeAnchors() {
    const vh = Math.max(1, window.innerHeight);
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
    const curY = window.scrollY;

    const centerY = (el) => {
      if (!el) return 0;
      const r = el.getBoundingClientRect();
      return clamp(r.top + curY + r.height * 0.5 - vh * 0.5, 0, maxScroll);
    };

    const horizonRoot = this.#stageEls[3]?.root;
    const horizonRect = horizonRoot ? horizonRoot.getBoundingClientRect() : null;
    // On desktop #horizon is 100vh with 1fr/auto/1fr grid (maxScroll centers the hub + anchors footer).
    // On narrow mobile stacks where #horizon > 100vh, center its hub cleanly.
    const horizonTarget =
      horizonRect && horizonRect.height > vh * 1.12
        ? centerY(this.#stageEls[3]?.portal)
        : maxScroll;

    this.#anchors = [
      0,
      centerY(this.#stageEls[1]?.portal),
      centerY(this.#stageEls[2]?.portal),
      horizonTarget,
    ];
  }

  /** Programmatic silky glide (e.g., RETURN ↑ or brand anchor), still 100% interruptible by user input. */
  glideToStage(stageIndex) {
    if (this.#state === State.SUSPENDED) {
      const target = this.#anchors[clamp(stageIndex, 0, this.#anchors.length - 1)] ?? 0;
      window.scrollTo({ top: target, behavior: 'auto' });
      return;
    }
    this.recomputeAnchors();
    const idx = clamp(stageIndex, 0, this.#anchors.length - 1);
    const startY = window.scrollY;
    const targetY = this.#anchors[idx];
    const dist = Math.abs(targetY - startY);
    if (dist <= 1.5) {
      this.#state = State.IDLE;
      return;
    }
    const vh = Math.max(1, window.innerHeight);
    const duration = clamp(0.85 + 0.35 * Math.pow(dist / vh, 0.55), 0.85, 1.35);
    this.#glide = { startY, targetY, stageIndex: idx, duration, elapsed: 0, v0: 0 };
    this.#lastWrittenY = startY;
    this.#state = State.MAGNETIC_GLIDE;
  }

  /** Call once per frame inside InteractionEngine's RAF loop. */
  tick(rawDt) {
    if (this.#state === State.SUSPENDED) return;

    const dt = clamp(rawDt, 0.001, 0.05);
    const y = window.scrollY;
    const dy = y - this.#lastY;

    if (Math.abs(dy) > 0.15) {
      this.#lastScrollDir = dy > 0 ? 1 : -1;
    }

    const alpha = 1 - Math.exp(-dt / 0.045);
    this.#vEma = alpha * (dy / dt) + (1 - alpha) * this.#vEma;
    this.#lastY = y;

    const contactHeld =
      this.#activeTouches > 0 || this.#isScrollbarDragging || this.#isKeyHeld;

    if (this.#state === State.USER_SCROLL) {
      if (!contactHeld) {
        const idleMs = performance.now() - this.#lastScrollTime;
        if (!this.#supportsScrollEnd) {
          if (Math.abs(this.#vEma) < 14 && idleMs >= 210) {
            this.#state = State.SETTLE_WAIT;
            this.#quietMs = 0;
          }
        } else if (Math.abs(this.#vEma) < 12 && idleMs >= 320) {
          // Safety fallback when native scrollend fired during contact or was never emitted
          // (e.g., touch-drag/scrollbar-drag held stationary before release).
          this.#nativeScrollEnd = false;
          this.#deferredScrollEnd = false;
          this.#state = State.SETTLE_WAIT;
          this.#quietMs = 0;
        }
      }
      return;
    }

    if (this.#state === State.SETTLE_WAIT) {
      if (contactHeld) {
        this.#state = State.USER_SCROLL;
        this.#quietMs = 0;
        return;
      }
      this.#quietMs += dt * 1000;
      // 140ms quiet confirmation after native scrollend avoids pulling between mouse-wheel notches
      const confirmMs = this.#nativeScrollEnd ? 140 : 80;
      if (this.#quietMs >= confirmMs && Math.abs(this.#vEma) < 16) {
        this.#beginGlide(y);
      }
      return;
    }

    if (this.#state === State.MAGNETIC_GLIDE && this.#glide) {
      // Zero-frame-lag external scroll guard (scrollbar grab, Cmd+F, programmatic jump)
      if (this.#lastWrittenY !== null && Math.abs(y - this.#lastWrittenY) > 2.5) {
        this.#cancelToUserScroll('scrollbar');
        return;
      }

      const g = this.#glide;
      g.elapsed += dt;
      const u = clamp(g.elapsed / g.duration, 0, 1);

      let nextY;
      if (u >= 1) {
        nextY = g.targetY;
      } else if (Math.abs(g.v0) < 6) {
        // Warped C2 smootherstep: smooth launch + unhurried feather-soft deceleration tail
        const w = 1 - Math.pow(1 - u, 1.32);
        const s = w * w * w * (10 + w * (-15 + 6 * w));
        nextY = g.startY + (g.targetY - g.startY) * s;
      } else {
        // Velocity-matched C2 Quintic Hermite (zero overshoot, zero arrival jerk)
        const u2 = u * u;
        const u3 = u2 * u;
        const u4 = u3 * u;
        const u5 = u4 * u;
        const h00 = 1 - 10 * u3 + 15 * u4 - 6 * u5;
        const h10 = u - 6 * u3 + 8 * u4 - 3 * u5;
        const h01 = 10 * u3 - 15 * u4 + 6 * u5;
        nextY = h00 * g.startY + h10 * (g.v0 * g.duration) + h01 * g.targetY;
      }

      this.#lastWrittenY = nextY;
      this.#lastY = nextY;
      window.scrollTo({ top: nextY, behavior: 'instant' });

      if (u >= 1) {
        this.#glide = null;
        this.#vEma = 0;
        // Absorb trailing async scroll/scrollend from our own final scrollTo
        this.#ignoreTrailingScrollUntil = performance.now() + 90;
        this.#state = State.IDLE;
      }
    }
  }

  pause() {
    this.#glide = null;
    this.#lastWrittenY = null;
    this.#deferredScrollEnd = false;
    this.#state = State.SUSPENDED;
  }

  resume() {
    if (!this.#mql || this.#mql.matches || document.hidden) return;
    this.recomputeAnchors();
    this.#lastY = window.scrollY;
    this.#vEma = 0;
    this.#activeTouches = 0;
    this.#isScrollbarDragging = false;
    this.#isKeyHeld = false;
    this.#deferredScrollEnd = false;
    this.#state = State.IDLE;
  }

  destroy() {
    this.pause();
    this.#ac.abort();
    this.#ro?.disconnect();
  }

  #beginGlide(startY) {
    // Respect single ArrowUp/ArrowDown micro-nudge without rubber-banding back
    if (this.#lastInputSource === 'key-step') {
      this.#state = State.IDLE;
      return;
    }

    const stageIndex = this.#pickStage(startY);
    const targetY = this.#anchors[stageIndex];
    const delta = targetY - startY;
    const dist = Math.abs(delta);

    if (dist <= 2.0) {
      this.#state = State.IDLE;
      return;
    }

    const vh = Math.max(1, window.innerHeight);
    // Distance-adaptive slow luxury duration: ~720ms for small nudges, ~1180ms for half-screen glides
    const duration = clamp(0.72 + 0.46 * Math.pow(dist / (0.5 * vh), 0.62), 0.72, 1.18);

    const sameDir = Math.sign(this.#vEma) === Math.sign(delta);
    const maxV0 = 1.15 * (dist / duration);
    const v0 = sameDir ? clamp(this.#vEma, -maxV0, maxV0) : 0;

    this.#glide = { startY, targetY, stageIndex, duration, elapsed: 0, v0 };
    this.#lastWrittenY = startY;
    this.#state = State.MAGNETIC_GLIDE;
  }

  #pickStage(y) {
    const anchors = this.#anchors;
    // Find surrounding pair [i, i + 1]
    if (y <= anchors[0]) return 0;
    if (y >= anchors[anchors.length - 1]) return anchors.length - 1;

    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i];
      const b = anchors[i + 1];
      if (y >= a && y <= b) {
        const span = Math.max(1, b - a);
        const ratio = (y - a) / span;
        // Gentle directional awareness:
        // Scrolling down past 32% advances to next stage; scrolling up past 68% returns to prev stage.
        // Prevents ever feeling yanked backward against intentional scroll direction.
        if (this.#lastScrollDir > 0) {
          return ratio >= 0.32 ? i + 1 : i;
        }
        return ratio <= 0.68 ? i : i + 1;
      }
    }
    return 0;
  }

  #cancelToUserScroll(source = 'wheel') {
    this.#glide = null;
    this.#lastWrittenY = null;
    this.#nativeScrollEnd = false;
    this.#deferredScrollEnd = false;
    this.#quietMs = 0;
    this.#lastInputSource = source;
    this.#lastScrollTime = performance.now();
    if (this.#state !== State.SUSPENDED) {
      this.#state = State.USER_SCROLL;
    }
  }

  #onContactReleased() {
    if (this.#state !== State.USER_SCROLL) return;
    const contactHeld =
      this.#activeTouches > 0 || this.#isScrollbarDragging || this.#isKeyHeld;
    if (contactHeld) return;

    this.#lastScrollTime = performance.now();
    // If native scrollend already fired while contact was still held and momentum is settled,
    // proceed directly into SETTLE_WAIT instead of stranding in USER_SCROLL.
    if (this.#deferredScrollEnd && Math.abs(this.#vEma) < 14) {
      this.#deferredScrollEnd = false;
      this.#nativeScrollEnd = true;
      this.#quietMs = 0;
      this.#state = State.SETTLE_WAIT;
    }
  }

  #bindEvents() {
    const { signal } = this.#ac;
    const passive = { passive: true, signal };

    window.addEventListener('wheel', () => this.#cancelToUserScroll('wheel'), passive);

    window.addEventListener(
      'touchstart',
      (e) => {
        this.#activeTouches = e.touches.length;
        this.#cancelToUserScroll('touch');
      },
      passive
    );

    window.addEventListener('touchmove', () => this.#cancelToUserScroll('touch'), passive);

    const onTouchRelease = (e) => {
      this.#activeTouches = e.touches.length;
      if (this.#activeTouches === 0) {
        this.#onContactReleased();
      } else {
        this.#lastScrollTime = performance.now();
      }
    };
    window.addEventListener('touchend', onTouchRelease, passive);
    window.addEventListener('touchcancel', onTouchRelease, passive);

    window.addEventListener(
      'pointerdown',
      (e) => {
        const onScrollbar =
          e.clientX >= document.documentElement.clientWidth || e.clientX <= 0;
        if (onScrollbar) {
          this.#isScrollbarDragging = true;
          this.#cancelToUserScroll('scrollbar');
        } else if (e.pointerType !== 'mouse' && this.#state === State.MAGNETIC_GLIDE) {
          this.#cancelToUserScroll('touch');
        }
      },
      { passive: true, capture: true, signal }
    );

    const clearDrag = () => {
      if (!this.#isScrollbarDragging) return;
      this.#isScrollbarDragging = false;
      this.#onContactReleased();
    };
    window.addEventListener('pointerup', clearDrag, passive);
    window.addEventListener('pointercancel', clearDrag, passive);

    window.addEventListener(
      'blur',
      () => {
        const hadContact =
          this.#isScrollbarDragging || this.#isKeyHeld || this.#activeTouches > 0;
        this.#isScrollbarDragging = false;
        this.#isKeyHeld = false;
        this.#activeTouches = 0;
        if (hadContact) this.#onContactReleased();
      },
      { signal }
    );

    window.addEventListener(
      'keydown',
      (e) => {
        if (!SCROLL_KEYS.has(e.key)) return;
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
        this.#isKeyHeld = true;
        this.#cancelToUserScroll(SMALL_STEP_KEYS.has(e.key) ? 'key-step' : 'key-page');
      },
      { signal }
    );

    window.addEventListener(
      'keyup',
      (e) => {
        if (SCROLL_KEYS.has(e.key) && this.#isKeyHeld) {
          this.#isKeyHeld = false;
          this.#onContactReleased();
        }
      },
      { signal }
    );

    window.addEventListener(
      'scroll',
      () => {
        if (this.#state === State.SUSPENDED) return;

        // Ignore trailing async scroll events right after our own glide finished
        if (
          this.#state === State.IDLE &&
          performance.now() < this.#ignoreTrailingScrollUntil &&
          this.#lastWrittenY !== null &&
          Math.abs(window.scrollY - this.#lastWrittenY) <= 2.5
        ) {
          return;
        }

        // Ignore self-generated scroll events during active glide
        if (
          this.#state === State.MAGNETIC_GLIDE &&
          this.#lastWrittenY !== null &&
          Math.abs(window.scrollY - this.#lastWrittenY) <= 2.5
        ) {
          return;
        }

        this.#cancelToUserScroll(this.#isScrollbarDragging ? 'scrollbar' : this.#lastInputSource);
      },
      passive
    );

    if (this.#supportsScrollEnd) {
      window.addEventListener(
        'scrollend',
        () => {
          if (this.#state !== State.USER_SCROLL) return;
          const contactHeld =
            this.#activeTouches > 0 || this.#isScrollbarDragging || this.#isKeyHeld;
          if (!contactHeld) {
            this.#deferredScrollEnd = false;
            this.#nativeScrollEnd = true;
            this.#quietMs = 0;
            this.#state = State.SETTLE_WAIT;
          } else {
            this.#deferredScrollEnd = true;
          }
        },
        passive
      );
    }

    const onLayoutChange = () => {
      // Cancel any in-flight glide so we never glide to stale coordinates
      if (this.#state === State.MAGNETIC_GLIDE) {
        this.#glide = null;
        this.#lastWrittenY = null;
        this.#state = State.IDLE;
      }
      this.recomputeAnchors();
    };

    window.addEventListener('resize', onLayoutChange, passive);
    document.fonts?.ready.then(() => this.recomputeAnchors());

    if (typeof ResizeObserver !== 'undefined') {
      this.#ro = new ResizeObserver(() => this.recomputeAnchors());
      this.#ro.observe(document.documentElement);
    }

    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.pause();
        else this.resume();
      },
      { signal }
    );

    this.#mql.addEventListener(
      'change',
      (e) => {
        if (e.matches) this.pause();
        else this.resume();
      },
      { signal }
    );
  }
}

export default MagneticScrollController;
