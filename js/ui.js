/**
 * ui.js — shared UI utilities
 * toast, screen management, date formatting, file readers, card builder
 */

'use strict';

import { escHTML } from './storage.js';
export { escHTML };

// ── TOAST ─────────────────────────────────────────────────────
let _toastTimer = null;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// ── SCREENS ───────────────────────────────────────────────────
const SCREENS = ['landing', 'auth', 'dashboard', 'viewer'];

export function showScreen(id) {
  SCREENS.forEach(s => {
    const el = document.getElementById(`screen-${s}`);
    if (!el) return;
    const isTarget = s === id;
    el.style.display = isTarget ? 'flex' : 'none';
    el.classList.toggle('active', isTarget);
  });
}

// ── DATE ──────────────────────────────────────────────────────
export function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      day: 'numeric', month: 'long', year: 'numeric',
    });
  } catch { return ''; }
}

export function todayLong() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

// ── FILE READERS ──────────────────────────────────────────────
export function readAsBase64(file, type) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith(type + '/')) {
      return reject(new Error(`Expected ${type} file.`));
    }
    const MAX_MB = type === 'audio' ? 25 : 8;
    if (file.size > MAX_MB * 1024 * 1024) {
      return reject(new Error(`File too large. Max ${MAX_MB}MB.`));
    }
    const reader = new FileReader();
    reader.onload  = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

// ── LETTER CARD ───────────────────────────────────────────────
export function buildLetterCard(letter, mode, onClick) {
  const el = document.createElement('div');
  el.className = `letter-card${!letter.read && mode === 'inbox' ? ' unread' : ''}`;
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');

  const label = mode === 'inbox'
    ? escHTML(letter.from)
    : `to: ${escHTML(letter.to)}`;

  const preview = letter.note
    ? escHTML(letter.note.slice(0, 80))
    : letter.photos?.length
      ? `[ ${letter.photos.length} photo${letter.photos.length > 1 ? 's' : ''} ]`
      : '[ no content ]';

  el.innerHTML = `
    <div class="card-mini-vinyl" aria-hidden="true"></div>
    <div class="card-meta">
      <div class="card-from">${label}</div>
      <div class="card-preview">${preview}</div>
      <div class="card-date">${formatDate(letter.date)}</div>
    </div>
    <div class="card-arrow" aria-hidden="true">›</div>
  `;

  const activate = () => onClick(letter);
  el.addEventListener('click', activate);
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') activate();
  });

  return el;
}
