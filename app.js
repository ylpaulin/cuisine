// Point d'entrée : chargement des données locales, navigation, synchronisation, PWA.

import { loadAll, settings, store } from './db.js';
import { startAutoSync, sync, status, isConfigured } from './sync.js';
import { bus, icon, toast, debounce } from './utils.js';

import home from './views/home.js';
import * as recipes from './views/recipes.js';
import planner from './views/planner.js';
import courses from './views/courses.js';
import stockView from './views/stock.js';
import suggestions from './views/suggestions.js';
import historyView from './views/history.js';
import settingsView from './views/settings.js';
import welcome from './views/welcome.js';

const NAV = [
  { id: 'accueil', href: '#/accueil', label: 'Accueil', icon: 'home' },
  { id: 'recettes', href: '#/recettes', label: 'Recettes', icon: 'book' },
  { id: 'menu', href: '#/menu', label: 'Menu', icon: 'calendar' },
  { id: 'courses', href: '#/courses', label: 'Courses', icon: 'cart' },
  { id: 'stock', href: '#/stock', label: 'Stock', icon: 'fridge' }
];

const ROUTES = [
  { re: /^\/(?:accueil)?$/, view: home },
  { re: /^\/recettes$/, view: recipes.list },
  { re: /^\/recette\/([^/]+)$/, view: recipes.detail },
  { re: /^\/recette\/([^/]+)\/modifier$/, view: recipes.edit },
  { re: /^\/nouvelle-recette$/, view: recipes.edit },
  { re: /^\/importer$/, view: recipes.importer },
  { re: /^\/menu$/, view: planner },
  { re: /^\/courses$/, view: courses },
  { re: /^\/stock$/, view: stockView },
  { re: /^\/suggestions$/, view: suggestions },
  { re: /^\/historique$/, view: historyView },
  { re: /^\/reglages$/, view: settingsView },
  { re: /^\/bienvenue$/, view: welcome }
];

const viewEl = document.getElementById('view');
const titleEl = document.getElementById('page-title');
const backBtn = document.getElementById('back-btn');
let current = null;

function parseHash() {
  const h = decodeURI(location.hash.replace(/^#/, '')) || '/accueil';
  const [path, qs] = h.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function buildNav() {
  const tab = document.getElementById('tab-nav');
  tab.innerHTML = NAV.map(n => `<a href="${n.href}" data-nav="${n.id}">${icon(n.icon, 24)}<span>${n.label}</span></a>`).join('');
  document.getElementById('side-nav').innerHTML = NAV.map(n => `<a href="${n.href}" data-nav="${n.id}">${icon(n.icon)}<span>${n.label}</span></a>`).join('');
  document.querySelectorAll('[data-icon]').forEach(e => { e.innerHTML = icon(e.dataset.icon); });
  backBtn.innerHTML = icon('left', 24);
  backBtn.onclick = () => {
    const b = current && current.view.back;
    if (typeof b === 'string') location.hash = b;
    else history.length > 1 ? history.back() : (location.hash = '#/accueil');
  };
  updateCounts();
}

function updateCounts() {
  const n = store.all('courses').filter(c => !c.coche).length;
  document.querySelectorAll('[data-nav="courses"]').forEach(a => {
    let c = a.querySelector('.count');
    if (!n) { c && c.remove(); return; }
    if (!c) { c = document.createElement('span'); c.className = 'count'; a.appendChild(c); }
    c.textContent = n > 99 ? '99+' : n;
  });
}

function route() {
  const { path, query } = parseHash();
  if (!settings.userId && path !== '/bienvenue' && path !== '/reglages') {
    location.replace('#/bienvenue' + (location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''));
    return;
  }
  let found = null, params = [];
  for (const r of ROUTES) {
    const m = path.match(r.re);
    if (m) { found = r; params = m.slice(1).map(decodeURIComponent); break; }
  }
  if (!found) { location.replace('#/accueil'); return; }

  if (current && typeof current.cleanup === 'function') current.cleanup();
  const view = found.view;
  const ctx = { path, params, query };
  viewEl.innerHTML = '';
  viewEl.style.animation = 'none';
  void viewEl.offsetHeight;
  viewEl.style.animation = '';
  window.scrollTo(0, 0);

  const t = typeof view.title === 'function' ? view.title(ctx) : view.title;
  titleEl.textContent = t || 'Cuisine familiale';
  document.title = (t ? t + ' · ' : '') + 'Cuisine familiale';
  backBtn.hidden = !view.back;
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === view.nav));

  current = { view, ctx, cleanup: null };
  try {
    current.cleanup = view.render(viewEl, ctx);
  } catch (e) {
    console.error(e);
    viewEl.innerHTML = `<div class="empty"><div class="big">😕</div><h3>Oups, un problème d'affichage</h3><p class="small">${String(e.message || e)}</p></div>`;
  }
}

// Mise à jour de l'écran quand les données changent (ex. modification faite par l'autre téléphone)
const refresh = debounce(() => {
  updateCounts();
  if (!current || !current.view.live) return;
  const active = document.activeElement;
  if (active && viewEl.contains(active) && /INPUT|TEXTAREA|SELECT/.test(active.tagName) && !current.view.update) return;
  try {
    if (current.view.update) current.view.update(viewEl, current.ctx);
    else {
      const y = window.scrollY;
      if (typeof current.cleanup === 'function') current.cleanup();
      current.cleanup = current.view.render(viewEl, current.ctx);
      window.scrollTo(0, y);
    }
  } catch (e) { console.error(e); }
}, 120);

// ---------- Pastille de synchronisation ----------
const pill = document.getElementById('sync-pill');
const LABELS = { idle: '…', ok: 'À jour', syncing: 'Synchro…', pending: 'En attente', offline: 'Hors ligne', error: 'Erreur', local: 'Local' };
function renderPill() {
  const pending = store.pendingCount();
  let state = status.state;
  if (state === 'ok' && pending) state = 'pending';
  pill.dataset.state = state;
  pill.querySelector('.txt').textContent = LABELS[state] || '…';
  pill.title = status.error || (status.lastSync ? 'Dernière synchronisation : ' + new Date(status.lastSync).toLocaleString('fr-FR') : 'Synchronisation');
  document.getElementById('offline-banner').hidden = navigator.onLine || !isConfigured();
}
pill.onclick = async () => {
  if (!isConfigured()) { location.hash = '#/reglages'; return; }
  await sync();
  if (status.state === 'error') toast(status.error, { type: 'error' });
  else if (status.state === 'offline') toast('Hors ligne : la synchronisation reprendra automatiquement.');
  else toast('Données synchronisées ✓');
};

// ---------- Thème ----------
const media = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = settings.theme === 'auto' ? (media.matches ? 'dark' : 'light') : settings.theme;
  document.documentElement.dataset.theme = t;
}
media.addEventListener && media.addEventListener('change', applyTheme);

// ---------- Service worker (installation PWA + hors ligne) ----------
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const offer = w => toast('Une nouvelle version est disponible.', {
      action: 'Mettre à jour', onAction: () => w.postMessage('SKIP_WAITING')
    });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
    setInterval(() => reg.update().catch(() => { }), 60 * 60 * 1000);
  }).catch(e => console.warn('Service worker', e));
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });
}

// ---------- Partage vers l'application (Android) : URL d'une recette ----------
function handleShareTarget() {
  const p = new URLSearchParams(location.search);
  const url = p.get('url') || ((p.get('text') || '').match(/https?:\/\/\S+/) || [])[0];
  const text = p.get('text');
  if (url || text) {
    history.replaceState(null, '', location.pathname);
    location.hash = url ? '#/importer?url=' + encodeURIComponent(url) : '#/importer?text=' + encodeURIComponent(text);
  }
}

async function start() {
  buildNav();
  applyTheme();
  await loadAll();
  handleShareTarget();
  bus.on('change', refresh);
  bus.on('sync-status', renderPill);
  bus.on('change', renderPill);
  bus.on('settings', applyTheme);
  window.addEventListener('hashchange', route);
  window.addEventListener('online', renderPill);
  window.addEventListener('offline', renderPill);
  window.addEventListener('scroll', () => document.getElementById('topbar').classList.toggle('scrolled', window.scrollY > 4), { passive: true });
  route();
  renderPill();
  startAutoSync();
  registerSW();
  if (store.isMemoryOnly()) toast('Stockage local indisponible (navigation privée ?) : les données ne seront pas conservées hors ligne.');
}

start();
