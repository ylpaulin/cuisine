// Stockage local (IndexedDB) + cache mémoire + file d'attente de synchronisation.
// Toute l'application lit les données ici : elle fonctionne donc hors ligne.

import { TABLES } from './schema.js';
import { uid, bus } from './utils.js';

const DB_NAME = 'cuisine-familiale';
const DB_VERSION = 1;
const STORES = [...Object.keys(TABLES), 'outbox'];

// ---------- Réglages propres à l'appareil (localStorage) ----------
const DEFAULTS = {
  apiUrl: '', token: '', userId: '', deviceName: '',
  portionsDefaut: 2, deduireStock: true, valeurProduit: 2.5,
  theme: 'auto', pollSeconds: 30, savePhotos: true
};
let saved = {};
try { saved = JSON.parse(localStorage.getItem('cf-settings') || '{}'); } catch { saved = {}; }
export const settings = { ...DEFAULTS, ...saved };

export function saveSettings(patch) {
  Object.assign(settings, patch);
  try { localStorage.setItem('cf-settings', JSON.stringify(settings)); } catch { /* stockage plein */ }
  bus.emit('settings', settings);
}

export const meta = {
  get(k, d = null) { try { const v = localStorage.getItem('cf-meta-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cf-meta-' + k, JSON.stringify(v)); } catch { /* rien */ } }
};

// ---------- IndexedDB ----------
let dbPromise = null;
let memoryOnly = false;
function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch { memoryOnly = true; resolve(null); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'outbox' ? 'key' : 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { memoryOnly = true; resolve(null); };
  });
  return dbPromise;
}

async function run(storeNames, mode, fn) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
    result = fn(tx);
  });
}

function getAllFrom(tx, name) {
  return new Promise((res, rej) => {
    const r = tx.objectStore(name).getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

// ---------- Cache mémoire ----------
const cache = Object.fromEntries(Object.keys(TABLES).map(t => [t, new Map()]));
const memOutbox = new Map();

export async function loadAll() {
  const db = await openDb();
  if (!db) return;
  const tx = db.transaction(STORES, 'readonly');
  for (const t of Object.keys(TABLES)) {
    const rows = await getAllFrom(tx, t);
    cache[t] = new Map(rows.map(r => [r.id, r]));
  }
  const ob = await getAllFrom(tx, 'outbox');
  ob.forEach(o => memOutbox.set(o.key, o));
}

let saveTimer = null;
function notify(table, local) {
  bus.emit('change', { table, local });
  if (local) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => bus.emit('local-change'), 1200);
  }
}

export const store = {
  /** Lignes non supprimées d'une table */
  all(table) {
    return [...cache[table].values()].filter(r => !r.deleted);
  },
  allWithDeleted(table) { return [...cache[table].values()]; },
  getRaw(table, id) { return cache[table].get(id) || null; },
  get(table, id) {
    const r = cache[table].get(id);
    return r && !r.deleted ? r : null;
  },
  find(table, pred) { return this.all(table).find(pred) || null; },

  /** Crée ou met à jour une ligne (et la met en file d'attente de synchro) */
  async put(table, obj) {
    const row = { ...obj };
    if (!row.id) row.id = uid();
    row.updatedAt = Math.max(Date.now(), (cache[table].get(row.id)?.updatedAt || 0) + 1);
    row.updatedBy = settings.userId || '';
    if (row.deleted === undefined) row.deleted = false;
    cache[table].set(row.id, row);
    const key = table + ':' + row.id;
    memOutbox.set(key, { key, table, id: row.id });
    notify(table, true);
    try {
      await run([table, 'outbox'], 'readwrite', tx => {
        tx.objectStore(table).put(row);
        tx.objectStore('outbox').put({ key, table, id: row.id });
      });
    } catch (e) { console.error('Écriture locale impossible', e); }
    return row;
  },

  async putMany(table, list) {
    const out = [];
    for (const o of list) out.push(await this.put(table, o));
    return out;
  },

  async remove(table, id) {
    const r = cache[table].get(id);
    if (!r) return;
    return this.put(table, { ...r, deleted: true });
  },

  /** Données reçues du serveur : la version la plus récente gagne */
  async applyRemote(table, rows) {
    if (!cache[table] || !rows.length) return 0;
    const toWrite = [];
    for (const r of rows) {
      if (!r.id) continue;
      const local = cache[table].get(r.id);
      const pending = memOutbox.has(table + ':' + r.id);
      if (local && pending && (local.updatedAt || 0) > (r.updatedAt || 0)) continue;
      cache[table].set(r.id, r);
      toWrite.push(r);
    }
    if (toWrite.length) {
      await run([table], 'readwrite', tx => { const s = tx.objectStore(table); toWrite.forEach(r => s.put(r)); });
      notify(table, false);
    }
    return toWrite.length;
  },

  outbox() { return [...memOutbox.values()]; },
  pendingCount() { return memOutbox.size; },

  async clearOutbox(entries) {
    // n'efface que si la ligne n'a pas été modifiée depuis l'envoi
    const keys = [];
    for (const e of entries) {
      const cur = cache[e.table].get(e.id);
      if (!cur || cur.updatedAt === e.sentUpdatedAt) { memOutbox.delete(e.key); keys.push(e.key); }
    }
    if (keys.length) await run(['outbox'], 'readwrite', tx => { const s = tx.objectStore('outbox'); keys.forEach(k => s.delete(k)); });
  },

  /** Efface toutes les données locales (avant une resynchronisation complète) */
  async wipe({ keepOutbox = true } = {}) {
    const pending = keepOutbox ? this.outbox().map(e => [e.table, cache[e.table].get(e.id)]).filter(x => x[1]) : [];
    for (const t of Object.keys(TABLES)) cache[t].clear();
    if (!keepOutbox) memOutbox.clear();
    await run(STORES, 'readwrite', tx => {
      Object.keys(TABLES).forEach(t => tx.objectStore(t).clear());
      if (!keepOutbox) tx.objectStore('outbox').clear();
    });
    for (const [t, row] of pending) {
      cache[t].set(row.id, row);
      await run([t], 'readwrite', tx => tx.objectStore(t).put(row));
    }
    bus.emit('change', { table: '*', local: false });
  },

  /** Sauvegarde complète (export JSON) */
  exportAll() {
    const data = {};
    for (const t of Object.keys(TABLES)) data[t] = this.allWithDeleted(t);
    return { app: 'cuisine-familiale', version: 1, exportedAt: new Date().toISOString(), data };
  },

  isMemoryOnly() { return memoryOnly; }
};
