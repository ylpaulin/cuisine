// Stock alimentaire : placard, réfrigérateur, congélateur

import { store } from '../db.js';
import { ZONES } from '../schema.js';
import { esc, icon, toast, daysBetween, parseDate, formatShortDate } from '../utils.js';
import { emptyState, actionMenu } from '../ui.js';
import { formatQty, norm } from '../units.js';
import { stockOut, addToList } from '../shopping.js';
import { lookup } from '../nutrition.js';
import { scanBarcode } from '../scanner.js';
import { handleScannedCode, addToStockDialog } from './product.js';
import { nutriscoreBadge } from '../off.js';

const state = { zone: 'all', q: '' };

function dlcBadge(s) {
  if (!s.dlc) return '';
  const d = daysBetween(new Date(), parseDate(s.dlc));
  if (d < 0) return `<span class="badge danger">Périmé</span>`;
  if (d === 0) return `<span class="badge danger">Aujourd'hui</span>`;
  if (d <= 3) return `<span class="badge warn">J-${d}</span>`;
  return `<span class="badge">${formatShortDate(s.dlc)}</span>`;
}

const isCount = u => !u || ['pot', 'boite', 'sachet', 'paquet', 'barquette', 'bocal', 'tranche'].includes(u);

function row(s) {
  const z = ZONES.find(x => x.id === s.zone) || ZONES[0];
  return `<div class="stock-item" data-id="${esc(s.id)}">
    <div class="thumb">${s.photo ? `<img src="${esc(s.photo)}" alt="" loading="lazy" onerror="this.replaceWith('${z.emoji}')">` : z.emoji}</div>
    <div class="info" data-action="menu">
      <b>${esc(s.nom)}</b>
      <span>${s.quantite !== null && s.quantite !== undefined ? esc(formatQty(s.quantite, s.unite)) : ''}${s.marque ? ' · ' + esc(s.marque) : ''}</span>
      <div style="display:flex;gap:6px;margin-top:4px;align-items:center">${dlcBadge(s)}${s.nutriscore ? nutriscoreBadge(s.nutriscore) : ''}</div>
    </div>
    <div class="acts">
      ${isCount(s.unite) && s.quantite !== null ? `<button class="icon-btn" data-action="dec" aria-label="Retirer un">${icon('minus', 18)}</button>` : ''}
      <button class="icon-btn" data-action="eat" aria-label="Consommé" title="Consommé">${icon('check', 20)}</button>
    </div>
  </div>`;
}

function draw(el) {
  const k = norm(state.q);
  const all = store.all('stock');
  const items = all
    .filter(s => state.zone === 'all' || s.zone === state.zone)
    .filter(s => !k || norm(s.nom + ' ' + (s.marque || '')).includes(k))
    .sort((a, b) => (a.dlc || '9999').localeCompare(b.dlc || '9999') || a.nom.localeCompare(b.nom, 'fr'));

  el.querySelectorAll('[data-z]').forEach(b => {
    const n = b.dataset.z === 'all' ? all.length : all.filter(s => s.zone === b.dataset.z).length;
    b.classList.toggle('active', b.dataset.z === state.zone);
    b.querySelector('.n').textContent = n ? ` ${n}` : '';
  });
  const box = el.querySelector('[data-list]');
  if (!all.length) {
    box.innerHTML = emptyState('🧊', 'Stock vide', 'Scannez vos produits ou terminez vos courses : les articles achetés sont rangés ici automatiquement.');
    return;
  }
  if (!items.length) { box.innerHTML = emptyState('🔎', 'Rien ici', 'Aucun produit dans cette zone.'); return; }
  if (state.zone === 'all') {
    box.innerHTML = ZONES.map(z => {
      const list = items.filter(s => s.zone === z.id);
      return list.length ? `<div class="shop-group"><h3>${z.emoji} ${z.label} <span class="badge">${list.length}</span></h3><div class="list">${list.map(row).join('')}</div></div>` : '';
    }).join('');
  } else {
    box.innerHTML = `<div class="list" style="margin-top:12px">${items.map(row).join('')}</div>`;
  }
}

export default {
  nav: 'stock',
  title: 'Stock',
  live: true,
  render(el) {
    el.innerHTML = `
      <div class="btn-row" style="margin:4px 0 12px">
        <button class="btn primary small" data-action="scan">${icon('barcode', 18)} Scanner</button>
        <button class="btn small" data-action="add">${icon('plus', 18)} Ajouter</button>
        <a class="btn soft small" href="#/suggestions">${icon('sparkle', 18)} Idées de recettes</a>
      </div>
      <div class="seg" style="margin-bottom:10px">
        <button data-z="all">Tout<span class="n"></span></button>
        ${ZONES.map(z => `<button data-z="${z.id}">${z.emoji}<span class="sr-only"> ${z.label}</span><span class="n"></span></button>`).join('')}
      </div>
      <label class="search">${icon('search', 18)}<input type="search" placeholder="Rechercher dans le stock" data-q value="${esc(state.q)}"></label>
      <div data-list></div>`;
    draw(el);
    el.querySelector('[data-q]').oninput = e => { state.q = e.target.value; draw(el); };

    el.onclick = async e => {
      const z = e.target.closest('[data-z]');
      if (z) { state.zone = z.dataset.z; draw(el); return; }
      const a = e.target.closest('[data-action]');
      if (!a) return;
      const rowEl = a.closest('[data-id]');
      const s = rowEl ? store.get('stock', rowEl.dataset.id) : null;
      switch (a.dataset.action) {
        case 'scan': {
          const code = await scanBarcode();
          if (code) handleScannedCode(code, { prefer: 'stock' });
          break;
        }
        case 'add': addToStockDialog({ nom: '', code: '', quantite: '', nutrition: {}, categories: [] }); break;
        case 'dec':
          if (!s) return;
          if (s.quantite > 1) await store.put('stock', { ...s, quantite: s.quantite - 1 });
          else { await stockOut(s, 'consomme'); toast(`« ${s.nom} » terminé`, { action: 'Racheter', onAction: () => addToList([{ n: s.nom, q: 1, u: s.unite, rayon: lookup(s.nom).rayon }], 'stock') }); }
          break;
        case 'eat':
          if (!s) return;
          await stockOut(s, 'consomme');
          toast(`« ${s.nom} » consommé 👍`, { action: 'Ajouter aux courses', onAction: () => { addToList([{ n: s.nom, q: null, u: '', rayon: lookup(s.nom).rayon }], 'stock'); toast('Ajouté à la liste'); } });
          break;
        case 'menu': {
          if (!s) return;
          const act = await actionMenu(s.nom, [
            { id: 'edit', label: 'Modifier (quantité, date limite, zone…)', icon: 'edit' },
            { id: 'eat', label: 'Consommé', icon: 'check' },
            { id: 'list', label: 'Ajouter à la liste de courses', icon: 'cart' },
            { id: 'toss', label: 'Jeté (périmé, abîmé)', icon: 'trash' },
            { id: 'del', label: 'Supprimer sans statistique (erreur de saisie)', icon: 'x', danger: true }
          ]);
          if (act === 'edit') addToStockDialog({ ...s, code: s.codeBarres, categories: [] }, s);
          if (act === 'eat') { await stockOut(s, 'consomme'); toast('Consommé 👍'); }
          if (act === 'toss') { await stockOut(s, 'jete'); toast('Noté comme jeté'); }
          if (act === 'list') { await addToList([{ n: s.nom, q: null, u: '', rayon: lookup(s.nom).rayon }], 'stock'); toast('Ajouté à la liste de courses'); }
          if (act === 'del') await store.remove('stock', s.id);
          break;
        }
      }
    };
    return () => { el.onclick = null; };
  },
  update: draw
};
