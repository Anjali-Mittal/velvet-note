/**
 * app.js — main application controller
 * Imports: storage.js, player.js, ui.js
 */

'use strict';

import {
  escHTML, sanitizeUsername,
  getSession, setSession, clearSession,
  getUsers, createUser, verifyUser, userExists,
  sendLetter, getInbox, getSent, getLetter, markRead,
} from './storage.js';

import { VinylPlayer } from './player.js';

import {
  toast, showScreen, formatDate, todayLong,
  readAsBase64, buildLetterCard,
} from './ui.js';

// ── STATE ─────────────────────────────────────────────────────
let currentUser  = null;
let authMode     = 'login';   // 'login' | 'register'
let viewingFrom  = 'inbox';

// composer state
let composerPhotos  = [];   // base64 strings
let composerSongSrc = null;
let composerSongName = null;

// players
let composePlayer = null;
let viewerPlayer  = null;

// ── BOOT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('landing-date').textContent = todayLong();

  // restore session
  const saved = getSession();
  if (saved && userExists(saved)) {
    currentUser = saved;
    openDashboard();
  } else {
    showScreen('landing');
  }

  initLanding();
  initAuth();
  initComposer();
  initKeyboard();
});

// ══════════════════════════════════════════════════════════════
//  LANDING
// ══════════════════════════════════════════════════════════════
function initLanding() {
  document.getElementById('landing-vinyl-wrap').addEventListener('click', () => {
    document.getElementById('landing-vinyl-wrap').classList.toggle('playing');
  });
  document.getElementById('btn-goto-login').addEventListener('click', () => showAuth('login'));
  document.getElementById('btn-goto-register').addEventListener('click', () => showAuth('register'));
}

// ══════════════════════════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════════════════════════
function initAuth() {
  document.getElementById('auth-back').addEventListener('click', () => showScreen('landing'));
  document.getElementById('auth-submit').addEventListener('click', submitAuth);
  document.getElementById('auth-toggle-link').addEventListener('click', toggleAuthMode);

  // enter key
  ['auth-user', 'auth-pass', 'auth-confirm'].forEach(id => {
    document.getElementById(id)?.addEventListener('keydown', e => {
      if (e.key === 'Enter') submitAuth();
    });
  });
}

function showAuth(mode) {
  authMode = mode;
  updateAuthUI();
  showScreen('auth');
  setTimeout(() => document.getElementById('auth-user').focus(), 80);
}

function updateAuthUI() {
  const isLogin = authMode === 'login';
  document.getElementById('auth-title').textContent      = isLogin ? 'welcome back' : 'join us';
  document.getElementById('auth-subtitle').textContent   = isLogin ? 'sign into your velvet note' : 'create your account';
  document.getElementById('auth-submit').textContent     = isLogin ? 'sign in' : 'create account';
  document.getElementById('auth-confirm-wrap').style.display = isLogin ? 'none' : '';
  document.getElementById('auth-toggle-link').textContent    = isLogin ? 'create one' : 'sign in instead';
  document.getElementById('auth-toggle-pre').textContent     = isLogin ? 'no account?' : 'already have one?';
  clearAuthError();
}

function toggleAuthMode() {
  authMode = authMode === 'login' ? 'register' : 'login';
  updateAuthUI();
}

function submitAuth() {
  const rawUser = document.getElementById('auth-user').value.trim();
  const pass    = document.getElementById('auth-pass').value;
  const confirm = document.getElementById('auth-confirm').value;
  const username = sanitizeUsername(rawUser);

  if (username.length < 2) return showAuthError('Username must be 2+ characters (letters, numbers, _ - .)');
  if (pass.length < 6)     return showAuthError('Password must be at least 6 characters.');

  try {
    if (authMode === 'register') {
      if (pass !== confirm) return showAuthError('Passwords do not match.');
      createUser(username, pass);
      toast('Account created — welcome ✦');
    } else {
      verifyUser(username, pass);
    }
  } catch (err) {
    return showAuthError(err.message);
  }

  clearAuthError();
  currentUser = username;
  setSession(username);
  openDashboard();
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg;
  el.classList.add('visible');
}
function clearAuthError() {
  const el = document.getElementById('auth-error');
  el.textContent = '';
  el.classList.remove('visible');
}

// ══════════════════════════════════════════════════════════════
//  DASHBOARD
// ══════════════════════════════════════════════════════════════
function openDashboard() {
  document.getElementById('dash-username').textContent = '✦ ' + currentUser;
  showScreen('dashboard');
  switchTab('compose');
  updateInboxBadge();
}

function switchTab(tab) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

  document.getElementById(`panel-${tab}`)?.classList.add('active');
  document.getElementById(`tab-${tab}`)?.classList.add('active');

  if (tab === 'inbox') renderInbox();
  if (tab === 'sent')  renderSent();
}

// expose for HTML onclick
window.switchTab = switchTab;

window.doLogout = () => {
  composePlayer?.destroy();
  viewerPlayer?.destroy();
  clearSession();
  currentUser = null;
  composerPhotos  = [];
  composerSongSrc = null;
  showScreen('landing');
};

// ── INBOX BADGE ───────────────────────────────────────────────
function updateInboxBadge() {
  const unread = getInbox(currentUser).filter(l => !l.read).length;
  const badge = document.getElementById('inbox-badge');
  badge.textContent = unread > 0 ? unread : '';
  badge.style.display = unread > 0 ? 'inline-block' : 'none';
}

// ══════════════════════════════════════════════════════════════
//  COMPOSER
// ══════════════════════════════════════════════════════════════
function initComposer() {
  // vinyl click
  document.getElementById('compose-vinyl').addEventListener('click', () => {
    if (!composePlayer?.srcUrl) { toast('Add a song first ♪'); return; }
    composePlayer.toggle();
  });

  // photo input
  document.getElementById('photo-input').addEventListener('change', handlePhotoUpload);

  // song input
  document.getElementById('song-input').addEventListener('change', handleSongUpload);

  // send button
  document.getElementById('btn-send').addEventListener('click', doSend);

  // init player
  composePlayer = new VinylPlayer({
    vinylEl:       document.getElementById('compose-vinyl'),
    audioEl:       document.getElementById('compose-audio'),
    progressFill:  document.getElementById('compose-prog-fill'),
    progressTrack: document.getElementById('compose-prog-track'),
    progressTime:  document.getElementById('compose-prog-time'),
    progressRow:   document.getElementById('compose-prog-row'),
    songDisplay:   document.getElementById('compose-song-display'),
  });
}

async function handlePhotoUpload(e) {
  const files = Array.from(e.target.files).slice(0, 6);
  composerPhotos = [];
  const strip = document.getElementById('photo-strip');
  strip.innerHTML = '';

  for (const file of files) {
    try {
      const src = await readAsBase64(file, 'image');
      composerPhotos.push(src);
      addPolaroid(strip, src, () => {
        const idx = composerPhotos.indexOf(src);
        if (idx !== -1) composerPhotos.splice(idx, 1);
      });
    } catch (err) {
      toast(err.message);
    }
  }
  e.target.value = '';
}

function addPolaroid(container, src, onRemove) {
  const wrap = document.createElement('div');
  wrap.className = 'polaroid';

  const img = document.createElement('img');
  img.src = src;
  img.alt = 'uploaded photo';
  img.loading = 'lazy';

  const del = document.createElement('button');
  del.className = 'polaroid-del';
  del.textContent = '×';
  del.setAttribute('aria-label', 'Remove photo');
  del.addEventListener('click', e => {
    e.stopPropagation();
    onRemove();
    wrap.remove();
  });

  wrap.appendChild(img);
  wrap.appendChild(del);
  container.appendChild(wrap);
}

async function handleSongUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const src = await readAsBase64(file, 'audio');
    composerSongSrc  = src;
    composerSongName = file.name.replace(/\.[^/.]+$/, '').slice(0, 120);
    document.getElementById('song-label').innerHTML = `<strong>${escHTML(composerSongName)}</strong>`;
    composePlayer.load(src, composerSongName);
  } catch (err) {
    toast(err.message);
  }
  e.target.value = '';
}

function doSend() {
  const rawRecipient = document.getElementById('recipient').value.trim();
  const recipient    = sanitizeUsername(rawRecipient);
  const note         = document.getElementById('note').value.trim();

  if (!recipient) return toast('Who should receive this?');
  if (recipient === currentUser) return toast('You cannot send to yourself.');
  if (!userExists(recipient)) return toast(`No user "${escHTML(recipient)}" found.`);
  if (!note && composerPhotos.length === 0) return toast('Add a note or at least one photo.');

  sendLetter({
    from:     currentUser,
    to:       recipient,
    note,
    photos:   composerPhotos,
    songData: composerSongSrc,
    songName: composerSongName,
  });

  toast(`Sealed & sent to ${escHTML(recipient)} ✦`);
  resetComposer();
  updateInboxBadge();
}

function resetComposer() {
  composerPhotos   = [];
  composerSongSrc  = null;
  composerSongName = null;
  document.getElementById('photo-strip').innerHTML   = '';
  document.getElementById('note').value              = '';
  document.getElementById('recipient').value         = '';
  document.getElementById('song-label').innerHTML    = 'choose an audio file';
  composePlayer.destroy();
  composePlayer = new VinylPlayer({
    vinylEl:       document.getElementById('compose-vinyl'),
    audioEl:       document.getElementById('compose-audio'),
    progressFill:  document.getElementById('compose-prog-fill'),
    progressTrack: document.getElementById('compose-prog-track'),
    progressTime:  document.getElementById('compose-prog-time'),
    progressRow:   document.getElementById('compose-prog-row'),
    songDisplay:   document.getElementById('compose-song-display'),
  });
  document.getElementById('compose-prog-row').style.display = 'none';
  document.getElementById('compose-song-display').textContent = '';
}

// ══════════════════════════════════════════════════════════════
//  INBOX / SENT
// ══════════════════════════════════════════════════════════════
function renderInbox() {
  const list    = document.getElementById('inbox-list');
  const letters = getInbox(currentUser);
  list.innerHTML = '';

  if (!letters.length) {
    list.innerHTML = '<div class="empty">no letters yet — check back soon</div>';
    return;
  }
  letters.forEach(l => {
    list.appendChild(buildLetterCard(l, 'inbox', letter => openViewer(letter, 'inbox')));
  });
  updateInboxBadge();
}

function renderSent() {
  const list    = document.getElementById('sent-list');
  const letters = getSent(currentUser);
  list.innerHTML = '';

  if (!letters.length) {
    list.innerHTML = '<div class="empty">you haven\'t sent anything yet</div>';
    return;
  }
  letters.forEach(l => {
    list.appendChild(buildLetterCard(l, 'sent', letter => openViewer(letter, 'sent')));
  });
}

// ══════════════════════════════════════════════════════════════
//  VIEWER
// ══════════════════════════════════════════════════════════════
// ── modal state ───────────────────────────────────────────────
let _modalLetter = null;

function openNoteModal(letter, from) {
  const overlay = document.getElementById('note-modal-overlay');
  const name    = from === 'inbox' ? letter.from : letter.to;
  const label   = from === 'inbox' ? 'from' : 'to';
  document.getElementById('modal-from').textContent = `${label} ${name}`;
  document.getElementById('modal-date').textContent = formatDate(letter.date);
  document.getElementById('modal-body').textContent = letter.note ?? '';
  overlay.classList.add('open');
  _modalLetter = letter;
}

function closeNoteModal() {
  document.getElementById('note-modal-overlay').classList.remove('open');
  _modalLetter = null;
}

// ── VIEWER ────────────────────────────────────────────────────
function openViewer(letter, from) {
  if (letter.from !== currentUser && letter.to !== currentUser) return;
  if (letter.to === currentUser && !letter.read) markRead(letter.id);

  viewingFrom = from;
  composePlayer?.pause();

  // topbar title
  document.getElementById('viewer-title').textContent =
    from === 'inbox' ? `from ${letter.from}` : `to ${letter.to}`;

  // ── note card preview ──
  const preview = letter.note ?? '';
  document.getElementById('vs-note-preview').textContent = preview;

  // store letter for modal open
  const noteCard = document.getElementById('vs-note-card');
  noteCard.onclick = () => openNoteModal(letter, from);
  noteCard.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') openNoteModal(letter, from); };

  // ── polaroids injected into collage col ──
  const collage = document.getElementById('vs-collage-col');
  // remove old polaroids (keep note card)
  collage.querySelectorAll('.vs-polaroid').forEach(el => el.remove());

  const photos = (letter.photos ?? []).filter(s => s.startsWith('data:image/'));
  const sizes  = ['size-md', 'size-sm', 'size-md', 'size-sm', 'size-md', 'size-sm'];
  photos.slice(0, 6).forEach((src, i) => {
    const wrap = document.createElement('div');
    wrap.className = `vs-polaroid ${sizes[i] || 'size-md'}`;
    wrap.setAttribute('data-slot', i + 1);
    const img = document.createElement('img');
    img.src = src;
    img.alt = `photo ${i + 1}`;
    img.loading = 'lazy';
    wrap.appendChild(img);
    collage.appendChild(wrap);
  });

  // ── vinyl / song ──
  viewerPlayer?.destroy();
  const songRow    = document.getElementById('view-song-row');
  const noSongHint = document.getElementById('view-no-song-hint');

  if (letter.songData?.startsWith('data:audio/')) {
    songRow.style.display    = 'flex';
    noSongHint.style.display = 'none';
    viewerPlayer = new VinylPlayer({
      vinylEl:       document.getElementById('view-vinyl'),
      audioEl:       document.getElementById('view-audio'),
      progressFill:  document.getElementById('view-prog-fill'),
      progressTrack: document.getElementById('view-prog-track'),
      progressTime:  document.getElementById('view-prog-time'),
      progressRow:   document.getElementById('view-prog-row'),
      songDisplay:   document.getElementById('view-song-display'),
    });
    viewerPlayer.load(letter.songData, letter.songName);
  } else {
    songRow.style.display    = 'none';
    noSongHint.style.display = 'block';
    viewerPlayer = null;
  }

  showScreen('viewer');
  updateInboxBadge();
}

function backToDash() {
  viewerPlayer?.pause();
  closeNoteModal();
  showScreen('dashboard');
  if (viewingFrom === 'inbox') switchTab('inbox');
  else switchTab('sent');
}

window.backToDash = backToDash;

// viewer bindings
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('view-vinyl')?.addEventListener('click', () => {
    viewerPlayer?.toggle();
  });
  document.getElementById('viewer-back')?.addEventListener('click', backToDash);
  document.getElementById('note-modal-close')?.addEventListener('click', closeNoteModal);
  document.getElementById('note-modal-overlay')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeNoteModal();
  });
});

// ── KEYBOARD ──────────────────────────────────────────────────
function initKeyboard() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('note-modal-overlay');
      if (modal?.classList.contains('open')) { closeNoteModal(); return; }
      const active = document.querySelector('.screen.active');
      if (active?.id === 'screen-viewer') backToDash();
    }
  });
}
