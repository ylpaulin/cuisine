// Produit scanné : fiche Open Food Facts + ajout au stock, à la liste ou à une recette

import { store } from '../db.js';
import { ZONES } from '../schema.js';
import { esc, icon, toast, openSheet, formData, num, isoDate } from '../utils.js';
import { pickRecipe, setBusy } from '../ui.js';
import { getProduct, nutriscoreBadge } from '../off.js';
import { lookup } from '../nutrition.js';
import { parseQtyUnit, UNIT_CHOICES, unitLabel, norm } from '../units.js';
import { addToList, zoneForRayon } from '../shopping.js';

const CAT_RAYON = [
  [/frozen/, 'surgeles'], [/cheeses|yogurts|milks|dairies|butters|eggs|creams/, 'cremerie'],
  [/seafood|fishes/, 'poissonnerie'], [/meats|poultr|hams|sausages/, 'boucherie'],
  [/beverages|waters|juices|sodas/, 'boissons'], [/breads|viennoiseries/, 'boulangerie'],
  [/chocolates|biscuits|sweet|confectioneries|jams|breakfast-cereals/, 'epicerie-sucree'],
  [/fresh-vegetables|fresh-fruits/, 'fruits-legumes']
];

export function rayonForProduct(p) {
  const tags = (p.categories || []).join(' ');
  for (const [re, r] of CAT_RAYON) if (re.test(tags)) return r;
  const r = lookup(p.nom).rayon;
  return r === 'autres' ? 'epicerie-salee' : r;
}

const nutriRows = n => [['Énergie', n.kcal, 'kcal'], ['Protéines', n.proteines, 'g'], ['Glucides', n.glucides, 'g'], ['Lipides', n.lipides, 'g'], ['Fibres', n.fibres, 'g'], ['Sel', n.sel, 'g']]
  .map(([l, v, u]) => `<tr><td>${l}</td><td>${v === null || v === undefined ? '–' : String(v).replace('.', ',') + ' ' + u}</td></tr>`).join('');

/** Après un scan : cherche le produit puis affiche la fiche */
export async function handleScannedCode(code, { prefer = 'stock' } = {}) {
  toast('Recherche du produit ' + code + '…', { duration: 1500 });
  let p = null;
  try { p = await getProduct(code); } catch (e) { toast(e.message, { type: 'error' }); }
  if (!p) {
    p = { code, nom: '', marque: '', photo: '', nutriscore: '', quantite: '', nutrition: {}, allergenes: '', categories: [], unknown: true };
  }
  showProduct(p, { prefer });
}

export function showProduct(p, { prefer = 'stock' } = {}) {
  const inStock = store.all('stock').filter(s => s.codeBarres && s.codeBarres === p.code);
  const n = p.nutrition || {};
  openSheet({
    title: p.unknown ? 'Produit inconnu' : 'Produit scanné',
    body: `
      ${p.unknown ? `<p class="small muted">Le code ${esc(p.code)} n'est pas (encore) dans Open Food Facts. Donnez-lui un nom :</p>
        <label class="field"><span>Nom du produit</span><input name="nom" data-name placeholder="ex. Yaourt nature"></label>` : `
      <div class="product-head">
        ${p.photo ? `<img src="${esc(p.photo)}" alt="">` : '<div class="noimg">🥫</div>'}
        <div class="grow">
          <h3>${esc(p.nom)}</h3>
          <p class="small muted" style="margin:2px 0 6px">${esc(p.marque)}${p.quantite ? ' · ' + esc(p.quantite) : ''}</p>
          ${nutriscoreBadge(p.nutriscore)}
        </div>
      </div>
      <details class="box"><summary>Valeurs pour 100 g${p.allergenes ? ' · allergènes' : ''}</summary>
        <table class="nutri-table" style="margin-top:8px"><tbody>${nutriRows(n)}</tbody></table>
        ${p.allergenes ? `<p class="small" style="margin-top:8px"><b>Allergènes :</b> ${esc(p.allergenes)}</p>` : ''}
      </details>`}
      ${inStock.length ? `<p class="small" style="margin-top:12px">📦 Déjà en stock : ${inStock.map(s => esc(s.quantite + ' ' + (s.unite || '') + ' (' + (ZONES.find(z => z.id === s.zone)?.label || '') + ')')).join(', ')}</p>` : ''}
      <ul class="menu-list" style="margin-top:12px">
        <li><button data-act="stock" ${prefer === 'stock' ? 'style="background:var(--primary-soft)"' : ''}>${icon('fridge')} Ajouter au stock</button></li>
        <li><button data-act="courses" ${prefer === 'courses' ? 'style="background:var(--primary-soft)"' : ''}>${icon('cart')} Ajouter à la liste de courses</button></li>
        <li><button data-act="recette">${icon('book')} Ajouter à une recette</button></li>
      </ul>`,
    onMount: ({ el, close }) => {
      el.querySelector('.menu-list').onclick = async e => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (p.unknown) {
          const name = el.querySelector('[data-name]').value.trim();
          if (!name) { toast('Indiquez le nom du produit', { type: 'error' }); return; }
          p.nom = name;
        }
        close();
        if (b.dataset.act === 'stock') addToStockDialog(p);
        if (b.dataset.act === 'courses') {
          await addToList([{ n: p.nom, q: 1, u: '', rayon: rayonForProduct(p) }], 'scan');
          toast(`« ${p.nom} » ajouté à la liste`);
        }
        if (b.dataset.act === 'recette') addToRecipeDialog(p);
      };
    }
  });
}

export function addToStockDialog(p, existing = null) {
  const rayon = rayonForProduct(p);
  const qu = existing ? { q: existing.quantite, u: existing.unite } : (p.quantite ? parseQtyUnit(p.quantite) : { q: 1, u: '' });
  const q = qu.q ?? 1, u = qu.u ?? '';
  const zone = existing?.zone || zoneForRayon(rayon, p.nom);
  openSheet({
    title: existing ? 'Modifier le produit' : 'Ajouter au stock',
    body: `<form data-f>
      <label class="field"><span>Produit</span><input name="nom" value="${esc(existing?.nom || p.nom)}"></label>
      <div class="field"><span class="field-label">Rangement</span>
        <div class="seg" data-zone>${ZONES.map(z => `<button type="button" data-z="${z.id}" class="${z.id === zone ? 'active' : ''}">${z.emoji} ${z.label}</button>`).join('')}</div>
        <input type="hidden" name="zone" value="${zone}">
      </div>
      <div class="row">
        <label class="field"><span>Quantité</span><input name="quantite" inputmode="decimal" value="${q}"></label>
        <label class="field"><span>Unité</span><select name="unite">${UNIT_CHOICES.map(x => `<option value="${x}" ${x === u ? 'selected' : ''}>${x ? unitLabel(x, 2) : 'pièce(s)'}</option>`).join('')}</select></label>
      </div>
      <div class="row">
        <label class="field"><span>Date limite (facultatif)</span><input type="date" name="dlc" value="${esc(existing?.dlc || '')}"></label>
        <label class="field"><span>Prix (€, facultatif)</span><input name="prix" inputmode="decimal" value="${existing?.prix ?? ''}"></label>
      </div>
    </form>`,
    footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>${existing ? 'Enregistrer' : 'Ajouter'}</button>`,
    onMount: ({ el, close }) => {
      const form = el.querySelector('[data-f]');
      el.querySelector('[data-zone]').onclick = e => {
        const b = e.target.closest('[data-z]');
        if (!b) return;
        form.zone.value = b.dataset.z;
        el.querySelectorAll('[data-z]').forEach(x => x.classList.toggle('active', x === b));
      };
      el.querySelector('[data-ok]').onclick = async () => {
        const d = formData(form);
        await store.put('stock', {
          ...(existing || {}),
          nom: d.nom.trim() || p.nom, zone: d.zone, quantite: num(d.quantite), unite: d.unite,
          ajouteLe: existing?.ajouteLe || isoDate(), dlc: d.dlc, prix: num(d.prix),
          codeBarres: existing?.codeBarres ?? p.code ?? '', marque: existing?.marque ?? p.marque ?? '',
          photo: existing?.photo ?? p.photo ?? '', nutriscore: existing?.nutriscore ?? p.nutriscore ?? '',
          nutrition: existing?.nutrition ?? (p.nutrition && p.nutrition.kcal !== undefined ? p.nutrition : null),
          allergenes: existing?.allergenes ?? p.allergenes ?? ''
        });
        close();
        toast(existing ? 'Produit modifié' : `« ${d.nom} » ajouté au stock`);
      };
    }
  });
}

async function addToRecipeDialog(p) {
  const pick = await pickRecipe({ title: 'Ajouter à quelle recette ?', allowFree: false });
  if (!pick || !pick.recette) return;
  const r = pick.recette;
  const qu = p.quantite ? parseQtyUnit(p.quantite) : { q: 100, u: 'g' };
  openSheet({
    title: 'Ajouter à « ' + r.nom + ' »',
    body: `<form data-f>
      <label class="field"><span>Nom dans la recette</span><input name="nom" value="${esc(p.nom)}"></label>
      <div class="row">
        <label class="field"><span>Quantité</span><input name="q" inputmode="decimal" value="${qu.q ?? ''}"></label>
        <label class="field"><span>Unité</span><select name="u">${UNIT_CHOICES.map(x => `<option value="${x}" ${x === (qu.u || '') ? 'selected' : ''}>${x ? unitLabel(x, 2) : 'pièce(s)'}</option>`).join('')}</select></label>
      </div>
      <p class="small muted">Les valeurs nutritionnelles du produit seront utilisées pour le calcul de la recette.</p>
    </form>`,
    footer: `<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>Ajouter</button>`,
    onMount: ({ el, close }) => {
      el.querySelector('[data-ok]').onclick = async e => {
        setBusy(e.target, true);
        const d = formData(el.querySelector('[data-f]'));
        const name = d.nom.trim() || p.nom;
        const fresh = store.get('recettes', r.id) || r;
        await store.put('recettes', { ...fresh, ingredients: [...(fresh.ingredients || []), { q: num(d.q), u: d.u, n: name }] });
        if (p.nutrition && p.nutrition.kcal !== null && p.nutrition.kcal !== undefined) {
          const ref = store.all('ingredients').find(i => norm(i.nom) === norm(name)) || {};
          await store.put('ingredients', {
            ...ref, nom: name, rayon: ref.rayon || rayonForProduct(p),
            kcal: p.nutrition.kcal, proteines: p.nutrition.proteines, glucides: p.nutrition.glucides,
            lipides: p.nutrition.lipides, fibres: p.nutrition.fibres, sel: p.nutrition.sel,
            poidsUnite: ref.poidsUnite ?? null, densite: ref.densite ?? null,
            codeBarres: p.code || '', marque: p.marque || '', source: 'openfoodfacts'
          });
        }
        close();
        toast(`Ajouté à « ${r.nom} »`, { action: 'Voir', onAction: () => { location.hash = '#/recette/' + encodeURIComponent(r.id); } });
      };
    }
  });
}

