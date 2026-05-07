/**
 * storage.js — security helpers + localStorage abstraction
 * All user-supplied strings pass through escHTML before DOM insertion.
 */

'use strict';

// ── SECURITY ──────────────────────────────────────────────────
export function escHTML(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(String(str ?? '')));
  return d.innerHTML;
}

export function sanitizeUsername(raw) {
  return String(raw)
    .replace(/[^a-zA-Z0-9_\-.]/g, '')
    .slice(0, 32)
    .toLowerCase();
}

/**
 * Lightweight password hash for client-side demo.
 * In production this lives server-side with bcrypt/argon2.
 */
export function hashPassword(plain) {
  let h = 5381;
  for (let i = 0; i < plain.length; i++) {
    h = (Math.imul(h, 33) ^ plain.charCodeAt(i)) >>> 0;
  }
  return `vn$${h.toString(36)}$${plain.length}`;
}

// ── STORAGE KEYS ──────────────────────────────────────────────
const KEY_USERS   = 'vn_users_v2';
const KEY_LETTERS = 'vn_letters_v2';
const KEY_SESSION = 'vn_session_v2';

// ── USERS ─────────────────────────────────────────────────────
export function getUsers() {
  try { return JSON.parse(localStorage.getItem(KEY_USERS) || '{}'); }
  catch { return {}; }
}
export function saveUsers(obj) {
  localStorage.setItem(KEY_USERS, JSON.stringify(obj));
}

export function userExists(username) {
  return !!getUsers()[username];
}

export function createUser(username, plainPassword) {
  const users = getUsers();
  if (users[username]) throw new Error('Username already taken.');
  users[username] = { hash: hashPassword(plainPassword), created: Date.now() };
  saveUsers(users);
}

export function verifyUser(username, plainPassword) {
  const users = getUsers();
  if (!users[username]) throw new Error('Username not found.');
  if (users[username].hash !== hashPassword(plainPassword)) throw new Error('Incorrect password.');
  return true;
}

// ── SESSION ───────────────────────────────────────────────────
export function getSession() { return localStorage.getItem(KEY_SESSION); }
export function setSession(u) { localStorage.setItem(KEY_SESSION, u); }
export function clearSession() { localStorage.removeItem(KEY_SESSION); }

// ── LETTERS ───────────────────────────────────────────────────
export function getLetters() {
  try { return JSON.parse(localStorage.getItem(KEY_LETTERS) || '[]'); }
  catch { return []; }
}
export function saveLetters(arr) {
  localStorage.setItem(KEY_LETTERS, JSON.stringify(arr));
}

export function sendLetter({ from, to, note, photos, songData, songName }) {
  const letters = getLetters();
  const letter = {
    id:       `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    from:     sanitizeUsername(from),
    to:       sanitizeUsername(to),
    note:     String(note ?? '').slice(0, 2000),
    photos:   (photos ?? []).slice(0, 6)
                .filter(s => typeof s === 'string' && s.startsWith('data:image/')),
    songData: (typeof songData === 'string' && songData.startsWith('data:audio/'))
                ? songData : null,
    songName: songName ? String(songName).slice(0, 120) : null,
    date:     new Date().toISOString(),
    read:     false,
  };
  letters.push(letter);
  saveLetters(letters);
  return letter;
}

export function markRead(id) {
  const letters = getLetters();
  const l = letters.find(x => x.id === id);
  if (l) { l.read = true; saveLetters(letters); }
}

export function getInbox(username) {
  return getLetters()
    .filter(l => l.to === username)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getSent(username) {
  return getLetters()
    .filter(l => l.from === username)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getLetter(id) {
  return getLetters().find(l => l.id === id) ?? null;
}
