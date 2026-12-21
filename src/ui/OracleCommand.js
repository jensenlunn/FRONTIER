/**
 * OracleCommand — Zero-Card Atmospheric Streaming Command Line for FRONTIER
 *
 * Opens via the top-right ORACLE trigger or '/' shortcut.
 * Streams real-time SSE tokens from /api/ask
 * with live thinking telemetry (THINKING 0.0s), quantum particle-to-glyph streaming
 * condensation (ParticleTextStream), clickable vector-match signals, and cross-page
 * spotlight linkage to MagneticScrollController + SwarmTextMorph.
 */

import { ParticleTextStream } from './ParticleTextStream.js';
import { OracleAura } from './OracleAura.js';

const PRESET_PROMPTS = [
  { label: 'Coding & Agents', query: 'Which flagship model leads in coding and long-horizon agents?' },
  { label: '3D / WebGL', query: 'Which flagship model is strongest for 3D WebGL and game development?' },
  { label: 'Open-Weight', query: 'What are the strongest open-weight flagship models for self-hosting?' },
  { label: '1M Context', query: 'Which flagship models combine a 1M context window with native vision?' },
];

export class OracleCommand {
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

    this.triggerEl = document.getElementById('oracle-trigger');
    this.veilEl = document.getElementById('oracle-veil');
    this.auraEl = document.getElementById('oracle-aura');
    this.formEl = document.getElementById('oracle-form');
    this.inputEl = document.getElementById('oracle-input');
    this.closeEl = document.getElementById('oracle-close');
    this.presetsEl = document.getElementById('oracle-presets');
    this.resultEl = document.getElementById('oracle-result');
    this.thinkingEl = document.getElementById('oracle-thinking');
    this.thinkLabelEl = document.getElementById('oracle-think-label');
    this.thinkTimeEl = document.getElementById('oracle-think-time');
    this.signalsEl = document.getElementById('oracle-signals');
    this.answerStageEl = document.getElementById('oracle-answer-stage');
    this.particleCanvasEl = document.getElementById('oracle-particle-canvas');
    this.answerEl = document.getElementById('oracle-answer');
    this.metaEl = document.getElementById('oracle-meta');
    this.actionsEl = document.getElementById('oracle-actions');

    if (!this.veilEl || !this.formEl || !this.inputEl) return;

    this.particleStream = new ParticleTextStream(
      this.answerStageEl,
      this.answerEl,
      this.particleCanvasEl
    );
    this.aura = this.auraEl ? new OracleAura(this.auraEl) : null;

    this._renderPresets();
    this._bindEvents();
  }

  _renderPresets() {
    if (!this.presetsEl) return;
    this.presetsEl.innerHTML = '';
    for (const preset of PRESET_PROMPTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'oracle-chip';
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        this.inputEl.value = preset.query;
        this.submit(preset.query);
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
    const trigger = this.triggerEl || document.getElementById('oracle-trigger');
    const el = (trigger && trigger.querySelector('.oracle-dot')) || trigger;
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

  _getSubmitOrigin() {
    const el = this.formEl || this.inputEl;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.left + rect.width * 0.5,
          y: rect.bottom,
          halfWidth: rect.width * 0.5,
        };
      }
    }
    return {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.45,
      halfWidth: Math.min(340, window.innerWidth * 0.32),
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

  _triggerSubmitFlash() {
    if (!this.formEl) return;
    this._clearSubmitFlash();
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

    const tick = () => {
      if (this._hasFirstToken || !this.isStreaming) {
        this._thinkRaf = null;
        return;
      }
      this._thinkElapsedSec = Math.max(0, (performance.now() - this._thinkStartMs) / 1000);
      if (this.thinkTimeEl) {
        this.thinkTimeEl.textContent = `${this._thinkElapsedSec.toFixed(1)}s`;
      }
      this._thinkRaf = requestAnimationFrame(tick);
    };
    this._thinkRaf = requestAnimationFrame(tick);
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
      cancelAnimationFrame(this._thinkRaf);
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
      btn.className = 'oracle-signal';
      btn.style.setProperty('--sig-i', String(index));
      if (activeLab && m.lab.toLowerCase() === activeLab.toLowerCase()) {
        btn.classList.add('is-primary');
      }

      const nameSpan = document.createElement('span');
      nameSpan.className = 'oracle-signal-lab';
      nameSpan.textContent = m.lab;
      btn.appendChild(nameSpan);

      const modelSpan = document.createElement('span');
      modelSpan.className = 'oracle-signal-model';
      modelSpan.textContent = m.model;
      btn.appendChild(modelSpan);

      if (m.metricLabel && m.metricValue) {
        const scoreSpan = document.createElement('span');
        scoreSpan.className = 'oracle-signal-score';
        scoreSpan.textContent = `${m.metricLabel} ${m.metricValue}`;
        btn.appendChild(scoreSpan);
      } else if (typeof m.score === 'number' && m.score > 0 && m.score <= 1) {
        const scoreSpan = document.createElement('span');
        scoreSpan.className = 'oracle-signal-score';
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

  async submit(query) {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) return;
    query = cleanQuery;

    if (this.abortController) {
      this.abortController.abort();
    }
    const controller = new AbortController();
    this.abortController = controller;

    this.resultEl.classList.add('is-visible');
    this._triggerSubmitFlash();
    this._setStreamingState(true);
    // Launch input-baseline shockwave before switching aura target to 'active'
    // so the shader snapshots pre-submit intensity and ignites edges on wave arrival
    if (this.aura) this.aura.triggerSubmitWave(this._getSubmitOrigin());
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
    locateBtn.className = 'oracle-action oracle-action-primary';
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
      visitLink.className = 'oracle-action';
      visitLink.href = data.recommendedUrl;
      visitLink.target = '_blank';
      visitLink.rel = 'noopener noreferrer';
      visitLink.textContent = `OPEN ${data.recommendedLab.toUpperCase()} ↗`;
      this.actionsEl.appendChild(visitLink);
    }
  }
}

export default OracleCommand;
