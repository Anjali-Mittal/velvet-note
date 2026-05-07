/**
 * player.js — vinyl audio player controller
 * Manages a single <audio> element + vinyl spin animation.
 */

'use strict';

export class VinylPlayer {
  /**
   * @param {Object} opts
   * @param {HTMLElement} opts.vinylEl   — .vinyl-wrap element
   * @param {HTMLAudioElement} opts.audioEl
   * @param {HTMLElement} opts.progressFill
   * @param {HTMLElement} opts.progressTrack
   * @param {HTMLElement} opts.progressTime
   * @param {HTMLElement} [opts.progressRow]
   * @param {HTMLElement} [opts.songDisplay]
   */
  constructor(opts) {
    this.vinylEl       = opts.vinylEl;
    this.audioEl       = opts.audioEl;
    this.progressFill  = opts.progressFill;
    this.progressTrack = opts.progressTrack;
    this.progressTime  = opts.progressTime;
    this.progressRow   = opts.progressRow  ?? null;
    this.songDisplay   = opts.songDisplay  ?? null;
    this.playing       = false;
    this._srcUrl       = null;
    this._songName     = null;

    this._bindEvents();
  }

  _bindEvents() {
    this.audioEl.addEventListener('timeupdate', () => this._onTimeUpdate());
    this.audioEl.addEventListener('ended',      () => this._onEnded());

    this.progressTrack?.addEventListener('click', e => this._seek(e));
  }

  /** Load a new src (base64 data URI or blob URL). */
  load(src, name) {
    this._srcUrl   = src;
    this._songName = name;
    this.audioEl.src = src;
    this.audioEl.load();
    if (this.songDisplay) this.songDisplay.textContent = name ? `♪ ${name}` : '';
    if (this.progressRow) this.progressRow.style.display = 'flex';
    this.progressFill.style.width = '0%';
    if (this.progressTime) this.progressTime.textContent = '0:00';
  }

  toggle() {
    if (!this._srcUrl) return false; // no src loaded
    if (this.playing) {
      this.pause();
    } else {
      this.play();
    }
    return true;
  }

  play() {
    if (!this._srcUrl) return;
    this.audioEl.play().catch(err => console.warn('Audio play failed:', err));
    this.vinylEl.classList.add('playing');
    this.playing = true;
  }

  pause() {
    this.audioEl.pause();
    this.vinylEl.classList.remove('playing');
    this.playing = false;
  }

  stop() {
    this.pause();
    this.audioEl.currentTime = 0;
    this.progressFill.style.width = '0%';
    if (this.progressTime) this.progressTime.textContent = '0:00';
  }

  destroy() {
    this.stop();
    this.audioEl.src = '';
    this._srcUrl = null;
  }

  _onTimeUpdate() {
    const dur = this.audioEl.duration;
    if (!dur || !isFinite(dur)) return;
    const pct = (this.audioEl.currentTime / dur) * 100;
    this.progressFill.style.width = `${pct}%`;
    if (this.progressTime) {
      this.progressTime.textContent = VinylPlayer.formatTime(this.audioEl.currentTime);
    }
  }

  _onEnded() {
    this.vinylEl.classList.remove('playing');
    this.playing = false;
    this.progressFill.style.width = '0%';
    if (this.progressTime) this.progressTime.textContent = '0:00';
  }

  _seek(e) {
    const dur = this.audioEl.duration;
    if (!dur || !isFinite(dur)) return;
    const rect = this.progressTrack.getBoundingClientRect();
    const pct  = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    this.audioEl.currentTime = pct * dur;
  }

  get songName() { return this._songName; }
  get srcUrl()   { return this._srcUrl; }

  static formatTime(secs) {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}
