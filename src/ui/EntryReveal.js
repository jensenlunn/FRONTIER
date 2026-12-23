/**
 * EntryReveal — Top-Right Luminous Dot Buffer & Radial Flow-Light Curtain Reveal
 *
 * State machine on <html data-entry="...">:
 *   - 'boot'      : t=0ms dark curtain (#04070c) with only the top-right .frontier-dot glowing
 *   - 'ready'     : fonts & first WebGL frame settled; brief optical stabilization if needed
 *   - 'expanding' : FrontierAura uIntroWave sweeps outward from .frontier-dot while synchronously
 *                   wiping the curtain via radial CSS mask-image
 *   - 'refresh'   : repeat-visit / reduced-motion silent font-gate (no curtain/ripple; waits
 *                   briefly for cached fonts to decode so typography never jumps)
 *   - 'revealed'  : curtain removed from DOM, sessionStorage marked for instant repeat visits
 */

const SESSION_KEY = 'frontier_entered';
const FONT_TIMEOUT_MS = 1200;
const REFRESH_FONT_TIMEOUT_MS = 1000;
const WEBGL_TIMEOUT_MS = 1500;
const OPTICAL_FLOOR_MS = 160;
const FAST_BYPASS_MS = 100;
const INTRO_WAVE_DURATION_MS = 920;
const FALLBACK_FADE_MS = 460;
const REDUCED_FADE_MS = 200;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitTwoFrames() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

function waitForHeroFonts() {
  if (!document.fonts) return Promise.resolve();
  const targets = [
    '800 1em "Syne"',
    '700 1em "Syne"',
    '400 1em "Plus Jakarta Sans"',
    '500 1em "JetBrains Mono"',
  ];
  const loads = typeof document.fonts.load === 'function'
    ? targets.map((desc) => document.fonts.load(desc).catch(() => null))
    : [];
  return Promise.all([
    Promise.allSettled(loads),
    document.fonts.ready.catch(() => null),
  ]);
}

function supportsCssMask() {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
  return (
    CSS.supports('mask-image', 'radial-gradient(circle at 50% 50%, transparent 10px, #000 20px)') ||
    CSS.supports('-webkit-mask-image', 'radial-gradient(circle at 50% 50%, transparent 10px, #000 20px)')
  );
}

export class EntryReveal {
  constructor({ hasWebGL = false, aura = null } = {}) {
    this.hasWebGL = Boolean(hasWebGL);
    this.aura = aura || null;
    this.root = document.documentElement;
    this.curtainEl = document.getElementById('entry-curtain');
    this.triggerEl = document.getElementById('frontier-trigger');
    this.mainEl = document.querySelector('main');

    this._started = false;
    this._finished = false;
    this._safetyTimer = null;
    this._lastMaskKey = '';
    this._bootStartMs = typeof window.__frontierEntryStart === 'number'
      ? window.__frontierEntryStart
      : performance.now();

    this._onPageShow = (e) => {
      if (e.persisted) this.forceReveal();
    };
    window.addEventListener('pageshow', this._onPageShow);

    // Capture-phase early-open hook: if the user clicks the top-right orb or presses '/' / Cmd+K
    // before the intro finishes, clear the curtain immediately BEFORE FrontierCommand.open() measures origin
    this._onEarlyTriggerClick = () => {
      if (!this._finished) this.forceReveal();
    };
    this._onEarlyKeyDown = (e) => {
      if (this._finished) return;
      const isCmdK = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k';
      const isSlash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (isSlash || isCmdK) this.forceReveal();
    };
    if (this.triggerEl) {
      this.triggerEl.addEventListener('click', this._onEarlyTriggerClick, true);
    }
    window.addEventListener('keydown', this._onEarlyKeyDown, true);
  }

  _clearInlineWatchdog() {
    if (window.__frontierEntryWatchdog) {
      clearTimeout(window.__frontierEntryWatchdog);
      window.__frontierEntryWatchdog = null;
    }
  }

  _clearSafetyTimer() {
    if (this._safetyTimer) {
      clearTimeout(this._safetyTimer);
      this._safetyTimer = null;
    }
  }

  _detachEarlyHooks() {
    if (this.triggerEl) {
      this.triggerEl.removeEventListener('click', this._onEarlyTriggerClick, true);
    }
    window.removeEventListener('keydown', this._onEarlyKeyDown, true);
  }

  _markSessionEntered() {
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch (_) {}
  }

  _getDotOrigin() {
    const dot = (this.triggerEl && this.triggerEl.querySelector('.frontier-dot')) || this.triggerEl;
    if (dot) {
      const rect = dot.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.5,
        };
      }
    }
    return {
      x: Math.max(window.innerWidth - 48, 24),
      y: 36,
    };
  }

  async start() {
    if (this._started || this._finished) return;
    this._started = true;

    const initialState = this.root.dataset.entry;

    // Silent refresh / reduced-motion path: no curtain or ripple, just wait briefly for cached fonts
    // so Syne 800 is decoded before text becomes visible (zero FOUT / zero layout jump)
    if (initialState === 'refresh') {
      await Promise.race([waitForHeroFonts(), delay(REFRESH_FONT_TIMEOUT_MS)]);
      this.forceReveal();
      return;
    }

    if (initialState === 'revealed' || !this.curtainEl) {
      this.forceReveal();
      return;
    }
    if (this.mainEl) this.mainEl.inert = true;

    const fontsGate = Promise.race([waitForHeroFonts(), delay(FONT_TIMEOUT_MS)]);
    const webglGate = this.hasWebGL
      ? Promise.race([waitTwoFrames(), delay(WEBGL_TIMEOUT_MS)])
      : Promise.resolve();

    await Promise.all([fontsGate, webglGate]);
    if (this._finished) return;

    const isReduced = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    if (isReduced) {
      this._fadeOutCurtain(REDUCED_FADE_MS);
      return;
    }

    // Brief optical-stabilization floor so the dot doesn't flicker for 1–2 frames on mid-speed loads,
    // while avoiding artificial latency on instant (<100ms) warm loads.
    const elapsed = performance.now() - this._bootStartMs;
    if (elapsed >= FAST_BYPASS_MS && elapsed < OPTICAL_FLOOR_MS) {
      this.root.dataset.entry = 'ready';
      await delay(OPTICAL_FLOOR_MS - elapsed);
      if (this._finished) return;
    }

    this._beginExpandingReveal();
  }

  _beginExpandingReveal() {
    if (this._finished) return;
    this._clearInlineWatchdog();

    this.root.dataset.entry = 'expanding';
    if (this.mainEl) this.mainEl.inert = false;
    if (this.curtainEl) {
      this.curtainEl.style.pointerEvents = 'none';
    }

    const origin = this._getDotOrigin();
    const canMask = supportsCssMask();
    const canWave = Boolean(this.aura && this.aura.isReady && typeof this.aura.triggerIntroWave === 'function');

    if (canWave && canMask && this.curtainEl) {
      const started = this.aura.triggerIntroWave(origin, {
        durationMs: INTRO_WAVE_DURATION_MS,
        onProgress: ({ prog, easeOut, maxDist, originX, originY }) => {
          if (this._finished || !this.curtainEl) return;
          const waveR = easeOut * maxDist * 1.20;
          const feather = Math.max(56, maxDist * 0.16);
          const clearR = Math.round(Math.max(0, waveR - feather * 0.42));
          const midR = Math.round(clearR + feather * 0.54);
          const solidR = Math.round(clearR + feather);
          const ox = Math.round(originX);
          const oy = Math.round(originY);
          const maskKey = `${ox},${oy},${clearR},${midR},${solidR}`;
          if (maskKey !== this._lastMaskKey) {
            this._lastMaskKey = maskKey;
            const maskValue = `radial-gradient(circle at ${ox}px ${oy}px, transparent ${clearR}px, rgba(0, 0, 0, 0.48) ${midR}px, #000 ${solidR}px)`;
            this.curtainEl.style.webkitMaskImage = maskValue;
            this.curtainEl.style.maskImage = maskValue;
          }

          // Feather out any remaining edge opacity in the last 20% for a seamless DOM removal
          if (prog > 0.80) {
            const tail = Math.max(0, 1 - (prog - 0.80) / 0.20);
            this.curtainEl.style.opacity = tail.toFixed(3);
          }
        },
        onComplete: () => {
          this.forceReveal();
        },
      });

      if (started) {
        // Backup timer in case the browser tab is backgrounded and throttles rAF
        this._clearSafetyTimer();
        this._safetyTimer = setTimeout(() => {
          this.forceReveal();
        }, INTRO_WAVE_DURATION_MS + 350);
        return;
      }
    }

    // Fallback: if WebGL or CSS mask is unavailable, still trigger wave if possible + crisp opacity fade
    if (canWave) {
      this.aura.triggerIntroWave(origin, { durationMs: INTRO_WAVE_DURATION_MS });
    }
    this._fadeOutCurtain(FALLBACK_FADE_MS);
  }

  _fadeOutCurtain(durationMs) {
    if (this._finished) return;
    this._clearInlineWatchdog();
    this.root.dataset.entry = 'expanding';
    if (this.mainEl) this.mainEl.inert = false;

    if (!this.curtainEl) {
      this.forceReveal();
      return;
    }

    this.curtainEl.style.pointerEvents = 'none';
    this.curtainEl.style.transition = `opacity ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    // Force layout flush so the transition triggers cleanly
    void this.curtainEl.offsetWidth;
    this.curtainEl.style.opacity = '0';

    this._clearSafetyTimer();
    this._safetyTimer = setTimeout(() => {
      this.forceReveal();
    }, durationMs + 60);
  }

  forceReveal() {
    if (this._finished) return;
    this._finished = true;
    this._clearInlineWatchdog();
    this._clearSafetyTimer();
    this._detachEarlyHooks();

    if (this.aura && typeof this.aura.cancelIntroWave === 'function') {
      this.aura.cancelIntroWave({ silent: true });
    }

    if (this.mainEl) this.mainEl.inert = false;
    if (this.curtainEl && this.curtainEl.parentNode) {
      this.curtainEl.parentNode.removeChild(this.curtainEl);
    }
    this.curtainEl = null;

    this.root.dataset.entry = 'revealed';
    this._markSessionEntered();
  }
}

export default EntryReveal;
