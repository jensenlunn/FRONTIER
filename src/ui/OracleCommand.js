/**
 * OracleCommand — Zero-Card Atmospheric Streaming Command Line for FRONTIER
 *
 * Opens via the top-right ORACLE trigger or '/' shortcut.
 * Streams real-time SSE tokens from /api/ask (Cloudflare Workers AI + Qdrant Cloud),
 * visualizes live vector-match signals, and links recommendations directly to
 * MagneticScrollController + SwarmTextMorph.
 */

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

    this.triggerEl = document.getElementById('oracle-trigger');
    this.veilEl = document.getElementById('oracle-veil');
    this.formEl = document.getElementById('oracle-form');
    this.inputEl = document.getElementById('oracle-input');
    this.closeEl = document.getElementById('oracle-close');
    this.presetsEl = document.getElementById('oracle-presets');
    this.resultEl = document.getElementById('oracle-result');
    this.signalsEl = document.getElementById('oracle-signals');
    this.answerEl = document.getElementById('oracle-answer');
    this.metaEl = document.getElementById('oracle-meta');
    this.actionsEl = document.getElementById('oracle-actions');

    if (!this.veilEl || !this.formEl || !this.inputEl) return;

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

      if (e.key === '/' && !inField && !this.isOpen && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        this.open();
      } else if (e.key === 'Escape' && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.veilEl.classList.add('is-open');
    this.veilEl.setAttribute('aria-hidden', 'false');
    if (this.triggerEl) this.triggerEl.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      this.inputEl.focus();
      this.inputEl.select();
    });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.veilEl.classList.remove('is-open');
    this.veilEl.setAttribute('aria-hidden', 'true');
    if (this.triggerEl) this.triggerEl.setAttribute('aria-expanded', 'false');
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this._setStreamingState(false);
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

  _renderSignals(matches = [], activeLab = null) {
    if (!this.signalsEl) return;
    this.signalsEl.innerHTML = '';
    if (!matches.length) return;

    for (const m of matches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'oracle-signal';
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

      if (typeof m.score === 'number' && m.score > 0 && m.score <= 1) {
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
    }
  }

  _renderAnswerWithCaret(text, showCaret) {
    this.answerEl.textContent = text;
    if (showCaret) {
      const caret = document.createElement('span');
      caret.className = 'oracle-caret';
      caret.setAttribute('aria-hidden', 'true');
      this.answerEl.appendChild(caret);
    }
  }

  async submit(query) {
    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();

    this.resultEl.classList.add('is-visible');
    this._setStreamingState(true);
    if (this.signalsEl) this.signalsEl.innerHTML = '';
    this.actionsEl.innerHTML = '';
    this.metaEl.textContent = 'VECTORIZING · QDRANT SEARCH';
    this._renderAnswerWithCaret('', true);

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
        },
        body: JSON.stringify({ query, stream: true }),
        signal: this.abortController.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('text/event-stream') || !res.body) {
        const data = await res.json();
        this._setStreamingState(false);
        this._renderSignals(data.matches || [], data.recommendedLab);
        this._renderAnswerWithCaret(data.answer || 'No recommendation returned.', false);
        this._updateMeta(data);
        this._renderActions(data);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';
      let streamedText = '';
      let latestMatches = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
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
            latestMatches = payload.matches || [];
            this._renderSignals(latestMatches, null);
            const src = payload.source === 'qdrant' ? 'QDRANT VECTOR' : 'REGISTRY';
            this.metaEl.textContent = `${src} · STREAMING WORKERS AI`;
          } else if (eventName === 'delta') {
            streamedText += payload.text || '';
            this._renderAnswerWithCaret(streamedText, true);
          } else if (eventName === 'done') {
            this._setStreamingState(false);
            const finalText = payload.answer || streamedText || 'No recommendation returned.';
            this._renderAnswerWithCaret(finalText, false);
            this._renderSignals(payload.matches || latestMatches, payload.recommendedLab);
            this._updateMeta(payload);
            this._renderActions(payload);
          }
        }
      }

      if (this.isStreaming) {
        this._setStreamingState(false);
        this._renderAnswerWithCaret(streamedText, false);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      this._setStreamingState(false);
      this._renderAnswerWithCaret(`Oracle offline: ${err.message}`, false);
      this.metaEl.textContent = 'CHECK WORKER AI & QDRANT SECRETS';
    } finally {
      this.abortController = null;
    }
  }

  _updateMeta(data) {
    const sourceLabel = data.source === 'qdrant' ? 'QDRANT VECTOR · WORKERS AI' : 'REGISTRY · WORKERS AI';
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
