// Composants d'interface partagés entre les écrans

import { CATEGORIES } from './schema.js';
import { store } from './db.js';
import { esc, icon, openSheet, formatMinutes } from './utils.js';
import { norm } from './units.js';

export function categoryEmoji(recipe) {
  const c = (recipe.categories || [])[0];
  return (CATEGORIES.find(x => x.id === c) || { emoji: '🍽️' }).emoji;
}

/** Image de recette ou visuel de remplacement */
export function photo(recipe, cls = '') {
  const em = categoryEmoji(recipe || {});
  if (recipe && recipe.photo) {
    return `<div class="ph ${cls}"><div class="ph-emoji">${em}</div><img src="${esc(recipe.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></div>`;
  }
  return `<div class="ph ${cls}"><div class="ph-emoji">${em}</div></div>`;
}

export function stars(n, { interactive = false, size = 16 } = {}) {
  n = Math.round(n || 0);
  return `<span class="stars">${[1, 2, 3, 4, 5].map(i => interactive
    ? `<button type="button" data-action="rate" data-value="${i}" aria-label="${i} étoile${i > 1 ? 's' : ''}" class="${i <= n ? '' : 'off'}">${icon('star', size + 6)}</button>`
    : `<span class="${i <= n ? '' : 'off'}">${icon('star', size)}</span>`).join('')}</span>`;
}

export function recipeCard(r) {
  const total = (r.tempsPrep || 0) + (r.tempsCuisson || 0);
  return `<a class="rcard" href="#/recette/${encodeURIComponent(r.id)}">
    ${photo(r)}
    ${r.favori ? `<span class="fav">${icon('heart', 18)}</span>` : ''}
    <div class="body">
      <h3>${esc(r.nom)}</h3>
      <div class="meta">
        ${total ? `<span>${icon('clock', 14)}${formatMinutes(total)}</span>` : ''}
        ${r.note ? stars(r.note, { size: 12 }) : ''}
      </div>
    </div>
  </a>`;
}

export function emptyState(emoji, title, text, actionHtml = '') {
  return `<div class="empty"><div class="big">${emoji}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHtml}</div>`;
}

/** Sélecteur de recette (pour le menu, le scan...) ; renvoie { recette } ou { libelle } ou null */
export function pickRecipe({ title = 'Choisir une recette', allowFree = true } = {}) {
  return new Promise(resolve => {
    let picked = null;
    const list = () => store.all('recettes').sort((a, b) => (b.favori - a.favori) || (b.note || 0) - (a.note || 0) || a.nom.localeCompare(b.nom));
    const row = r => `<button data-id="${esc(r.id)}">${photo(r)}<span class="grow"><b>${esc(r.nom)}</b><br><span class="tiny muted">${r.favori ? '♥ favori · ' : ''}${formatMinutes((r.tempsPrep || 0) + (r.tempsCuisson || 0))}</span></span></button>`;
    openSheet({
      title,
      body: `
        <label class="search">${icon('search', 18)}<input type="search" placeholder="Rechercher une recette" data-q></label>
        <div class="pick-list" data-list></div>
        ${allowFree ? `<div class="divider"></div>
        <form class="inline-form" data-free>
          <input name="libre" placeholder="Ou un texte libre : restes, restaurant…">
          <button class="btn" type="submit">Ajouter</button>
        </form>` : ''}`,
      onMount: ({ el, close }) => {
        const box = el.querySelector('[data-list]');
        const draw = (q = '') => {
          const k = norm(q);
          const items = list().filter(r => !k || norm(r.nom).includes(k));
          box.innerHTML = items.length ? items.map(row).join('') : '<p class="muted center">Aucune recette trouvée.</p>';
        };
        draw();
        el.querySelector('[data-q]').oninput = e => draw(e.target.value);
        box.onclick = e => {
          const b = e.target.closest('button[data-id]');
          if (!b) return;
          picked = { recette: store.get('recettes', b.dataset.id) };
          close();
        };
        const f = el.querySelector('[data-free]');
        if (f) f.onsubmit = e => {
          e.preventDefault();
          const v = f.libre.value.trim();
          if (v) { picked = { libelle: v }; close(); }
        };
      },
      onClose: () => resolve(picked)
    });
  });
}

/** Menu d'actions en liste ; renvoie l'id de l'action choisie ou null */
export function actionMenu(title, actions) {
  return new Promise(resolve => {
    let res = null;
    openSheet({
      title,
      body: `<ul class="menu-list">${actions.map(a => `<li><button data-id="${a.id}" class="${a.danger ? 'danger' : ''}">${icon(a.icon || 'right')}${esc(a.label)}</button></li>`).join('')}</ul>`,
      onMount: ({ el, close }) => {
        el.querySelector('.menu-list').onclick = e => {
          const b = e.target.closest('button[data-id]');
          if (b) { res = b.dataset.id; close(); }
        };
      },
      onClose: () => resolve(res)
    });
  });
}

export function setBusy(btn, busy) {
  if (!btn) return;
  btn.classList.toggle('loading', !!busy);
  btn.disabled = !!busy;
}
