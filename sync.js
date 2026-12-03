// Synchronisation avec Google Sheets (via le script Apps Script publié en application Web)
//
// Principe "hors ligne d'abord" :
//  1. Chaque modification est enregistrée localement + mise en file d'attente.
//  2. Dès que possible, la file est envoyée au serveur, qui renvoie en retour
//     tout ce qui a changé depuis la dernière synchronisation (numéro "rev").
//  3. Synchronisation automatique : à l'ouverture, toutes les 30 s quand l'appli
//     est affichée, au retour de la connexion et juste après chaque modification.

import { store, settings, meta } from './db.js';
import { fromSheet, toSheet } from './schema.js';
import { bus } from './utils.js';

export const status = { state: 'idle', error: '', lastSync: meta.get('lastSync', 0) };

export const isConfigured = () => !!(settings.apiUrl && settings.token);

function setStatus(state, error = '') {
  status.state = state;
  status.error = error;
  bus.emit('sync-status', status);
}

export function currentUserName() {
  const u = settings.userId && store.get('utilisateurs', settings.userId);
  return u ? u.nom : '';
}

/** Appel générique au serveur Apps Script */
export async function api(action, payload = {}, { timeout = 30000, apiUrl, token } = {}) {
  const url = apiUrl || settings.apiUrl;
  const tok = token || settings.token;
  if (!url || !tok) throw new Error('Application non connectée à Google Sheets (voir Réglages).');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    // "text/plain" évite la requête de pré-vérification CORS, non gérée par Apps Script
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: tok, user: currentUserName(), device: settings.deviceName, ...payload }),
      signal: ctrl.signal,
      redirect: 'follow',
      cache: 'no-store'
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch {
      throw new Error('Réponse inattendue du serveur. Vérifiez l\'URL et que le déploiement est accessible à « Tout le monde ».');
    }
    if (!data.ok) throw new Error(data.error || 'Erreur du serveur');
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Le serveur met trop de temps à répondre.');
    if (e instanceof TypeError) throw new Error('Serveur injoignable (connexion ou URL incorrecte).');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function applyData(data = {}) {
  for (const [table, rows] of Object.entries(data)) {
    await store.applyRemote(table, rows.map(r => fromSheet(table, r)));
  }
}

let running = null;
let again = false;

/** Lance une synchronisation (sans doublon si une est déjà en cours) */
export function sync(opts = {}) {
  if (running) { again = true; return running; }
  running = doSync(opts).finally(() => {
    running = null;
    if (again) { again = false; setTimeout(() => sync(), 400); }
  });
  return running;
}

async function doSync({ full = false } = {}) {
  if (!isConfigured()) { setStatus('local'); return; }
  if (!navigator.onLine) { setStatus('offline'); return; }
  setStatus('syncing');
  try {
    if (full) { await store.wipe({ keepOutbox: true }); meta.set('rev', 0); }
    let since = meta.get('rev', 0);
    const entries = store.outbox()
      .map(e => ({ ...e, row: store.getRaw(e.table, e.id) }));
    const orphans = entries.filter(e => !e.row);
    if (orphans.length) await store.clearOutbox(orphans.map(o => ({ ...o, sentUpdatedAt: undefined })));
    const valid = entries.filter(e => e.row);
    const BATCH = 150;
    let i = 0;
    do {
      const batch = valid.slice(i, i + BATCH);
      i += BATCH;
      batch.forEach(b => { b.sentUpdatedAt = b.row.updatedAt; });
      let res = await api('sync', {
        since,
        changes: batch.map(b => ({ table: b.table, row: toSheet(b.table, b.row) }))
      });
      if (res.reset) {
        // Le serveur a été réinstallé : on recharge tout
        await store.wipe({ keepOutbox: true });
        res = await api('sync', { since: 0, changes: [] });
      }
      await applyData(res.data);
      await store.clearOutbox(batch);
      since = res.rev;
      meta.set('rev', res.rev);
    } while (i < valid.length);
    status.lastSync = Date.now();
    meta.set('lastSync', status.lastSync);
    setStatus(store.pendingCount() ? 'pending' : 'ok');
  } catch (e) {
    console.warn('Synchronisation :', e);
    setStatus(navigator.onLine ? 'error' : 'offline', e.message);
  }
}

let started = false;
export function startAutoSync() {
  if (started) return;
  started = true;
  bus.on('local-change', () => sync());
  window.addEventListener('online', () => sync());
  window.addEventListener('offline', () => setStatus('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, Math.max(15, settings.pollSeconds) * 1000);
  sync();
}

/** Envoie une photo (data URL JPEG) dans le Google Drive familial */
export async function uploadPhoto(dataUrl, name = 'photo') {
  const base64 = dataUrl.split(',')[1];
  const res = await api('uploadPhoto', { data: base64, mime: 'image/jpeg', name }, { timeout: 60000 });
  return res.url;
}

/** Import d'une recette depuis une URL (lu par Google, côté serveur) */
export async function importFromUrl(url) {
  const res = await api('import', { url, savePhoto: settings.savePhotos }, { timeout: 60000 });
  return res.recipe;
}

export async function testConnection(apiUrl, token) {
  return api('ping', {}, { apiUrl, token, timeout: 20000 });
}
