/**
 * OracleCommand — Zero-Card Atmospheric Command Line for FRONTIER
 *
 * Opens via the top-right ORACLE trigger or '/' shortcut.
 * Queries /api/ask (Cloudflare Workers AI + Qdrant Cloud) and links
 * recommendations directly to MagneticScrollController + SwarmTextMorph.
 */

const PRESET_PROMPTS = [
  { label: 'Coding & Agents', query: '写代码和长程 Agent 任务目前最强的是哪个模型？' },
  { label: '3D / WebGL', query: '做 3D WebGL 和游戏开发推荐哪家旗舰模型？' },
  { label: 'Open-Weight', query: '可以自托管的开源最强旗舰模型有哪些？' },
  { label: '1M Context', query: '支持百万上下文且中文能力强的旗舰推荐哪个？' },
];

export class OracleCommand {
  constructor({ onLocate } = {}) {
    this.onLocate = onLocate;
    this.isOpen = false;
    this.isLoading = false;
    this.abortController = null;

    this.triggerEl = document.getElementById('oracle-trigger');
    this.veilEl = document.getElementById('oracle-veil');
    this.formEl = document.getElementById('oracle-form');
    this.inputEl = document.getElementById('oracle-input');
    this.closeEl = document.getElementById('oracle-close');
    this.presetsEl = document.getElementById('oracle-presets');
    this.resultEl = document.getElementById('oracle-result');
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
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  async submit(query) {
    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();
    this.isLoading = true;

    this.resultEl.classList.add('is-visible');
    this.resultEl.classList.add('is-loading');
    this.answerEl.textContent = 'Querying vector frontier...';
    this.metaEl.textContent = 'WORKERS AI · QDRANT';
    this.actionsEl.innerHTML = '';

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: this.abortController.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      this.resultEl.classList.remove('is-loading');
      this.answerEl.textContent = data.answer || 'No recommendation returned.';

      const sourceLabel = data.source === 'qdrant' ? 'QDRANT VECTOR + WORKERS AI' : 'REGISTRY + WORKERS AI';
      this.metaEl.textContent = `${sourceLabel} · ${String(data.lastChecked || '').replace(/-/g, '.')}`;

      this._renderActions(data);
    } catch (err) {
      if (err.name === 'AbortError') return;
      this.resultEl.classList.remove('is-loading');
      this.answerEl.textContent = `Oracle offline: ${err.message}`;
      this.metaEl.textContent = 'CHECK WORKER AI & QDRANT SECRETS';
    } finally {
      this.isLoading = false;
      this.abortController = null;
    }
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
