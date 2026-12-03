// Recettes : liste, fiche détaillée, création / modification, import (URL ou texte)

import { store, settings } from '../db.js';
import { CATEGORIES, DIFFICULTES, REPAS } from '../schema.js';
import {
  esc, icon, toast, openSheet, confirmBox, formData, num, isoDate, formatMinutes,
  resizeImage, addDays, formatShortDate, parseDate
} from '../utils.js';
import { photo, recipeCard, stars, emptyState, actionMenu, setBusy } from '../ui.js';
import { formatIngredient, parseIngredientsText, norm } from '../units.js';
import { recipeNutrition, macroSplit, donutSVG } from '../nutrition.js';
import { parseRecipeText, fromImported } from '../parser.js';
import { importFromUrl, uploadPhoto, isConfigured } from '../sync.js';
import { buildList, recipeNeeds, addToList } from '../shopping.js';
import { editIngredientRef } from './ingredient-ref.js';

// =====================================================================
// LISTE
// =====================================================================
const listState = { q: '', f: 'all', sort: 'recent' };

function filtered() {
  const k = norm(listState.q);
  let rows = store.all('recettes').filter(r => {
    if (listState.f === 'fav' && !r.favori) return false;
    if (!['all', 'fav'].includes(listState.f) && !(r.categories || []).includes(listState.f)) return false;
    if (k) {
      const hay = norm([r.nom, r.description, (r.ingredients || []).map(i => i.n).join(' ')].join(' '));
      if (!k.split(' ').every(w => hay.includes(w))) return false;
    }
    return true;
  });
  const sorters = {
    recent: (a, b) => (b.creeLe || '').localeCompare(a.creeLe || '') || b.updatedAt - a.updatedAt,
    nom: (a, b) => a.nom.localeCompare(b.nom, 'fr'),
    note: (a, b) => (b.note || 0) - (a.note || 0) || a.nom.localeCompare(b.nom, 'fr'),
    rapide: (a, b) => ((a.tempsPrep || 0) + (a.tempsCuisson || 0) || 999) - ((b.tempsPrep || 0) + (b.tempsCuisson || 0) || 999)
  };
  return rows.sort(sorters[listState.sort]);
}

function drawGrid(el) {
  const grid = el.querySelector('[data-grid]');
  const rows = filtered();
  const total = store.all('recettes').length;
  el.querySelector('[data-count]').textContent = `${rows.length} recette${rows.length > 1 ? 's' : ''}`;
  if (!total) {
    grid.outerHTML = `<div data-grid>${emptyState('📖', 'Votre carnet est vide', 'Ajoutez votre première recette : importez-la depuis un site, collez son texte ou saisissez-la.',
      '<div class="btn-row" style="justify-content:center"><a class="btn primary" href="#/importer">Importer</a><a class="btn" href="#/nouvelle-recette">Saisir</a></div>')}</div>`;
    return;
  }
  grid.className = rows.length ? 'recipe-grid' : '';
  grid.innerHTML = rows.length ? rows.map(recipeCard).join('') : emptyState('🔎', 'Aucune recette', 'Essayez une autre recherche ou un autre filtre.');
}

export const list = {
  nav: 'recettes',
  title: 'Recettes',
  live: true,
  render(el, { query }) {
    if (query.f) listState.f = query.f;
    const chips = [{ id: 'all', label: 'Toutes' }, { id: 'fav', label: '♥ Favoris' }, ...CATEGORIES.map(c => ({ id: c.id, label: `${c.emoji} ${c.label}` }))];
    el.innerHTML = `
      <label class="search">${icon('search', 18)}<input type="search" placeholder="Rechercher (nom, ingrédient…)" value="${esc(listState.q)}" data-q></label>
      <div class="chips" data-chips>${chips.map(c => `<button class="chip ${listState.f === c.id ? 'active' : ''}" data-f="${c.id}">${c.label}</button>`).join('')}</div>
      <div class="row" style="align-items:center;margin:4px 0 12px">
        <span class="small muted" data-count></span>
        <select class="input" data-sort style="flex:0 0 auto;width:auto;min-height:38px;padding:4px 12px;border-radius:999px;font-size:.9rem">
          <option value="recent">Plus récentes</option><option value="nom">Nom A→Z</option>
          <option value="note">Mieux notées</option><option value="rapide">Plus rapides</option>
        </select>
      </div>
      <div data-grid class="recipe-grid"></div>
      <button class="fab" data-add>${icon('plus', 22)} Ajouter</button>`;
    el.querySelector('[data-sort]').value = listState.sort;
    el.querySelector('[data-q]').oninput = e => { listState.q = e.target.value; drawGrid(el); };
    el.querySelector('[data-sort]').onchange = e => { listState.sort = e.target.value; drawGrid(el); };
    el.querySelector('[data-chips]').onclick = e => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      listState.f = b.dataset.f;
      el.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('active', x === b));
      drawGrid(el);
    };
    el.querySelector('[data-add]').onclick = async () => {
      const a = await actionMenu('Ajouter une recette', [
        { id: 'url', label: 'Importer depuis un site (Marmiton, 750g…)', icon: 'link' },
        { id: 'text', label: 'Coller le texte d\'une recette', icon: 'text' },
        { id: 'new', label: 'Saisir une nouvelle recette', icon: 'edit' }
      ]);
      if (a === 'url') location.hash = '#/importer';
      if (a === 'text') location.hash = '#/importer?mode=texte';
      if (a === 'new') location.hash = '#/nouvelle-recette';
    };
    drawGrid(el);
  },
  update(el) { drawGrid(el); }
};

// =====================================================================
// FICHE RECETTE
// =====================================================================
const detailState = new Map(); // id -> { portions, ingDone:Set, stepDone:Set }

function nutritionCard(r, portions) {
  const n = recipeNutrition(r, portions);
  if (!n.couverture && !(r.ingredients || []).length) return '';
  const split = macroSplit(n.total);
  const f = (v, d = 0) => (v === null || v === undefined) ? '–' : (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('fr-FR');
  const rows = [
    ['Énergie', 'kcal', 'kcal', 0], ['Protéines', 'proteines', 'g', 1], ['Glucides', 'glucides', 'g', 1],
    ['Lipides', 'lipides', 'g', 1], ['Fibres', 'fibres', 'g', 1], ['Sel', 'sel', 'g', 2]
  ];
  return `<section class="card">
    <div class="card-head"><h2>Valeurs nutritionnelles</h2>
      <span class="badge ${n.couverture >= 0.9 ? 'ok' : n.couverture >= 0.6 ? 'warn' : 'danger'}">${Math.round(n.couverture * 100)} % calculé</span></div>
    <div class="nutri-wrap" style="margin-bottom:12px">${donutSVG(split, 104)}
      <div class="legend"><div class="p"><i></i>Protéines ${split.p} %</div><div class="g"><i></i>Glucides ${split.g} %</div><div class="l"><i></i>Lipides ${split.l} %</div></div>
    </div>
    <table class="nutri-table">
      <thead><tr><th></th><th>Recette (${n.portions} p.)</th><th>Par portion</th></tr></thead>
      <tbody>${rows.map(([l, k, u, d]) => `<tr><td>${l}</td><td>${f(n.total[k], d)} ${u}</td><td><b>${f(n.parPortion[k], d)} ${u}</b></td></tr>`).join('')}</tbody>
    </table>
    ${n.manquants.length ? `<p class="small muted" style="margin-top:10px">Non pris en compte : ${n.manquants.map(m => `<button class="link small" data-action="ref" data-name="${esc(m)}">${esc(m)}</button>`).join(', ')}. Touchez un ingrédient pour compléter ses valeurs (Open Food Facts).</p>` : ''}
    <p class="tiny muted">Valeurs indicatives calculées à partir des ingrédients.</p>
  </section>`;
}

function drawDetail(el, id) {
  const r = store.get('recettes', id);
  if (!r) {
    el.innerHTML = emptyState('🤷', 'Recette introuvable', 'Elle a peut-être été supprimée.', '<a class="btn" href="#/recettes">Retour aux recettes</a>');
    return;
  }
  if (!detailState.has(id)) detailState.set(id, { portions: r.portions || settings.portionsDefaut, ingDone: new Set(), stepDone: new Set() });
  const st = detailState.get(id);
  const factor = st.portions / (r.portions || 1);
  const cats = (r.categories || []).map(c => CATEGORIES.find(x => x.id === c)).filter(Boolean);
  const notes = r.notes || {};
  const hasNotes = notes.astuces || notes.conseils || notes.variantes;

  el.innerHTML = `
    <div class="hero">${photo(r)}</div>
    <div class="row" style="align-items:flex-start">
      <div class="grow">
        <h2 class="recipe-title">${esc(r.nom)}</h2>
        <div data-stars>${stars(r.note, { interactive: true, size: 20 })}</div>
      </div>
      <button class="icon-btn filled ${r.favori ? 'on' : ''}" data-action="fav" aria-label="Favori" style="flex:0 0 auto">${icon('heart', 22, r.favori ? 'fill' : '')}</button>
    </div>
    <div class="recipe-meta">
      ${r.tempsPrep ? `<span class="badge">${icon('clock', 14)} Préparation ${formatMinutes(r.tempsPrep)}</span>` : ''}
      ${r.tempsCuisson ? `<span class="badge">${icon('flame', 14)} Cuisson ${formatMinutes(r.tempsCuisson)}</span>` : ''}
      ${r.difficulte ? `<span class="badge">${esc(r.difficulte)}</span>` : ''}
      ${cats.map(c => `<span class="badge ok">${c.emoji} ${c.label}</span>`).join('')}
    </div>
    ${r.description ? `<p class="muted">${esc(r.description)}</p>` : ''}
    <div class="btn-row" style="margin:14px 0 18px">
      <button class="btn primary" data-action="menu">${icon('calendar', 18)} Ajouter au menu</button>
      <button class="btn" data-action="list">${icon('cart', 18)} Liste de courses</button>
      <button class="icon-btn filled" data-action="more" aria-label="Plus d'actions">${icon('more')}</button>
    </div>

    <div class="recipe-cols">
      <div class="stack">
        <section class="card">
          <div class="card-head"><h2>Ingrédients</h2>
            <div class="stepper"><button data-action="minus" aria-label="Moins">${icon('minus', 18)}</button><output>${st.portions} pers.</output><button data-action="plus" aria-label="Plus">${icon('plus', 18)}</button></div>
          </div>
          ${(r.ingredients || []).length ? `<ul class="ing-list">${r.ingredients.map((i, k) => `
            <li data-action="ing" data-k="${k}" class="${st.ingDone.has(k) ? 'done' : ''}"><span class="box">${icon('check', 14)}</span><span>${esc(formatIngredient(i, factor))}${i.note ? ` <span class="muted small">(${esc(i.note)})</span>` : ''}</span></li>`).join('')}</ul>`
            : '<p class="muted">Aucun ingrédient.</p>'}
        </section>
        ${nutritionCard(r, st.portions)}
      </div>
      <div class="stack">
        <section class="card">
          <div class="card-head"><h2>Préparation</h2></div>
          ${(r.etapes || []).length ? `<ol class="steps">${r.etapes.map((s, k) => `<li data-action="step" data-k="${k}" class="${st.stepDone.has(k) ? 'done' : ''}"><span>${esc(s)}</span></li>`).join('')}</ol>` : '<p class="muted">Aucune étape.</p>'}
        </section>
        ${hasNotes ? `<section class="card notes-block">
          <div class="card-head"><h2>Notes personnelles</h2></div>
          ${notes.astuces ? `<h4>💡 Astuces</h4><p>${esc(notes.astuces)}</p>` : ''}
          ${notes.conseils ? `<h4>👩‍🍳 Conseils</h4><p>${esc(notes.conseils)}</p>` : ''}
          ${notes.variantes ? `<h4>🔁 Variantes</h4><p>${esc(notes.variantes)}</p>` : ''}
        </section>` : ''}
        ${r.source ? `<p class="small muted">Source : <a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(r.source.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a></p>` : ''}
      </div>
    </div>`;
}

async function addToMenuDialog(r, portions) {
  // Prochain créneau libre à partir d'aujourd'hui
  let date = isoDate(), repas = 'diner';
  for (let d = 0; d < 14; d++) {
    const day = isoDate(addDays(new Date(), d));
    const free = REPAS.find(x => !store.find('menus', m => m.date === day && m.repas === x.id && (m.recetteId || m.libelle)));
    if (free) { date = day; repas = free.id; break; }
  }
  openSheet({
    title: 'Ajouter au menu',
    body: `<p class="muted">${esc(r.nom)}</p>
      <div class="row">
        <label class="field"><span>Jour</span><input type="date" name="date" value="${date}"></label>
        <label class="field"><span>Repas</span><select name="repas">${REPAS.map(x => `<option value="${x.id}" ${x.id === repas ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Nombre de personnes</span><input type="number" min="1" name="portions" value="${portions}"></label>`,
    footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>Ajouter</button>`,
    onMount: ({ el, close }) => {
      el.querySelector('[data-ok]').onclick = async () => {
        const d = formData(el);
        if (!d.date) return;
        await store.put('menus', { id: `${d.date}_${d.repas}`, date: d.date, repas: d.repas, recetteId: r.id, libelle: '', portions: num(d.portions) || portions, deleted: false });
        close();
        toast(`Ajouté au ${REPAS.find(x => x.id === d.repas).label.toLowerCase()} du ${formatShortDate(parseDate(d.date))}`, { action: 'Voir le menu', onAction: () => { location.hash = '#/menu?d=' + d.date; } });
      };
    }
  });
}

export const detail = {
  nav: 'recettes',
  back: '#/recettes',
  title: ({ params }) => store.get('recettes', params[0])?.nom || 'Recette',
  live: true,
  render(el, { params }) {
    const id = params[0];
    drawDetail(el, id);
    el.onclick = async e => {
      const a = e.target.closest('[data-action]');
      if (!a) return;
      const r = store.get('recettes', id);
      if (!r) return;
      const st = detailState.get(id);
      switch (a.dataset.action) {
        case 'fav':
          await store.put('recettes', { ...r, favori: !r.favori });
          toast(r.favori ? 'Retirée des favoris' : 'Ajoutée aux favoris ♥');
          break;
        case 'rate': {
          const v = +a.dataset.value;
          await store.put('recettes', { ...r, note: r.note === v ? 0 : v });
          break;
        }
        case 'plus': st.portions++; drawDetail(el, id); break;
        case 'minus': st.portions = Math.max(1, st.portions - 1); drawDetail(el, id); break;
        case 'ing': { const k = +a.dataset.k; st.ingDone.has(k) ? st.ingDone.delete(k) : st.ingDone.add(k); a.classList.toggle('done'); break; }
        case 'step': { const k = +a.dataset.k; st.stepDone.has(k) ? st.stepDone.delete(k) : st.stepDone.add(k); a.classList.toggle('done'); break; }
        case 'ref': editIngredientRef(a.dataset.name, { onSaved: () => drawDetail(el, id) }); break;
        case 'menu': addToMenuDialog(r, st.portions); break;
        case 'list': {
          const { items, couverts } = buildList(recipeNeeds(r, st.portions));
          await addToList(items, 'recette');
          toast(`${items.length} article${items.length > 1 ? 's' : ''} ajouté${items.length > 1 ? 's' : ''}${couverts.length ? ` (${couverts.length} déjà en stock)` : ''}`, { action: 'Voir', onAction: () => { location.hash = '#/courses'; } });
          break;
        }
        case 'more': {
          const act = await actionMenu(r.nom, [
            { id: 'edit', label: 'Modifier', icon: 'edit' },
            { id: 'dup', label: 'Dupliquer', icon: 'copy' },
            { id: 'share', label: 'Partager', icon: 'share' },
            { id: 'del', label: 'Supprimer', icon: 'trash', danger: true }
          ]);
          if (act === 'edit') location.hash = `#/recette/${encodeURIComponent(id)}/modifier`;
          if (act === 'dup') {
            const copy = { ...r, id: undefined, nom: r.nom + ' (copie)', creeLe: new Date().toISOString(), favori: false, note: 0 };
            delete copy.rev;
            const saved = await store.put('recettes', copy);
            location.hash = `#/recette/${encodeURIComponent(saved.id)}/modifier`;
          }
          if (act === 'share') shareRecipe(r, st.portions);
          if (act === 'del' && await confirmBox(`Supprimer « ${r.nom} » ?`, { ok: 'Supprimer', danger: true })) {
            await store.remove('recettes', id);
            toast('Recette supprimée');
            location.hash = '#/recettes';
          }
          break;
        }
      }
    };
    return () => { el.onclick = null; };
  },
  update(el, { params }) { drawDetail(el, params[0]); }
};

function shareRecipe(r, portions) {
  const factor = portions / (r.portions || 1);
  const text = `${r.nom}\nPour ${portions} personnes\n\nIngrédients :\n${(r.ingredients || []).map(i => '- ' + formatIngredient(i, factor)).join('\n')}\n\nPréparation :\n${(r.etapes || []).map((s, k) => `${k + 1}. ${s}`).join('\n')}${r.source ? '\n\nSource : ' + r.source : ''}`;
  if (navigator.share) navigator.share({ title: r.nom, text }).catch(() => { });
  else navigator.clipboard.writeText(text).then(() => toast('Recette copiée dans le presse-papiers'));
}

// =====================================================================
// FORMULAIRE (création / modification)
// =====================================================================
let pendingDraft = null;
export function setDraft(d) { pendingDraft = d; }

function ingredientsToText(list) {
  return (list || []).map(i => formatIngredient(i) + (i.note ? ` (${i.note})` : '')).join('\n');
}

export const edit = {
  nav: 'recettes',
  back: true,
  title: ({ params }) => params[0] ? 'Modifier la recette' : 'Nouvelle recette',
  live: false,
  render(el, { params, query }) {
    const id = params[0];
    let r = id ? store.get('recettes', id) : null;
    if (id && !r) { el.innerHTML = emptyState('🤷', 'Recette introuvable', ''); return; }
    if (!r) {
      r = { nom: '', description: '', categories: ['plat'], photo: '', difficulte: 'Facile', tempsPrep: null, tempsCuisson: null, portions: settings.portionsDefaut, ingredients: [], etapes: [], notes: {}, favori: false, note: 0, source: '' };
      if (query.draft && pendingDraft) { r = { ...r, ...pendingDraft }; pendingDraft = null; }
    }
    const notes = r.notes || {};
    let photoUrl = r.photo || '';

    el.innerHTML = `
      <form data-form class="stack" autocomplete="off">
        <section class="card">
          <label class="field"><span>Nom de la recette *</span><input name="nom" required value="${esc(r.nom)}" placeholder="ex. Gratin dauphinois"></label>
          <label class="field"><span>Description</span><textarea name="description" style="min-height:70px">${esc(r.description)}</textarea></label>
          <div class="field"><span class="field-label">Photo</span>
            <div class="photo-field">
              <div data-photo>${photo(r)}</div>
              <div class="grow stack" style="--gap:8px">
                <input class="input" name="photoUrl" placeholder="Adresse d'une image (https://…)" value="${esc(photoUrl.startsWith('data:') ? '' : photoUrl)}">
                <label class="btn small" style="align-self:flex-start">${icon('camera', 18)} Prendre / choisir une photo<input type="file" accept="image/*" data-file hidden></label>
              </div>
            </div>
          </div>
          <div class="field"><span class="field-label">Catégories</span>
            <div class="chip-select">${CATEGORIES.map(c => `<label><input type="checkbox" name="categories" data-multi="1" value="${c.id}" ${(r.categories || []).includes(c.id) ? 'checked' : ''}><span class="chip">${c.emoji} ${c.label}</span></label>`).join('')}</div>
          </div>
          <div class="row">
            <label class="field"><span>Préparation (min)</span><input name="tempsPrep" type="number" min="0" inputmode="numeric" value="${r.tempsPrep ?? ''}"></label>
            <label class="field"><span>Cuisson (min)</span><input name="tempsCuisson" type="number" min="0" inputmode="numeric" value="${r.tempsCuisson ?? ''}"></label>
          </div>
          <div class="row">
            <label class="field"><span>Portions</span><input name="portions" type="number" min="1" inputmode="numeric" value="${r.portions ?? 2}"></label>
            <label class="field"><span>Difficulté</span><select name="difficulte">${DIFFICULTES.map(d => `<option ${d === r.difficulte ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>Ingrédients</h2></div>
          <label class="field"><span>Un ingrédient par ligne</span>
            <textarea name="ingredients" rows="8" placeholder="500 g de pommes de terre&#10;200 g de poulet&#10;15 cl de crème&#10;2 gousses d'ail&#10;Sel, poivre">${esc(ingredientsToText(r.ingredients))}</textarea></label>
          <div class="hint small muted">Compris automatiquement :</div>
          <ul class="ing-preview" data-preview></ul>
        </section>

        <section class="card">
          <div class="card-head"><h2>Préparation</h2></div>
          <label class="field"><span>Une étape par ligne</span>
            <textarea name="etapes" rows="8" placeholder="Préchauffer le four à 180 °C.&#10;Éplucher les pommes de terre…">${esc((r.etapes || []).join('\n'))}</textarea></label>
        </section>

        <section class="card">
          <div class="card-head"><h2>Notes personnelles</h2></div>
          <label class="field"><span>💡 Astuces</span><textarea name="astuces" style="min-height:64px">${esc(notes.astuces || '')}</textarea></label>
          <label class="field"><span>👩‍🍳 Conseils</span><textarea name="conseils" style="min-height:64px">${esc(notes.conseils || '')}</textarea></label>
          <label class="field"><span>🔁 Variantes</span><textarea name="variantes" style="min-height:64px">${esc(notes.variantes || '')}</textarea></label>
          <label class="field"><span>Source (lien)</span><input name="source" value="${esc(r.source || '')}" placeholder="https://…"></label>
        </section>

        <div class="btn-row end">
          <button type="button" class="btn ghost" data-cancel>Annuler</button>
          <button type="submit" class="btn primary" data-save>${icon('check', 18)} Enregistrer</button>
        </div>
      </form>`;

    const form = el.querySelector('[data-form]');
    const preview = el.querySelector('[data-preview]');
    const drawPreview = () => {
      const items = parseIngredientsText(form.ingredients.value);
      preview.innerHTML = items.slice(0, 40).map(i => `<li>${i.q !== null ? `<b>${esc(formatIngredient({ ...i, n: '' }).trim())}</b> ` : ''}${esc(i.n)}</li>`).join('');
    };
    form.ingredients.oninput = drawPreview;
    drawPreview();

    form.photoUrl.onchange = () => {
      photoUrl = form.photoUrl.value.trim();
      el.querySelector('[data-photo]').innerHTML = photo({ ...r, photo: photoUrl });
    };
    el.querySelector('[data-file]').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!isConfigured() || !navigator.onLine) {
        toast('Connexion à Google Sheets nécessaire pour enregistrer une photo (Réglages).', { type: 'error' });
        return;
      }
      const label = e.target.closest('label');
      setBusy(label, true);
      try {
        const dataUrl = await resizeImage(file, 1200, 0.8);
        el.querySelector('[data-photo]').innerHTML = photo({ ...r, photo: dataUrl });
        photoUrl = await uploadPhoto(dataUrl, form.nom.value || 'recette');
        form.photoUrl.value = photoUrl;
        toast('Photo enregistrée dans Google Drive');
      } catch (err) {
        toast('Envoi de la photo impossible : ' + err.message, { type: 'error' });
      }
      setBusy(label, false);
    };
    el.querySelector('[data-cancel]').onclick = () => history.back();

    form.onsubmit = async e => {
      e.preventDefault();
      const d = formData(form);
      if (!d.nom.trim()) { toast('Le nom est obligatoire', { type: 'error' }); return; }
      const row = {
        ...r,
        nom: d.nom.trim(),
        description: d.description.trim(),
        categories: d.categories || [],
        photo: photoUrl.startsWith('data:') ? '' : photoUrl,
        tempsPrep: num(d.tempsPrep),
        tempsCuisson: num(d.tempsCuisson),
        portions: num(d.portions) || 1,
        difficulte: d.difficulte,
        ingredients: parseIngredientsText(d.ingredients),
        etapes: d.etapes.split(/\n+/).map(s => s.trim()).filter(Boolean),
        notes: { astuces: d.astuces.trim(), conseils: d.conseils.trim(), variantes: d.variantes.trim() },
        source: d.source.trim(),
        creeLe: r.creeLe || new Date().toISOString()
      };
      const saved = await store.put('recettes', row);
      detailState.delete(saved.id);
      toast('Recette enregistrée ✓');
      location.replace(`#/recette/${encodeURIComponent(saved.id)}`);
    };
  }
};

// =====================================================================
// IMPORT (URL ou texte)
// =====================================================================
export const importer = {
  nav: 'recettes',
  back: '#/recettes',
  title: 'Importer une recette',
  live: false,
  render(el, { query }) {
    let mode = query.mode === 'texte' || query.text ? 'texte' : 'url';
    el.innerHTML = `
      <div class="seg" style="margin:6px 0 16px" data-seg>
        <button data-mode="url">${icon('link', 18)} Depuis un site</button>
        <button data-mode="texte">${icon('text', 18)} Coller un texte</button>
      </div>
      <section class="card" data-pane="url">
        <p class="muted small">Copiez l'adresse d'une recette sur <b>Marmiton</b>, <b>750g</b>, <b>Cuisine AZ</b>, <b>Journal des Femmes</b>, <b>Chefclub</b> ou la plupart des sites de cuisine.</p>
        <form class="stack" data-url-form>
          <input class="input" type="url" name="url" placeholder="https://www.marmiton.org/recettes/…" value="${esc(query.url || '')}" required>
          <button class="btn primary block" type="submit">${icon('download', 18)} Importer</button>
        </form>
        ${!isConfigured() ? '<p class="small" style="color:var(--warn);margin-top:12px">⚠️ L\'import depuis un site passe par votre Google Sheets : connectez-le d\'abord dans Réglages. L\'import par texte fonctionne sans.</p>' : ''}
        <p class="tiny muted" style="margin-top:12px">Astuce Android : depuis la page de la recette, touchez « Partager » puis « Cuisine ».</p>
      </section>
      <section class="card" data-pane="texte">
        <p class="muted small">Collez une recette (titre, ingrédients, préparation). L'application reconnaît les quantités et les étapes.</p>
        <form class="stack" data-text-form>
          <textarea class="input" name="text" rows="12" style="min-height:240px" placeholder="Gratin dauphinois&#10;Pour 6 personnes&#10;&#10;Ingrédients&#10;1,5 kg de pommes de terre&#10;50 cl de lait&#10;…&#10;&#10;Préparation&#10;1. Préchauffer le four…">${esc(query.text || '')}</textarea>
          <button class="btn primary block" type="submit">${icon('sparkle', 18)} Analyser le texte</button>
        </form>
      </section>`;

    const setMode = m => {
      mode = m;
      el.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
      el.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== m; });
    };
    setMode(mode);
    el.querySelector('[data-seg]').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); };

    const goEdit = draft => {
      setDraft(draft);
      location.hash = '#/nouvelle-recette?draft=1';
    };

    const urlForm = el.querySelector('[data-url-form]');
    urlForm.onsubmit = async e => {
      e.preventDefault();
      const url = urlForm.url.value.trim();
      const btn = urlForm.querySelector('button');
      const existing = store.find('recettes', r => r.source === url);
      if (existing && !(await confirmBox(`« ${existing.nom} » a déjà été importée depuis cette adresse. L'importer à nouveau ?`, { ok: 'Importer quand même' }))) return;
      setBusy(btn, true);
      try {
        const data = await importFromUrl(url);
        const draft = fromImported(data);
        if (!draft.ingredients.length && !draft.etapes.length) {
          toast('Recette non reconnue sur cette page. Copiez son texte et utilisez « Coller un texte ».', { type: 'error', duration: 6000 });
          setMode('texte');
        } else {
          toast(`Recette trouvée : ${draft.ingredients.length} ingrédients, ${draft.etapes.length} étapes`);
          goEdit(draft);
        }
      } catch (err) {
        toast(err.message, { type: 'error', duration: 6000 });
      }
      setBusy(btn, false);
    };

    el.querySelector('[data-text-form]').onsubmit = e => {
      e.preventDefault();
      const text = e.target.text.value;
      if (!text.trim()) return;
      const draft = parseRecipeText(text);
      if (!draft.nom) draft.nom = 'Nouvelle recette';
      goEdit(draft);
    };

    if (query.url && isConfigured()) setTimeout(() => urlForm.requestSubmit(), 200);
  }
};

