/**
 * FrontierCommand — Zero-Card Atmospheric Streaming Command Line for FRONTIER
 *
 * Opens via the top-right FRONTIER AI trigger or '/' shortcut.
 * Streams real-time SSE tokens from /api/ask
 * with live thinking telemetry (THINKING 0.0s), quantum particle-to-glyph streaming
 * condensation (ParticleTextStream), clickable vector-match signals, and cross-page
 * spotlight linkage to MagneticScrollController + SwarmTextMorph.
 */

import { ParticleTextStream } from './ParticleTextStream.js';
import { FrontierAura } from './FrontierAura.js';

const REQUEST_TIMEOUT_MS = 28000;
const MAX_QUERY_CHARS = 400;
const MAX_HISTORY_TURNS = 3;

const PRESET_PROMPTS = [
  { label: 'Coding & Agents', query: 'Which flagship model leads in coding and long-horizon agents?' },
  { label: '3D / WebGL', query: 'Which flagship model is strongest for 3D WebGL and game development?' },
  { label: 'Open-Weight', query: 'What are the strongest open-weight flagship models for self-hosting?' },
  { label: '1M Context', query: 'Which flagship models combine a 1M context window with native vision?' },
];

const MIRROR_TYPOGRAPHY_PROPS = [
  'direction',
  'unicodeBidi',
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontKerning',
  'fontFeatureSettings',
  'fontVariationSettings',
  'fontSizeAdjust',
  'letterSpacing',
  'wordSpacing',
  'textTransform',
  'textIndent',
  'textRendering',
  'lineHeight',
  'tabSize',
];

let _caretMirror = null;

function ensureCaretMirror() {
  if (_caretMirror && _caretMirror.el.isConnected) return _caretMirror;

  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = [
    'position:fixed',
    'top:-9999px',
    'left:-9999px',
    'visibility:hidden',
    'pointer-events:none',
    'white-space:pre',
    'margin:0',
    'padding:0',
    'border:0',
    'box-sizing:content-box',
    'overflow:visible',
    'width:auto',
    'height:auto',
    'contain:layout style',
  ].join(';');

  const beforeNode = document.createTextNode('');
  const markerEl = document.createElement('span');
  markerEl.textContent = '\u200b';
  markerEl.style.cssText = 'display:inline;padding:0;margin:0;border:0;';
  const afterNode = document.createTextNode('');

  el.appendChild(beforeNode);
  el.appendChild(markerEl);
  el.appendChild(afterNode);
  document.body.appendChild(el);

  _caretMirror = { el, beforeNode, markerEl, afterNode, styleSig: '' };
  return _caretMirror;
}

function getInputCaretViewportPoint(inputEl, { preferEnd = false } = {}) {
  const rect = inputEl.getBoundingClientRect();
  const cs = window.getComputedStyle(inputEl);

  const borderL = parseFloat(cs.borderLeftWidth) || 0;
  const borderR = parseFloat(cs.borderRightWidth) || 0;
  const borderT = parseFloat(cs.borderTopWidth) || 0;
  const borderB = parseFloat(cs.borderBottomWidth) || 0;

  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const padT = parseFloat(cs.paddingTop) || 0;
  const padB = parseFloat(cs.paddingBottom) || 0;

  const contentLeft = rect.left + borderL + padL;
  const contentRight = Math.max(contentLeft, rect.right - borderR - padR);
  const contentTop = rect.top + borderT + padT;
  const contentHeight = Math.max(0, rect.height - borderT - borderB - padT - padB);
  const y = contentTop + contentHeight * 0.5;

  const value = inputEl.value ?? '';
  let caretIndex = value.length;
  if (!preferEnd) {
    const start = inputEl.selectionStart;
    const end = inputEl.selectionEnd;
    const isFocused = document.activeElement === inputEl;
    if (typeof start === 'number' && typeof end === 'number') {
      caretIndex = isFocused && inputEl.selectionDirection === 'backward' ? start : end;
    } else if (typeof end === 'number') {
      caretIndex = end;
    } else if (typeof start === 'number') {
      caretIndex = start;
    }
    caretIndex = Math.max(0, Math.min(value.length, caretIndex));
  }

  let rawX;
  if (value.length === 0) {
    rawX = cs.direction === 'rtl' ? contentRight : contentLeft;
  } else {
    const mirror = ensureCaretMirror();
    let sig = '';
    for (let i = 0; i < MIRROR_TYPOGRAPHY_PROPS.length; i += 1) {
      sig += `${cs[MIRROR_TYPOGRAPHY_PROPS[i]]}|`;
    }
    if (mirror.styleSig !== sig) {
      const targetStyle = mirror.el.style;
      for (let i = 0; i < MIRROR_TYPOGRAPHY_PROPS.length; i += 1) {
        const prop = MIRROR_TYPOGRAPHY_PROPS[i];
        targetStyle[prop] = cs[prop];
      }
      mirror.styleSig = sig;
    }

    mirror.beforeNode.nodeValue = value.slice(0, caretIndex);
    mirror.afterNode.nodeValue = value.slice(caretIndex);

    const mirrorRect = mirror.el.getBoundingClientRect();
    const markerRect = mirror.markerEl.getBoundingClientRect();
    const markerX = markerRect.left - mirrorRect.left;
    rawX = contentLeft + markerX - (inputEl.scrollLeft || 0);
  }

  const x = Math.min(Math.max(rawX, contentLeft), contentRight);
  return { x, y };
}

export class FrontierCommand {
  constructor({ onLocate } = {}) {
    this.onLocate = onLocate;
    this.isOpen = false;
    this.isStreaming = false;
    this.abortController = null;

    this._thinkStartMs = 0;
    this._thinkElapsedSec = 0;
    this._thinkRaf = null;
    this._openRaf = null;
    this._hasFirstToken = false;
    this._absorbTimer = null;
    this._submitFlashTimer = null;
    this._timeoutTimer = null;
    this._timedOut = false;
    this._thinkTick = null;
    this._lastQuery = '';
    this._lastAnswerText = '';
    this._streamedText = '';
    this._copyResetTimer = null;
    this._onVisibilityChange = null;
    this._onKeydown = null;
    this._onCompositionEnd = null;
    this._lastCompositionEndMs = -Infinity;
    this.history = [];

    this.triggerEl = document.getElementById('frontier-trigger');
    this.veilEl = document.getElementById('frontier-veil');
    this.auraEl = document.getElementById('frontier-aura');
    this.formEl = document.getElementById('frontier-form');
    this.inputEl = document.getElementById('frontier-input');
    this.closeEl = document.getElementById('frontier-close');
    this.presetsEl = document.getElementById('frontier-presets');
    this.resultEl = document.getElementById('frontier-result');
    this.thinkingEl = document.getElementById('frontier-thinking');
    this.thinkLabelEl = document.getElementById('frontier-think-label');
    this.thinkTimeEl = document.getElementById('frontier-think-time');
    this.signalsEl = document.getElementById('frontier-signals');
    this.answerStageEl = document.getElementById('frontier-answer-stage');
    this.particleCanvasEl = document.getElementById('frontier-particle-canvas');
    this.answerEl = document.getElementById('frontier-answer');
    this.metaEl = document.getElementById('frontier-meta');
    this.actionsEl = document.getElementById('frontier-actions');

    if (!this.veilEl || !this.formEl || !this.inputEl) return;

    this.particleStream = new ParticleTextStream(
      this.answerStageEl,
      this.answerEl,
      this.particleCanvasEl
    );
    this.aura = this.auraEl ? new FrontierAura(this.auraEl) : null;

    this.liveEl = document.createElement('div');
    this.liveEl.className = 'sr-only';
    this.liveEl.setAttribute('aria-live', 'polite');
    this.liveEl.setAttribute('aria-atomic', 'true');
    this.veilEl.appendChild(this.liveEl);

    this._renderPresets();
    this._bindEvents();
  }

  _renderPresets() {
    if (!this.presetsEl) return;
    this.presetsEl.innerHTML = '';
    for (const preset of PRESET_PROMPTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'frontier-chip';
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        this.inputEl.value = preset.query;
        this.submit(preset.query, { fromPreset: true });
      });
      this.presetsEl.appendChild(btn);
    }
  }

  _bindEvents() {
    if (this.triggerEl) {
      this.triggerEl.addEventListener('click', (e) => {
        e.preventDefault();
        this.toggle();
      });
    }

    if (this.closeEl) {
      this.closeEl.addEventListener('click', () => this.close());
    }

    this.veilEl.addEventListener('click', (e) => {
      if (e.target === this.veilEl) this.close();
    });

    this._onCompositionEnd = () => {
      this._lastCompositionEndMs = performance.now();
    };
    this.inputEl.addEventListener('compositionend', this._onCompositionEnd);

    this.inputEl.addEventListener('keydown', (e) => {
      const recentlyComposed = performance.now() - this._lastCompositionEndMs < 80;
      if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229 || recentlyComposed)) {
        e.preventDefault();
      }
    });

    this.formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit(this.inputEl.value);
    });

    this._onVisibilityChange = () => {
      if (document.hidden) {
        this._stopThinkingTimer();
      } else if (this.isOpen && this.isStreaming && !this._hasFirstToken && this._thinkTick) {
        this._resumeThinkingInterval();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    this._onKeydown = (e) => {
      const tag = document.activeElement?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;
      const recentlyComposed = performance.now() - this._lastCompositionEndMs < 80;

      const isCmdK = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k';
      if ((e.key === '/' && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) || isCmdK) {
        if (!this.isOpen) {
          e.preventDefault();
          this.open();
        }
      } else if (e.key === 'Escape' && this.isOpen && !e.isComposing && e.keyCode !== 229 && !recentlyComposed) {
        e.preventDefault();
        this.close();
      } else if (e.key === 'Tab' && this.isOpen && !e.isComposing && e.keyCode !== 229) {
        this._trapFocus(e);
      }
    };
    window.addEventListener('keydown', this._onKeydown);
  }

  _announce(message) {
    if (!this.liveEl || !message) return;
    this.liveEl.textContent = '';
    this.liveEl.textContent = String(message);
  }

  _setBackgroundInert(inert) {
    const targets = [document.querySelector('main'), document.querySelector('.hud-top')];
    for (const el of targets) {
      if (!el) continue;
      if (inert) {
        el.setAttribute('inert', '');
      } else {
        el.removeAttribute('inert');
      }
    }
  }

  _trapFocus(e) {
    const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = Array.from(this.veilEl.querySelectorAll(selector)).filter(
      (el) => (el.getClientRects().length > 0 && window.getComputedStyle(el).visibility !== 'hidden') || el === document.activeElement
    );
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !this.veilEl.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !this.veilEl.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }

  _clearRequestTimeout() {
    if (this._timeoutTimer !== null) {
      clearTimeout(this._timeoutTimer);
      this._timeoutTimer = null;
    }
  }

  _armRequestTimeout(controller) {
    this._clearRequestTimeout();
    this._timeoutTimer = setTimeout(() => {
      if (this.abortController === controller) {
        this._timedOut = true;
        controller.abort();
      }
    }, REQUEST_TIMEOUT_MS);
  }

  _setAuraState(state) {
    if (this.auraEl) this.auraEl.dataset.state = state;
    if (this.aura) this.aura.setState(state);
  }

  _settleAura() {
    this._setAuraState(this.isOpen ? 'ambient' : 'idle');
  }

  _getTriggerOrigin() {
    const trigger = this.triggerEl || document.getElementById('frontier-trigger');
    const el = (trigger && trigger.querySelector('.frontier-dot')) || trigger;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.5,
        };
      }
    }
    return {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.5,
    };
  }

  _clearOrbAbsorb() {
    if (this._absorbTimer) {
      clearTimeout(this._absorbTimer);
      this._absorbTimer = null;
    }
    if (this.triggerEl) {
      this.triggerEl.classList.remove('is-absorbing');
    }
  }

  _triggerOrbAbsorb() {
    if (!this.triggerEl) return;
    this._clearOrbAbsorb();
    // Restart keyframe cleanly on rapid re-close
    void this.triggerEl.offsetWidth;
    this.triggerEl.classList.add('is-absorbing');
    this._absorbTimer = setTimeout(() => {
      this._absorbTimer = null;
      if (this.triggerEl) this.triggerEl.classList.remove('is-absorbing');
    }, 960);
  }

  _getSubmitOrigin({ fromPreset = false } = {}) {
    if (this.inputEl) {
      const rect = this.inputEl.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return getInputCaretViewportPoint(this.inputEl, { preferEnd: fromPreset });
      }
    }
    if (this.formEl) {
      const rect = this.formEl.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.5,
        };
      }
    }
    return {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.45,
    };
  }

  _clearSubmitFlash() {
    if (this._submitFlashTimer) {
      clearTimeout(this._submitFlashTimer);
      this._submitFlashTimer = null;
    }
    if (this.formEl) {
      this.formEl.classList.remove('is-submitting');
    }
  }

  _triggerSubmitFlash(origin) {
    if (!this.formEl) return;
    this._clearSubmitFlash();
    if (origin && Number.isFinite(origin.x)) {
      const formRect = this.formEl.getBoundingClientRect();
      if (formRect.width > 0) {
        const relX = Math.min(Math.max(origin.x - formRect.left, 0), formRect.width);
        this.formEl.style.setProperty('--submit-caret-x', `${relX.toFixed(1)}px`);
      }
    }
    // Restart baseline ignition keyframe cleanly on rapid consecutive submits
    void this.formEl.offsetWidth;
    this.formEl.classList.add('is-submitting');
    this._submitFlashTimer = setTimeout(() => {
      this._submitFlashTimer = null;
      if (this.formEl) this.formEl.classList.remove('is-submitting');
    }, 680);
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    try {
      this._clearOrbAbsorb();
      this.veilEl.classList.add('is-open');
      this.veilEl.setAttribute('aria-hidden', 'false');
      if (this.triggerEl) this.triggerEl.setAttribute('aria-expanded', 'true');
      this._setAuraState('ambient');
      if (this.aura) this.aura.triggerActivationWave(this._getTriggerOrigin());
      this._setBackgroundInert(true);
    } catch (err) {
      this.isOpen = false;
      this.veilEl.classList.remove('is-open');
      this.veilEl.setAttribute('aria-hidden', 'true');
      if (this.triggerEl) this.triggerEl.setAttribute('aria-expanded', 'false');
      this._setBackgroundInert(false);
      throw err;
    }
    if (this._openRaf !== null) {
      cancelAnimationFrame(this._openRaf);
      this._openRaf = null;
    }
    this._openRaf = requestAnimationFrame(() => {
      this._openRaf = null;
      if (!this.isOpen) return;
      this.inputEl.focus();
      this.inputEl.select();
    });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this._openRaf !== null) {
      cancelAnimationFrame(this._openRaf);
      this._openRaf = null;
    }
    const wasStreaming = this.isStreaming;
    const origin = this._getTriggerOrigin();
    this.veilEl.classList.remove('is-open');
    this.veilEl.setAttribute('aria-hidden', 'true');
    this._setBackgroundInert(false);
    if (this.triggerEl) this.triggerEl.setAttribute('aria-expanded', 'false');
    this._clearRequestTimeout();
    if (this._copyResetTimer) {
      clearTimeout(this._copyResetTimer);
      this._copyResetTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this._hideThinkingBar();
    this._clearSubmitFlash();
    this._setStreamingState(false);
    if (wasStreaming) {
      this.resultEl.classList.remove('is-visible');
      if (this.signalsEl) this.signalsEl.innerHTML = '';
      if (this.actionsEl) this.actionsEl.innerHTML = '';
      if (this.metaEl) this.metaEl.textContent = '';
      this.particleStream.reset();
    } else {
      this.particleStream.finish();
    }
    this.history = [];
    this._lastAnswerText = '';
    if (this.aura) this.aura.triggerDeactivationWave(origin);
    this._setAuraState('idle');
    this._triggerOrbAbsorb();
    if (this.triggerEl && typeof this.triggerEl.focus === 'function') {
      this.triggerEl.focus({ preventScroll: true });
    }
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  _setStreamingState(active) {
    this.isStreaming = active;
    this.formEl.classList.toggle('is-streaming', active);
    this.resultEl.classList.toggle('is-streaming', active);
  }

  _startThinkingTimer(label = 'THINKING') {
    this._stopThinkingTimer();
    this._thinkStartMs = performance.now();
    this._thinkElapsedSec = 0;
    this._hasFirstToken = false;

    if (!this.thinkingEl) return;
    this.thinkingEl.setAttribute('aria-hidden', 'false');
    this.thinkingEl.classList.remove('is-settled');
    this.thinkingEl.classList.add('is-active');
    if (this.thinkLabelEl) this.thinkLabelEl.textContent = label;
    if (this.thinkTimeEl) this.thinkTimeEl.textContent = '0.0s';

    let lastTenths = 0;
    this._thinkTick = () => {
      if (this._hasFirstToken || !this.isStreaming) {
        this._thinkTick = null;
        this._stopThinkingTimer();
        return;
      }
      this._thinkElapsedSec = Math.max(0, (performance.now() - this._thinkStartMs) / 1000);
      const tenths = Math.floor(this._thinkElapsedSec * 10);
      if (tenths !== lastTenths && this.thinkTimeEl) {
        lastTenths = tenths;
        this.thinkTimeEl.textContent = `${(tenths / 10).toFixed(1)}s`;
      }
    };
    if (!document.hidden) {
      this._resumeThinkingInterval();
    }
  }

  _resumeThinkingInterval() {
    this._stopThinkingTimer();
    if (this._thinkTick && !document.hidden) {
      this._thinkTick();
      this._thinkRaf = setInterval(this._thinkTick, 100);
    }
  }

  _setThinkingPhase(label) {
    if (!this._hasFirstToken && this.thinkLabelEl) {
      this.thinkLabelEl.textContent = label;
    }
  }

  _finishThinkingPhase() {
    if (this._hasFirstToken) return;
    this._hasFirstToken = true;
    this._thinkTick = null;
    this._thinkElapsedSec = Math.max(0.1, (performance.now() - this._thinkStartMs) / 1000);
    this._stopThinkingTimer();

    if (!this.thinkingEl) return;
    this.thinkingEl.classList.remove('is-active');
    this.thinkingEl.classList.add('is-settled');
    if (this.thinkLabelEl) this.thinkLabelEl.textContent = 'THOUGHT FOR';
    if (this.thinkTimeEl) this.thinkTimeEl.textContent = `${this._thinkElapsedSec.toFixed(1)}s`;
  }

  _hideThinkingBar() {
    this._thinkTick = null;
    this._stopThinkingTimer();
    if (!this.thinkingEl) return;
    this.thinkingEl.classList.remove('is-active', 'is-settled');
    this.thinkingEl.setAttribute('aria-hidden', 'true');
  }

  _stopThinkingTimer() {
    if (this._thinkRaf !== null) {
      clearInterval(this._thinkRaf);
      this._thinkRaf = null;
    }
  }

  _appendStreamDelta(chunk) {
    if (!chunk) return;
    if (!this._hasFirstToken) {
      this._finishThinkingPhase();
    }
    this.particleStream.append(chunk);
  }

  _finalizeAnswer(finalText, streamedText) {
    this._finishThinkingPhase();
    const cleanFinal = String(finalText || '').trim();
    const cleanStreamed = String(streamedText || '').trim();

    if (cleanStreamed && cleanFinal === cleanStreamed) {
      this.particleStream.finish();
      return;
    }

    if (!cleanStreamed && cleanFinal) {
      this.particleStream.startStreaming();
      this.particleStream.append(cleanFinal);
      this.particleStream.finish();
      return;
    }

    this.particleStream.setStatic(cleanFinal);
  }

  _renderSignals(matches = [], activeLab = null, activeModel = null) {
    if (!this.signalsEl) return;
    this.signalsEl.innerHTML = '';
    if (!matches || !matches.length) return;

    const normActiveModel = activeModel ? String(activeModel).trim().toLowerCase() : null;
    const normActiveLab = activeLab ? String(activeLab).trim().toLowerCase() : null;

    matches.forEach((m, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'frontier-signal';
      btn.style.setProperty('--sig-i', String(index));
      const isPrimary = normActiveModel
        ? String(m.model || '').trim().toLowerCase() === normActiveModel
        : Boolean(normActiveLab && String(m.lab || '').trim().toLowerCase() === normActiveLab && index === 0);
      if (isPrimary) {
        btn.classList.add('is-primary');
      }

      const nameSpan = document.createElement('span');
      nameSpan.className = 'frontier-signal-lab';
      nameSpan.textContent = m.lab;
      btn.appendChild(nameSpan);

      const modelSpan = document.createElement('span');
      modelSpan.className = 'frontier-signal-model';
      modelSpan.textContent = m.model;
      btn.appendChild(modelSpan);

      const tagText = m.isFlagship
        ? 'FLAGSHIP'
        : m.releaseDate && m.metricLabel !== 'RELEASED'
          ? String(m.releaseDate).slice(0, 7)
          : '';
      if (tagText) {
        const tagSpan = document.createElement('span');
        tagSpan.className = 'frontier-signal-tag';
        tagSpan.textContent = tagText;
        btn.appendChild(tagSpan);
      }

      if (m.metricLabel && m.metricValue) {
        const scoreSpan = document.createElement('span');
        scoreSpan.className = 'frontier-signal-score';
        scoreSpan.textContent = `${m.metricLabel} ${m.metricValue}`;
        btn.appendChild(scoreSpan);
      } else if (typeof m.score === 'number' && m.score > 0 && m.score <= 1) {
        const scoreSpan = document.createElement('span');
        scoreSpan.className = 'frontier-signal-score';
        scoreSpan.textContent = `${Math.round(m.score * 100)}%`;
        btn.appendChild(scoreSpan);
      }

      btn.addEventListener('click', () => {
        this.close();
        if (typeof this.onLocate === 'function') {
          this.onLocate({ lab: m.lab, model: m.model, stage: m.stage });
        }
      });

      this.signalsEl.appendChild(btn);
    });
  }

  _stopStream() {
    if (!this.isStreaming && !this.abortController) return;
    this._clearRequestTimeout();
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this._hideThinkingBar();
    this._setStreamingState(false);
    this._settleAura();
    this.particleStream.finish();
    const partial = String(this._streamedText || this.answerEl?.textContent || '').trim();
    if (partial) {
      this._lastAnswerText = partial;
    }
    this.metaEl.textContent = 'RESPONSE STOPPED';
    this._announce('Response stopped.');
    this._renderActions({ isError: true });
  }

  _recordHistory(query, answer) {
    const cleanA = String(answer || '').trim();
    if (!query || !cleanA) return;
    this.history.push({ query, answer: cleanA });
    if (this.history.length > MAX_HISTORY_TURNS) {
      this.history = this.history.slice(-MAX_HISTORY_TURNS);
    }
  }

  async _safeParseJson(res) {
    const raw = await res.text();
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch {
      return { raw };
    }
  }

  async submit(query, { fromPreset = false } = {}) {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) {
      this.resultEl.classList.add('is-visible');
      this.metaEl.textContent = 'ENTER A QUESTION TO ASK FRONTIER AI';
      this._announce('Please enter a question.');
      return;
    }
    if (cleanQuery.length > MAX_QUERY_CHARS) {
      this.resultEl.classList.add('is-visible');
      this.metaEl.textContent = `QUERY TOO LONG (${cleanQuery.length}/${MAX_QUERY_CHARS} CHARS)`;
      this._announce(`Query exceeds ${MAX_QUERY_CHARS} characters. Please shorten it.`);
      return;
    }
    query = cleanQuery;
    this._lastQuery = query;
    this._lastAnswerText = '';
    this._streamedText = '';

    this._clearRequestTimeout();
    if (this._copyResetTimer) {
      clearTimeout(this._copyResetTimer);
      this._copyResetTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
    }
    const controller = new AbortController();
    this.abortController = controller;
    this._timedOut = false;
    this._armRequestTimeout(controller);

    const caretOrigin = this._getSubmitOrigin({ fromPreset });
    this.resultEl.classList.add('is-visible');
    this._triggerSubmitFlash(caretOrigin);
    this._setStreamingState(true);
    // Launch single-point radial shockwave from exact live caret before switching aura
    // target to 'active' so the shader snapshots pre-submit intensity and ignites edges on arrival
    if (this.aura) this.aura.triggerSubmitWave(caretOrigin);
    this._setAuraState('active');
    this.particleStream.startStreaming();
    if (this.signalsEl) this.signalsEl.innerHTML = '';
    this._renderStopAction();
    this.metaEl.textContent = 'ANALYZING QUERY · FRONTIER AI';
    this._announce('Analyzing query.');
    this._startThinkingTimer('THINKING');

    const payloadBody = { query, stream: true };
    if (this.history.length > 0) {
      payloadBody.history = this.history.slice(-MAX_HISTORY_TURNS).flatMap((turn) => [
        { role: 'user', content: String(turn.query || '').slice(0, 300) },
        { role: 'assistant', content: String(turn.answer || '').slice(0, 500) },
      ]);
    }

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
        },
        body: JSON.stringify(payloadBody),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await this._safeParseJson(res);
        if (res.status === 429) {
          const retryAfter = res.headers.get('Retry-After');
          const waitSec = retryAfter && Number.isFinite(Number(retryAfter)) ? Math.max(1, Math.ceil(Number(retryAfter))) : null;
          throw new Error(waitSec ? `Rate limited — try again in ${waitSec}s` : 'Rate limited — please wait a moment and retry');
        }
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('text/event-stream') || !res.body) {
        const data = await this._safeParseJson(res);
        if (this.abortController !== controller) return;
        this._clearRequestTimeout();
        this._setStreamingState(false);
        const finalText = data.answer || 'No recommendation returned.';
        this._lastAnswerText = finalText;
        this._recordHistory(query, finalText);
        this._renderSignals(data.matches || [], data.recommendedLab, data.recommendedModel);
        this._finalizeAnswer(finalText, '');
        this._updateMeta(data);
        this._renderActions(data);
        this._settleAura();
        this._announce('Answer ready.');
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedText = '';

      const processFrame = (frame) => {
        if (!frame.trim()) return;
        let eventName = 'message';
        let dataStr = '';

        for (const line of frame.split(/\r?\n/)) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataStr += line.slice(5).trim();
          }
        }

        if (!dataStr) return;
        let payload;
        try {
          payload = JSON.parse(dataStr);
        } catch {
          return;
        }

        if (eventName === 'meta') {
          this._renderSignals(payload.matches || [], null);
          this._setThinkingPhase('SYNTHESIZING');
          this._announce('Synthesizing answer.');
          if (payload.mode === 'site_info') {
            this.metaEl.textContent = 'FRONTIER · SYNTHESIZING';
          } else if (payload.mode === 'off_topic') {
            this.metaEl.textContent = 'FRONTIER AI · SYNTHESIZING';
          } else {
            this.metaEl.textContent = 'FRONTIER AI · SYNTHESIZING';
          }
        } else if (eventName === 'delta') {
          const delta = payload.text || '';
          if (delta) {
            streamedText += delta;
            this._streamedText = streamedText;
            this._appendStreamDelta(delta);
          }
        } else if (eventName === 'error') {
          throw new Error(payload.error || payload.message || 'Stream interrupted');
        } else if (eventName === 'done') {
          this._clearRequestTimeout();
          this._setStreamingState(false);
          const finalText = payload.answer || streamedText || 'No recommendation returned.';
          this._lastAnswerText = finalText;
          this._streamedText = finalText;
          this._recordHistory(query, finalText);
          this._finalizeAnswer(finalText, streamedText);
          this._renderSignals(payload.matches || [], payload.recommendedLab, payload.recommendedModel);
          this._updateMeta(payload);
          this._renderActions(payload);
          this._settleAura();
          this._announce('Answer ready.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        if (this.abortController !== controller) return;
        this._armRequestTimeout(controller);
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, '\n');

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          processFrame(frame);
        }
      }

      if (this.abortController === controller && buffer.trim()) {
        buffer = buffer.replace(/\r\n/g, '\n');
        for (const frame of buffer.split('\n\n')) {
          processFrame(frame);
        }
        buffer = '';
      }

      if (this.abortController === controller && this.isStreaming) {
        this._clearRequestTimeout();
        this._setStreamingState(false);
        const cleanStreamed = streamedText.trim();
        if (cleanStreamed) {
          this._lastAnswerText = cleanStreamed;
          this._streamedText = cleanStreamed;
          this._finalizeAnswer(streamedText, streamedText);
          this.metaEl.textContent = 'STREAM INTERRUPTED';
          this._renderActions({ isError: true });
          this._announce('Response ended before completion.');
        } else {
          this._hideThinkingBar();
          this.particleStream.setStatic('Connection ended before an answer arrived.');
          this.metaEl.textContent = 'STREAM INTERRUPTED';
          this._renderActions({ isError: true });
          this._announce('Stream interrupted.');
        }
        this._settleAura();
      }
    } catch (err) {
      if (this.abortController !== controller) return;
      this._clearRequestTimeout();
      if (err.name === 'AbortError' && !this._timedOut) return;
      const msg = this._timedOut ? `Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s` : err.message;
      this._hideThinkingBar();
      this._setStreamingState(false);
      this._settleAura();
      this.particleStream.setStatic(`FRONTIER AI offline: ${msg}`);
      this.metaEl.textContent = this._timedOut ? 'FRONTIER AI TIMED OUT' : 'FRONTIER AI TEMPORARILY UNAVAILABLE';
      this._renderActions({ isError: true });
      this._announce(`Error: ${msg}`);
    } finally {
      this._clearRequestTimeout();
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  _updateMeta(data) {
    let sourceLabel = 'FRONTIER AI';
    if (data.mode === 'site_info') {
      sourceLabel = 'FRONTIER PORTAL';
    } else if (data.mode === 'model_advisor') {
      sourceLabel = 'FRONTIER AI · VERIFIED';
    }
    const dateLabel = String(data.lastChecked || '').replace(/-/g, '.');
    this.metaEl.textContent = dateLabel ? `${sourceLabel} · ${dateLabel}` : sourceLabel;
  }

  _renderStopAction() {
    if (!this.actionsEl) return;
    this.actionsEl.innerHTML = '';
    const stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.className = 'frontier-action';
    stopBtn.textContent = 'STOP ■';
    stopBtn.addEventListener('click', () => this._stopStream());
    this.actionsEl.appendChild(stopBtn);
  }

  _renderActions(data = {}) {
    if (!this.actionsEl) return;
    this.actionsEl.innerHTML = '';

    if (data.recommendedLab) {
      const locateBtn = document.createElement('button');
      locateBtn.type = 'button';
      locateBtn.className = 'frontier-action frontier-action-primary';
      locateBtn.textContent = `MORPH ${data.recommendedLab} → ${data.recommendedModel}`;
      locateBtn.addEventListener('click', () => {
        this.close();
        if (typeof this.onLocate === 'function') {
          this.onLocate({
            lab: data.recommendedLab,
            model: data.recommendedModel,
            stage: data.recommendedStage,
          });
        }
      });
      this.actionsEl.appendChild(locateBtn);

      if (data.recommendedUrl) {
        const visitLink = document.createElement('a');
        visitLink.className = 'frontier-action';
        visitLink.href = data.recommendedUrl;
        visitLink.target = '_blank';
        visitLink.rel = 'noopener noreferrer';
        visitLink.textContent = `OPEN ${data.recommendedLab.toUpperCase()} ↗`;
        this.actionsEl.appendChild(visitLink);
      }
    }

    if (data.isError && this._lastQuery) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'frontier-action frontier-action-primary';
      retryBtn.textContent = 'RETRY ↻';
      retryBtn.addEventListener('click', () => this.submit(this._lastQuery));
      this.actionsEl.appendChild(retryBtn);
    }

    if (this._lastAnswerText) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'frontier-action';
      copyBtn.textContent = 'COPY';
      copyBtn.addEventListener('click', async () => {
        const ok = await this._copyText(this._lastAnswerText);
        if (ok) {
          copyBtn.textContent = 'COPIED';
          this._announce('Answer copied to clipboard.');
        } else {
          copyBtn.textContent = 'COPY FAILED';
          this._announce('Failed to copy answer.');
        }
        if (this._copyResetTimer) clearTimeout(this._copyResetTimer);
        this._copyResetTimer = setTimeout(() => {
          this._copyResetTimer = null;
          copyBtn.textContent = 'COPY';
        }, 1800);
      });
      this.actionsEl.appendChild(copyBtn);
    }
  }

  async _copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to execCommand fallback
      }
    }
    const prevFocused = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none;';
    document.body.appendChild(ta);
    try {
      ta.focus({ preventScroll: true });
      ta.select();
      return Boolean(document.execCommand && document.execCommand('copy'));
    } catch {
      return false;
    } finally {
      ta.remove();
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus({ preventScroll: true });
      }
    }
  }

  dispose() {
    if (this._openRaf !== null) {
      cancelAnimationFrame(this._openRaf);
      this._openRaf = null;
    }
    this._clearRequestTimeout();
    this._clearOrbAbsorb();
    this._clearSubmitFlash();
    if (this._copyResetTimer) {
      clearTimeout(this._copyResetTimer);
      this._copyResetTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this._stopThinkingTimer();
    this._thinkTick = null;
    if (this._onVisibilityChange) {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
      this._onVisibilityChange = null;
    }
    if (this._onKeydown) {
      window.removeEventListener('keydown', this._onKeydown);
      this._onKeydown = null;
    }
    if (this.inputEl && this._onCompositionEnd) {
      this.inputEl.removeEventListener('compositionend', this._onCompositionEnd);
      this._onCompositionEnd = null;
    }
    if (this.isOpen) {
      this.isOpen = false;
      this._setBackgroundInert(false);
    }
    if (this.particleStream && typeof this.particleStream.dispose === 'function') {
      this.particleStream.dispose();
    }
    if (this.aura && typeof this.aura.dispose === 'function') {
      this.aura.dispose();
    }
  }
}

export default FrontierCommand;
