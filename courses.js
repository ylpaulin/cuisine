// Liste de courses (optimisée smartphone) : par rayon, cases à cocher, avancement

import { store } from '../db.js';
import { RAYONS } from '../data/aliments.js';
import { esc, icon, toast, openSheet, confirmBox, formData, num, capitalize, vibrate } from '../utils.js';
import { emptyState, actionMenu } from '../ui.js';
import { parseIngredientLine, formatQty, UNITS, UNIT_CHOICES, unitLabel } from '../units.js';
import { lookup, rayonInfo } from '../nutrition.js';
import { finishShopping, listAsText, addToList } from '../shopping.js';
import { scanBarcode } from '../scanner.js';
import { handleScannedCode } from './product.js';

function itemRow(c) {
  const qty = c.quantite !== null && c.quantite !== undefined ? formatQty(c.quantite, c.unite) : '';
  return `<div class="shop-item ${c.coche ? 'done' : ''}" data-id="${esc(c.id)}">
    <button class="tick" data-action="tick" aria-label="${c.coche ? 'Décocher' : 'Cocher'} ${esc(c.nom)}">${icon('check', 16)}</button>
    <div class="label" data-action="tick"><b>${esc(c.nom)}</b>${qty ? `<span class="q">(${esc(qty)})</span>` : ''}${c.note ? `<span class="note">${esc(c.note)}</span>` : ''}</div>
    <button class="icon-btn" data-action="edit" aria-label="Modifier">${icon('more', 20)}</button>
  </div>`;
}

function draw(el) {
  const items = store.all('courses');
  const box = el.querySelector('[data-list]');
  const head = el.querySelector('[data-head]');
  const done = items.filter(c => c.coche);
  const todo = items.filter(c => !c.coche);
  const pct = items.length ? Math.round(done.length / items.length * 100) : 0;

  head.innerHTML = items.length ? `
    <section class="card" style="margin-bottom:6px">
      <div class="shop-progress"><span class="pct">${pct} %</span>
        <div class="grow"><div class="progress"><div style="width:${pct}%"></div></div>
          <p class="small muted" style="margin:6px 0 0"><b>${todo.length}</b> article${todo.length > 1 ? 's' : ''} restant${todo.length > 1 ? 's' : ''} · ${done.length} dans le panier</p></div>
      </div>
    </section>` : '';

  if (!items.length) {
    box.innerHTML = emptyState('🛒', 'Liste vide', 'Ajoutez des articles ci-dessus, scannez un produit ou générez la liste depuis le menu de la semaine.',
      '<a class="btn soft" href="#/menu">Aller au menu</a>');
    return;
  }
  const order = RAYONS.map(r => r.id);
  const groups = new Map();
  for (const c of todo.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))) {
    const r = order.includes(c.rayon) ? c.rayon : 'autres';
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(c);
  }
  const sortedGroups = [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  box.innerHTML = sortedGroups.map(([r, list]) => {
    const info = rayonInfo(r);
    return `<div class="shop-group"><h3>${info.emoji} ${info.label} <span class="badge">${list.length}</span></h3><div class="shop-list">${list.map(itemRow).join('')}</div></div>`;
  }).join('') + (done.length ? `
    <div class="shop-group"><h3>✅ Dans le panier <span class="badge">${done.length}</span></h3>
      <div class="shop-list">${done.sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(itemRow).join('')}</div></div>
    <div class="btn-row stretch" style="margin-top:18px"><button class="btn primary" data-action="finish">${icon('check', 18)} Terminer les courses</button></div>` : '');
}

function editItem(c) {
  openSheet({
    title: 'Modifier l\'article',
    body: `<form data-f>
      <label class="field"><span>Produit</span><input name="nom" value="${esc(c.nom)}"></label>
      <div class="row">
        <label class="field"><span>Quantité</span><input name="quantite" inputmode="decimal" value="${c.quantite ?? ''}"></label>
        <label class="field"><span>Unité</span><select name="unite">${UNIT_CHOICES.map(u => `<option value="${u}" ${u === (c.unite || '') ? 'selected' : ''}>${u ? unitLabel(u, 2) : 'pièce(s)'}</option>`).join('')}${c.unite && !UNIT_CHOICES.includes(c.unite) ? `<option selected value="${esc(c.unite)}">${esc(UNITS[c.unite]?.label || c.unite)}</option>` : ''}</select></label>
      </div>
      <label class="field"><span>Rayon</span><select name="rayon">${RAYONS.map(r => `<option value="${r.id}" ${r.id === c.rayon ? 'selected' : ''}>${r.emoji} ${r.label}</option>`).join('')}</select></label>
      <label class="field"><span>Note</span><input name="note" value="${esc(c.note || '')}"></label>
    </form>`,
    footer: `<button class="btn danger-ghost" data-del>${icon('trash', 18)} Supprimer</button><button class="btn primary" data-ok>Enregistrer</button>`,
    onMount: ({ el, close }) => {
      el.querySelector('[data-ok]').onclick = async () => {
        const d = formData(el.querySelector('[data-f]'));
        await store.put('courses', { ...c, nom: d.nom.trim() || c.nom, quantite: num(d.quantite), unite: d.unite, rayon: d.rayon, note: d.note });
        close();
      };
      el.querySelector('[data-del]').onclick = async () => { await store.remove('courses', c.id); close(); };
    }
  });
}

async function finishDialog() {
  const n = store.all('courses').filter(c => c.coche).length;
  openSheet({
    title: 'Terminer les courses',
    body: `<p>${n} article${n > 1 ? 's' : ''} acheté${n > 1 ? 's' : ''} : ${n > 1 ? 'ils seront archivés' : 'il sera archivé'} dans l'historique et retiré${n > 1 ? 's' : ''} de la liste.</p>
      <label class="check"><input type="checkbox" name="stock" checked> Ranger les articles achetés dans le stock</label>
      <p class="small muted">Les articles non cochés restent dans la liste.</p>`,
    footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>Terminer</button>`,
    onMount: ({ el, close }) => {
      el.querySelector('[data-ok]').onclick = async () => {
        const versStock = el.querySelector('[name=stock]').checked;
        const k = await finishShopping({ versStock });
        close();
        toast(`Courses terminées 🎉 ${versStock ? `${k} article${k > 1 ? 's' : ''} rangé${k > 1 ? 's' : ''} dans le stock` : ''}`, versStock ? { action: 'Voir le stock', onAction: () => { location.hash = '#/stock'; } } : {});
      };
    }
  });
}

export default {
  nav: 'courses',
  title: 'Liste de courses',
  live: true,
  render(el) {
    el.innerHTML = `
      <div class="add-bar">
        <form class="inline-form" data-add>
          <input name="item" placeholder="Ajouter : 2 l de lait, pain…" autocomplete="off" enterkeyhint="done">
          <button class="btn primary" type="submit" aria-label="Ajouter">${icon('plus', 20)}</button>
          <button class="btn" type="button" data-action="scan" aria-label="Scanner">${icon('barcode', 20)}</button>
        </form>
      </div>
      <div data-head></div>
      <div data-list></div>
      <div class="btn-row" style="margin-top:22px;justify-content:center">
        <button class="btn ghost small" data-action="share">${icon('share', 18)} Partager la liste</button>
        <button class="btn ghost small" data-action="more">${icon('more', 18)} Plus</button>
      </div>`;
    draw(el);

    el.querySelector('[data-add]').onsubmit = async e => {
      e.preventDefault();
      const input = e.target.item;
      const p = parseIngredientLine(input.value);
      if (!p) return;
      await addToList([{ n: capitalize(p.n), q: p.q, u: p.u, rayon: lookup(p.n).rayon }], 'manuel');
      input.value = '';
      input.focus();
    };

    el.onclick = async e => {
      const a = e.target.closest('[data-action]');
      if (!a) return;
      const row = a.closest('[data-id]');
      const c = row ? store.get('courses', row.dataset.id) : null;
      switch (a.dataset.action) {
        case 'tick':
          if (!c) return;
          vibrate(15);
          row.classList.toggle('done');
          await store.put('courses', { ...c, coche: !c.coche });
          break;
        case 'edit': if (c) editItem(c); break;
        case 'finish': finishDialog(); break;
        case 'scan': {
          const code = await scanBarcode();
          if (code) handleScannedCode(code, { prefer: 'courses' });
          break;
        }
        case 'share': {
          const text = listAsText();
          if (navigator.share) navigator.share({ title: 'Liste de courses', text }).catch(() => { });
          else { await navigator.clipboard.writeText(text); toast('Liste copiée dans le presse-papiers'); }
          break;
        }
        case 'more': {
          const act = await actionMenu('Liste de courses', [
            { id: 'uncheck', label: 'Tout décocher', icon: 'refresh' },
            { id: 'clearDone', label: 'Retirer les articles cochés', icon: 'check' },
            { id: 'clear', label: 'Vider toute la liste', icon: 'trash', danger: true },
            { id: 'hist', label: 'Anciennes listes (historique)', icon: 'history' }
          ]);
          const all = store.all('courses');
          if (act === 'uncheck') for (const x of all.filter(x => x.coche)) await store.put('courses', { ...x, coche: false });
          if (act === 'clearDone') for (const x of all.filter(x => x.coche)) await store.remove('courses', x.id);
          if (act === 'clear' && await confirmBox('Vider toute la liste de courses ?', { ok: 'Vider', danger: true })) {
            for (const x of all) await store.remove('courses', x.id);
          }
          if (act === 'hist') location.hash = '#/historique';
          break;
        }
      }
    };
    return () => { el.onclick = null; };
  },
  update: draw
};

