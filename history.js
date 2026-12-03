// Historique : menus précédents, anciennes listes de courses, produits consommés / jetés

import { store } from '../db.js';
import { REPAS } from '../schema.js';
import { esc, isoDate, startOfWeek, addDays, parseDate, formatShortDate, formatWeekday, confirmBox, toast } from '../utils.js';
import { emptyState } from '../ui.js';
import { formatQty } from '../units.js';
import { addToList } from '../shopping.js';
import { lookup } from '../nutrition.js';

let tab = 'menus';

function menusHtml() {
  const today = isoDate();
  const past = store.all('menus').filter(m => m.date < today && (m.recetteId || m.libelle));
  if (!past.length) return emptyState('📅', 'Pas encore d\'historique', 'Les menus des semaines passées apparaîtront ici.');
  const weeks = new Map();
  for (const m of past) {
    const w = isoDate(startOfWeek(parseDate(m.date)));
    if (!weeks.has(w)) weeks.set(w, []);
    weeks.get(w).push(m);
  }
  return [...weeks.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 52).map(([w, list]) => {
    const start = parseDate(w);
    list.sort((a, b) => a.date.localeCompare(b.date) || a.repas.localeCompare(b.repas));
    return `<details class="box"><summary>Semaine du ${formatShortDate(start)} au ${formatShortDate(addDays(start, 6))} · ${list.length} repas</summary>
      <ul class="rank" style="margin-top:8px">${list.map(m => {
        const r = m.recetteId ? store.get('recettes', m.recetteId) : null;
        const label = r ? `<a href="#/recette/${encodeURIComponent(r.id)}">${esc(r.nom)}</a>` : esc(m.libelle || '(recette supprimée)');
        return `<li><span>${label}</span><span>${formatWeekday(parseDate(m.date))} ${REPAS.find(x => x.id === m.repas)?.label.toLowerCase() || ''}</span></li>`;
      }).join('')}</ul>
      <a class="btn small soft" style="margin-top:8px" href="#/menu?d=${w}">Ouvrir cette semaine</a></details>`;
  }).join('');
}

function coursesHtml() {
  const lists = store.all('historique').filter(h => h.type === 'courses').sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt - a.updatedAt);
  if (!lists.length) return emptyState('🛒', 'Aucune liste archivée', 'Touchez « Terminer les courses » dans la liste pour l\'archiver ici.');
  return lists.map(h => `<details class="box"><summary>${esc(h.libelle)}</summary>
    <ul class="rank" style="margin-top:8px">${(h.details?.items || []).map(i => `<li><span>${esc(i.nom)}</span><span>${i.quantite !== null && i.quantite !== undefined ? esc(formatQty(i.quantite, i.unite)) : ''}</span></li>`).join('')}</ul>
    <button class="btn small soft" style="margin-top:8px" data-reuse="${esc(h.id)}">Remettre dans la liste</button></details>`).join('');
}

function stockHtml() {
  const ev = store.all('historique').filter(h => h.type === 'consomme' || h.type === 'jete').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!ev.length) return emptyState('🧊', 'Rien pour le moment', 'Les produits marqués « consommé » ou « jeté » dans le stock apparaîtront ici.');
  return `<div class="list">${ev.slice(0, 200).map(h => `<div class="list-row">
    <span>${h.type === 'jete' ? '🗑️' : (h.details?.avantDlc ? '🌱' : '✅')}</span>
    <span class="grow"><b>${esc(h.libelle)}</b><br><span class="small muted">${h.type === 'jete' ? 'Jeté' : 'Consommé'} le ${formatShortDate(h.date)}${h.details?.dlc ? ' · DLC ' + formatShortDate(h.details.dlc) : ''}</span></span>
  </div>`).join('')}</div>`;
}

function draw(el) {
  el.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  el.querySelector('[data-body]').innerHTML = tab === 'menus' ? menusHtml() : tab === 'courses' ? coursesHtml() : stockHtml();
}

export default {
  nav: 'historique',
  back: '#/accueil',
  title: 'Historique',
  live: true,
  render(el) {
    el.innerHTML = `
      <div class="seg" style="margin:4px 0 14px">
        <button data-tab="menus">Menus</button><button data-tab="courses">Courses</button><button data-tab="stock">Stock</button>
      </div>
      <div data-body class="stack"></div>`;
    draw(el);
    el.onclick = async e => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; draw(el); return; }
      const reuse = e.target.closest('[data-reuse]');
      if (reuse) {
        const h = store.get('historique', reuse.dataset.reuse);
        if (!h || !(await confirmBox('Ajouter ces articles à la liste de courses actuelle ?', { ok: 'Ajouter' }))) return;
        await addToList((h.details?.items || []).map(i => ({ n: i.nom, q: i.quantite, u: i.unite, rayon: i.rayon || lookup(i.nom).rayon })), 'manuel');
        toast('Articles ajoutés à la liste', { action: 'Ouvrir', onAction: () => { location.hash = '#/courses'; } });
      }
    };
    return () => { el.onclick = null; };
  },
  update: draw
};
