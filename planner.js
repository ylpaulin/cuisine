// Menu de la semaine : lundi -> dimanche, déjeuner et dîner

import { store, settings } from '../db.js';
import { REPAS } from '../schema.js';
import {
  esc, icon, toast, openSheet, confirmBox, isoDate, addDays, startOfWeek, parseDate,
  formatShortDate, formatWeekday, num, formData
} from '../utils.js';
import { pickRecipe, actionMenu } from '../ui.js';
import { menuNeeds, buildList, replaceGenerated } from '../shopping.js';

let weekStart = startOfWeek();

const slotOf = (date, repas) => store.find('menus', m => m.date === date && m.repas === repas && (m.recetteId || m.libelle));

function weekLabel(start) {
  const end = addDays(start, 6);
  const sameMonth = start.getMonth() === end.getMonth();
  return `Semaine du ${sameMonth ? start.getDate() : formatShortDate(start)} au ${formatShortDate(end)}`;
}

function draw(el) {
  const today = isoDate();
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const planned = days.reduce((n, d) => n + REPAS.filter(r => slotOf(isoDate(d), r.id)).length, 0);

  el.innerHTML = `
    <div class="week-nav">
      <button class="icon-btn filled" data-action="prev" aria-label="Semaine précédente">${icon('left')}</button>
      <div class="label">${weekLabel(weekStart)}<div class="tiny muted">${planned} repas prévu${planned > 1 ? 's' : ''}</div></div>
      <button class="icon-btn filled" data-action="next" aria-label="Semaine suivante">${icon('right')}</button>
    </div>
    <div class="btn-row" style="margin-bottom:14px">
      <button class="btn primary small" data-action="shop">${icon('cart', 18)} Générer la liste de courses</button>
      <button class="btn small" data-action="dup">${icon('copy', 18)} Dupliquer</button>
      ${isoDate(weekStart) !== isoDate(startOfWeek()) ? `<button class="btn ghost small" data-action="today">Cette semaine</button>` : ''}
      <button class="icon-btn" data-action="more" aria-label="Plus">${icon('more')}</button>
    </div>
    <div class="week">
      ${days.map(d => {
        const iso = isoDate(d);
        return `<div class="day ${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''}">
          <div class="day-head"><b>${formatWeekday(d)}</b><span class="small muted">${formatShortDate(d)}</span>${iso === today ? '<span class="badge ok">Aujourd\'hui</span>' : ''}</div>
          <div class="slots">${REPAS.map(r => {
            const m = slotOf(iso, r.id);
            const rec = m && m.recetteId ? store.get('recettes', m.recetteId) : null;
            if (m && (rec || m.libelle)) {
              return `<button class="slot filled" data-action="slot" data-date="${iso}" data-repas="${r.id}">
                <small>${r.label}</small><span class="slot-name">${esc(rec ? rec.nom : m.libelle)}</span>
                ${rec ? `<span class="slot-portions">${m.portions || rec.portions} pers.</span>` : ''}</button>`;
            }
            return `<button class="slot empty-slot" data-action="slot" data-date="${iso}" data-repas="${r.id}"><small>${r.label}</small><span>${icon('plus', 16)} Ajouter</span></button>`;
          }).join('')}</div>
        </div>`;
      }).join('')}
    </div>`;
}

async function onSlot(el, date, repas) {
  const m = slotOf(date, repas);
  const id = `${date}_${repas}`;
  const label = `${REPAS.find(r => r.id === repas).label} · ${formatWeekday(parseDate(date))} ${formatShortDate(date)}`;
  const choose = async () => {
    const p = await pickRecipe({ title: label });
    if (!p) return;
    const base = store.getRaw('menus', id) || {};
    if (p.recette) await store.put('menus', { ...base, id, date, repas, recetteId: p.recette.id, libelle: '', portions: settings.portionsDefaut || p.recette.portions, deleted: false });
    else await store.put('menus', { ...base, id, date, repas, recetteId: '', libelle: p.libelle, portions: null, deleted: false });
  };
  if (!m) return choose();
  const rec = m.recetteId ? store.get('recettes', m.recetteId) : null;
  const act = await actionMenu(label, [
    ...(rec ? [{ id: 'view', label: 'Voir la recette', icon: 'book' }, { id: 'portions', label: `Nombre de personnes (${m.portions || rec.portions})`, icon: 'users' }] : []),
    { id: 'change', label: 'Changer', icon: 'refresh' },
    { id: 'remove', label: 'Retirer du menu', icon: 'trash', danger: true }
  ]);
  if (act === 'view') location.hash = `#/recette/${encodeURIComponent(rec.id)}`;
  if (act === 'change') choose();
  if (act === 'remove') await store.remove('menus', m.id);
  if (act === 'portions') {
    openSheet({
      title: 'Nombre de personnes',
      body: `<label class="field"><span>${esc(rec.nom)}</span><input type="number" min="1" name="p" value="${m.portions || rec.portions}"></label>`,
      footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>OK</button>`,
      onMount: ({ el: s, close }) => {
        s.querySelector('[data-ok]').onclick = async () => {
          await store.put('menus', { ...m, portions: num(s.querySelector('[name=p]').value) || 1 });
          close();
        };
      }
    });
  }
}

function generateDialog() {
  const { lines, meals } = menuNeeds(weekStart);
  if (!meals) { toast('Aucune recette prévue cette semaine.'); return; }
  openSheet({
    title: 'Liste de courses de la semaine',
    body: `<p>${meals} repas avec recette · ${weekLabel(weekStart).toLowerCase()}</p>
      <label class="check"><input type="checkbox" name="stock" ${settings.deduireStock ? 'checked' : ''}> Déduire ce que j'ai déjà en stock</label>
      <p class="small muted">Les ingrédients identiques sont regroupés et leurs quantités additionnées. Les articles ajoutés à la main sont conservés ; les articles générés précédemment et non cochés sont remplacés.</p>
      <div data-preview class="small"></div>`,
    footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>${icon('sparkle', 18)} Générer</button>`,
    onMount: ({ el, close }) => {
      const cb = el.querySelector('[name=stock]');
      const prev = () => {
        const { items, couverts } = buildList(lines, { deduireStock: cb.checked });
        el.querySelector('[data-preview]').innerHTML = `<b>${items.length}</b> article${items.length > 1 ? 's' : ''} à acheter${couverts.length ? ` · <b>${couverts.length}</b> déjà couvert${couverts.length > 1 ? 's' : ''} par le stock` : ''}`;
      };
      cb.onchange = prev;
      prev();
      el.querySelector('[data-ok]').onclick = async () => {
        const { items } = buildList(lines, { deduireStock: cb.checked });
        await replaceGenerated(items, 'menu');
        close();
        toast(`Liste générée : ${items.length} articles`, { action: 'Ouvrir', onAction: () => { location.hash = '#/courses'; } });
      };
    }
  });
}

function duplicateDialog() {
  const src = Array.from({ length: 7 }, (_, i) => isoDate(addDays(weekStart, i)));
  const meals = store.all('menus').filter(m => src.includes(m.date) && (m.recetteId || m.libelle));
  if (!meals.length) { toast('Cette semaine est vide : rien à dupliquer.'); return; }
  const next = isoDate(addDays(weekStart, 7));
  openSheet({
    title: 'Dupliquer la semaine',
    body: `<p>${meals.length} repas à copier.</p>
      <label class="field"><span>Vers la semaine du (lundi)</span><input type="date" name="target" value="${next}"></label>
      <label class="check"><input type="checkbox" name="replace"> Remplacer les repas déjà prévus</label>`,
    footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>Dupliquer</button>`,
    onMount: ({ el, close }) => {
      el.querySelector('[data-ok]').onclick = async () => {
        const d = formData(el);
        const target = startOfWeek(parseDate(d.target) || addDays(weekStart, 7));
        let n = 0;
        for (const m of meals) {
          const offset = Math.round((parseDate(m.date) - weekStart) / 86400000);
          const date = isoDate(addDays(target, offset));
          const id = `${date}_${m.repas}`;
          const existing = slotOf(date, m.repas);
          if (existing && !d.replace) continue;
          const base = store.getRaw('menus', id) || {};
          await store.put('menus', { ...base, id, date, repas: m.repas, recetteId: m.recetteId, libelle: m.libelle, portions: m.portions, deleted: false });
          n++;
        }
        close();
        weekStart = target;
        toast(`${n} repas copiés`);
      };
    }
  });
}

export default {
  nav: 'menu',
  title: 'Menu de la semaine',
  live: true,
  render(el, { query }) {
    if (query.d && parseDate(query.d)) weekStart = startOfWeek(parseDate(query.d));
    draw(el);
    el.onclick = async e => {
      const a = e.target.closest('[data-action]');
      if (!a) return;
      switch (a.dataset.action) {
        case 'prev': weekStart = addDays(weekStart, -7); draw(el); break;
        case 'next': weekStart = addDays(weekStart, 7); draw(el); break;
        case 'today': weekStart = startOfWeek(); draw(el); break;
        case 'slot': onSlot(el, a.dataset.date, a.dataset.repas); break;
        case 'shop': generateDialog(); break;
        case 'dup': duplicateDialog(); break;
        case 'more': {
          const act = await actionMenu('Menu', [
            { id: 'hist', label: 'Menus précédents (historique)', icon: 'history' },
            { id: 'clear', label: 'Vider cette semaine', icon: 'trash', danger: true }
          ]);
          if (act === 'hist') location.hash = '#/historique';
          if (act === 'clear' && await confirmBox('Retirer tous les repas de cette semaine ?', { ok: 'Vider', danger: true })) {
            const src = Array.from({ length: 7 }, (_, i) => isoDate(addDays(weekStart, i)));
            for (const m of store.all('menus').filter(x => src.includes(x.date))) await store.remove('menus', m.id);
          }
          break;
        }
      }
    };
    return () => { el.onclick = null; };
  },
  update: draw
};
