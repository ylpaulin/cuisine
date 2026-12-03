// Fiche "Ingrédient" : valeurs nutritionnelles pour 100 g, rayon, poids d'une pièce.
// Recherche possible dans Open Food Facts. Enregistré dans l'onglet "Ingrédients".

import { store } from '../db.js';
import { RAYONS } from '../data/aliments.js';
import { lookup } from '../nutrition.js';
import { searchProducts, nutriscoreBadge } from '../off.js';
import { esc, icon, openSheet, toast, num, formData } from '../utils.js';
import { norm } from '../units.js';
import { setBusy } from '../ui.js';

const FIELDS = [
  ['kcal', 'Énergie (kcal)'], ['proteines', 'Protéines (g)'], ['glucides', 'Glucides (g)'],
  ['lipides', 'Lipides (g)'], ['fibres', 'Fibres (g)'], ['sel', 'Sel (g)']
];

export function editIngredientRef(name, { onSaved } = {}) {
  const info = lookup(name);
  const existing = store.all('ingredients').find(i => norm(i.nom) === norm(name));
  const v = existing || {};
  const per = info.per100 || {};
  const val = k => v[k] ?? (per[k] !== undefined ? Math.round(per[k] * 10) / 10 : '');

  openSheet({
    title: 'Ingrédient : ' + name,
    wide: true,
    body: `
      <p class="small muted">Valeurs <b>pour 100 g</b>. ${info.source === 'base' && !existing ? 'Pré-remplies avec la base intégrée (valeurs indicatives).' : ''}</p>
      <form data-form>
        <input type="hidden" name="codeBarres" value="${esc(v.codeBarres || '')}">
        <input type="hidden" name="marque" value="${esc(v.marque || '')}">
        <input type="hidden" name="source" value="${esc(v.source || 'perso')}">
        <div class="grid-3" style="grid-template-columns:repeat(3,1fr);gap:10px">
          ${FIELDS.map(([k, l]) => `<label class="field"><span>${l}</span><input name="${k}" inputmode="decimal" value="${esc(val(k))}"></label>`).join('')}
        </div>
        <div class="row">
          <label class="field"><span>Poids d'une pièce (g)</span><input name="poidsUnite" inputmode="decimal" value="${esc(v.poidsUnite ?? info.pu ?? '')}" placeholder="ex. 55 pour un œuf"></label>
          <label class="field"><span>Rayon</span><select name="rayon">${RAYONS.map(r => `<option value="${r.id}" ${r.id === (v.rayon || info.rayon) ? 'selected' : ''}>${r.emoji} ${r.label}</option>`).join('')}</select></label>
        </div>
      </form>
      <div class="divider"></div>
      <div class="field-label">Chercher dans Open Food Facts</div>
      <form class="inline-form" data-search><input name="q" value="${esc(name)}"><button class="btn" type="submit">${icon('search', 18)}</button></form>
      <div class="pick-list" data-results></div>`,
    footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-save>Enregistrer</button>`,
    onMount: ({ el, close }) => {
      const form = el.querySelector('[data-form]');
      const results = el.querySelector('[data-results]');
      let found = [];
      el.querySelector('[data-search]').onsubmit = async e => {
        e.preventDefault();
        const btn = e.target.querySelector('button');
        setBusy(btn, true);
        results.innerHTML = '<p class="muted small">Recherche…</p>';
        try {
          found = await searchProducts(e.target.q.value);
          results.innerHTML = found.length ? found.map((p, i) => `
            <button type="button" data-i="${i}">
              ${p.photo ? `<img src="${esc(p.photo)}" alt="" style="width:44px;height:44px;object-fit:contain;border-radius:8px;background:#fff">` : '<span style="width:44px;text-align:center">🥫</span>'}
              <span class="grow"><b>${esc(p.nom)}</b><br><span class="tiny muted">${esc(p.marque)} · ${p.nutrition.kcal} kcal/100 g</span></span>
              ${nutriscoreBadge(p.nutriscore)}
            </button>`).join('') : '<p class="muted small">Aucun résultat avec des valeurs nutritionnelles.</p>';
        } catch (err) {
          results.innerHTML = `<p class="small" style="color:var(--danger)">${esc(err.message)}</p>`;
        }
        setBusy(btn, false);
      };
      results.onclick = e => {
        const b = e.target.closest('button[data-i]');
        if (!b) return;
        const p = found[+b.dataset.i];
        FIELDS.forEach(([k]) => { if (p.nutrition[k] !== null) form[k].value = p.nutrition[k]; });
        form.codeBarres.value = p.code;
        form.marque.value = p.marque;
        form.source.value = 'openfoodfacts';
        toast('Valeurs reprises de « ' + p.nom + ' »');
      };
      el.querySelector('[data-save]').onclick = async () => {
        const d = formData(form);
        const row = {
          ...(existing || {}), nom: existing?.nom || name, rayon: d.rayon,
          poidsUnite: num(d.poidsUnite), densite: existing?.densite ?? null,
          codeBarres: d.codeBarres, marque: d.marque, source: d.source || 'perso'
        };
        FIELDS.forEach(([k]) => { row[k] = num(d[k]); });
        await store.put('ingredients', row);
        toast('Ingrédient enregistré');
        close();
        onSaved && onSaved(row);
      };
    }
  });
}
