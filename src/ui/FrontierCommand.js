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
    this._hasFirstToken = false;
    this._absorbTimer = null;
    this._submitFlashTimer = null;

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

    this.formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = this.inputEl.value.trim();
      if (q) this.submit(q);
    });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;

      const isCmdK = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k';
      if ((e.key === '/' && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) || isCmdK) {
        if (!this.isOpen) {
          e.preventDefault();
          this.open();
        }
      } else if (e.key === 'Escape' && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });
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
    this._clearOrbAbsorb();
    this.veilEl.classList.add('is-open');
    this.veilEl.setAttribute('aria-hidden', 'false');
    if (this.triggerEl) this.triggerEl.setAttribute('aria-expanded', 'true');
    this._setAuraState('ambient');
    if (this.aura) this.aura.triggerActivationWave(this._getTriggerOrigin());
    requestAnimationFrame(() => {
      this.inputEl.focus();
      this.inputEl.select();
    });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const origin = this._getTriggerOrigin();
    this.veilEl.classList.remove('is-open');
    this.veilEl.setAttribute('aria-hidden', 'true');
    if (this.triggerEl) this.triggerEl.setAttribute('aria-expanded', 'false');
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this._hideThinkingBar();
    this._clearSubmitFlash();
    this._setStreamingState(false);
    if (this.aura) this.aura.triggerDeactivationWave(origin);
    this._setAuraState('idle');
    this._triggerOrbAbsorb();
    this.particleStream.finish();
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
    const tick = () => {
      if (this._hasFirstToken || !this.isStreaming) {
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
    this._thinkRaf = setInterval(tick, 100);
  }

  _setThinkingPhase(label) {
    if (!this._hasFirstToken && this.thinkLabelEl) {
      this.thinkLabelEl.textContent = label;
    }
  }

  _finishThinkingPhase() {
    if (this._hasFirstToken) return;
    this._hasFirstToken = true;
    this._thinkElapsedSec = Math.max(0.1, (performance.now() - this._thinkStartMs) / 1000);
    this._stopThinkingTimer();

    if (!this.thinkingEl) return;
    this.thinkingEl.classList.remove('is-active');
    this.thinkingEl.classList.add('is-settled');
    if (this.thinkLabelEl) this.thinkLabelEl.textContent = 'THOUGHT FOR';
    if (this.thinkTimeEl) this.thinkTimeEl.textContent = `${this._thinkElapsedSec.toFixed(1)}s`;
  }

  _hideThinkingBar() {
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

  _renderSignals(matches = [], activeLab = null) {
    if (!this.signalsEl) return;
    this.signalsEl.innerHTML = '';
    if (!matches || !matches.length) return;

    matches.forEach((m, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'frontier-signal';
      btn.style.setProperty('--sig-i', String(index));
      if (activeLab && m.lab.toLowerCase() === activeLab.toLowerCase()) {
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

  async submit(query, { fromPreset = false } = {}) {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) return;
    query = cleanQuery;

    if (this.abortController) {
      this.abortController.abort();
    }
    const controller = new AbortController();
    this.abortController = controller;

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
    this.actionsEl.innerHTML = '';
    this.metaEl.textContent = 'ANALYZING QUERY · FRONTIER AI';
    this._startThinkingTimer('THINKING');

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
        },
        body: JSON.stringify({ query, stream: true }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('text/event-stream') || !res.body) {
        const data = await res.json();
        if (this.abortController !== controller) return;
        this._setStreamingState(false);
        this._renderSignals(data.matches || [], data.recommendedLab);
        this._finalizeAnswer(data.answer || 'No recommendation returned.', '');
        this._updateMeta(data);
        this._renderActions(data);
        this._settleAura();
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';
      let streamedText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (this.abortController !== controller) return;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          if (!frame.trim()) continue;
          let eventName = currentEvent;
          let dataStr = '';

          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataStr += line.slice(5).trim();
            }
          }

          if (!dataStr) continue;
          let payload;
          try {
            payload = JSON.parse(dataStr);
          } catch {
            continue;
          }

          if (eventName === 'meta') {
            this._renderSignals(payload.matches || [], null);
            this._setThinkingPhase('SYNTHESIZING');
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
              this._appendStreamDelta(delta);
            }
          } else if (eventName === 'done') {
            this._setStreamingState(false);
            const finalText = payload.answer || streamedText || 'No recommendation returned.';
            this._finalizeAnswer(finalText, streamedText);
            this._renderSignals(payload.matches || [], payload.recommendedLab);
            this._updateMeta(payload);
            this._renderActions(payload);
            this._settleAura();
          }
        }
      }

      if (this.abortController === controller && this.isStreaming) {
        this._setStreamingState(false);
        this._finalizeAnswer(streamedText, streamedText);
        this._settleAura();
      }
    } catch (err) {
      if (err.name === 'AbortError' || this.abortController !== controller) return;
      this._hideThinkingBar();
      this._setStreamingState(false);
      this._settleAura();
      this.particleStream.setStatic(`FRONTIER AI offline: ${err.message}`);
      this.metaEl.textContent = 'FRONTIER AI TEMPORARILY UNAVAILABLE';
    } finally {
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

  _renderActions(data) {
    this.actionsEl.innerHTML = '';
    if (!data.recommendedLab) return;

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
}

export default FrontierCommand;
