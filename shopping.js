// Logique "courses & stock" : génération de la liste depuis le menu, déduction du stock,
// fin des courses (archivage + rangement dans le stock), consommation / gaspillage.

import { store, settings } from './db.js';
import { mergeIngredients, formatQty, norm } from './units.js';
import { lookup, toGrams, canonicalKey } from './nutrition.js';
import { isoDate, addDays, parseDate, capitalize, formatShortDate } from './utils.js';

/** Ingrédients nécessaires pour les repas d'une période (portions ajustées) */
export function menuNeeds(startDate, days = 7) {
  const dates = new Set(Array.from({ length: days }, (_, i) => isoDate(addDays(startDate, i))));
  const lines = [];
  const meals = store.all('menus').filter(m => dates.has(m.date) && m.recetteId);
  for (const m of meals) {
    const r = store.get('recettes', m.recetteId);
    if (!r) continue;
    const factor = (m.portions || r.portions || 1) / (r.portions || 1);
    for (const ing of r.ingredients || []) {
      lines.push({ n: ing.n, q: ing.q !== null && ing.q !== undefined ? ing.q * factor : null, u: ing.u || '', sources: [r.nom] });
    }
  }
  return { lines, meals: meals.length };
}

/** Ingrédients d'une seule recette (pour "ajouter à la liste") */
export function recipeNeeds(recipe, portions) {
  const factor = (portions || recipe.portions || 1) / (recipe.portions || 1);
  return (recipe.ingredients || []).map(ing => ({
    n: ing.n, q: ing.q !== null && ing.q !== undefined ? ing.q * factor : null, u: ing.u || '', sources: [recipe.nom]
  }));
}

/**
 * Fusionne les besoins, retire ce qui est déjà en stock, ajoute le rayon.
 * Renvoie { items: [...], couverts: [...] }
 */
export function buildList(lines, { deduireStock = settings.deduireStock } = {}) {
  const gramsOf = i => toGrams(i.q, i.u, lookup(i.n));
  const merged = mergeIngredients(lines.filter(l => !(l.q === null && lookup(l.n).staple)), gramsOf);

  const stockMap = new Map();
  if (deduireStock) {
    for (const s of store.all('stock')) {
      const k = canonicalKey(s.nom);
      if (!stockMap.has(k)) stockMap.set(k, []);
      stockMap.get(k).push({ q: s.quantite, u: s.unite || '', n: s.nom });
    }
  }

  const items = [], couverts = [];
  for (const need of merged) {
    const info = lookup(need.n);
    let q = need.q, u = need.u;
    let note = '';
    const stocks = stockMap.get(canonicalKey(need.n));
    if (stocks && stocks.length) {
      if (q === null) { couverts.push({ ...need, note: 'en stock' }); continue; }
      const enStock = [];
      for (const s of stocks) {
        if (s.q === null || s.q === undefined) continue;
        if ((s.u || '') === (u || '')) { q -= s.q; enStock.push(formatQty(s.q, s.u)); continue; }
        const gNeed = toGrams(q, u, info), gStock = toGrams(s.q, s.u, info);
        if (gNeed !== null && gStock !== null) {
          q = gNeed - gStock; u = 'g';
          enStock.push(formatQty(s.q, s.u));
        }
      }
      if (q !== null && q <= 0.0001) { couverts.push({ ...need, note: 'stock suffisant' }); continue; }
      if (enStock.length) note = `déjà ${enStock.join(' + ')} en stock`;
    }
    items.push({ ...need, q: roundForShopping(q, u), u, rayon: info.rayon, note });
  }
  return { items, couverts };
}

/** Arrondit à une quantité qu'on peut acheter : 1 ⅓ gousse -> 2 ; 73,5 g -> 75 g */
export function roundForShopping(q, u) {
  if (q === null || q === undefined) return q;
  const metric = ['g', 'kg', 'mg', 'ml', 'cl', 'dl', 'l'].includes(u);
  if (!metric) return Math.max(1, Math.ceil(q - 0.05));
  if (u === 'g' || u === 'ml') {
    const step = q < 100 ? 5 : q < 1000 ? 10 : 50;
    return Math.ceil(q / step - 0.001) * step;
  }
  return Math.ceil(q * 10 - 0.001) / 10;
}

/** Remplace les articles générés automatiquement (non cochés) par la nouvelle liste */
export async function replaceGenerated(items, origine = 'menu') {
  const old = store.all('courses').filter(c => c.origine === origine && !c.coche);
  for (const o of old) await store.remove('courses', o.id);
  for (const it of items) {
    await store.put('courses', {
      nom: capitalize(it.n), quantite: it.q, unite: it.u || '', rayon: it.rayon || lookup(it.n).rayon,
      coche: false, origine, note: it.note || ''
    });
  }
}

/** Ajoute des articles à la liste (fusion avec un article identique non coché) */
export async function addToList(items, origine = 'manuel') {
  const current = store.all('courses').filter(c => !c.coche);
  for (const it of items) {
    const same = current.find(c => norm(c.nom) === norm(it.n) && (c.unite || '') === (it.u || ''));
    if (same && it.q !== null && same.quantite !== null) {
      await store.put('courses', { ...same, quantite: same.quantite + it.q });
    } else if (same && it.q === null) {
      continue;
    } else {
      await store.put('courses', {
        nom: capitalize(it.n), quantite: it.q ?? null, unite: it.u || '', rayon: it.rayon || lookup(it.n).rayon,
        coche: false, origine, note: it.note || ''
      });
    }
  }
}

export function zoneForRayon(rayon, name = '') {
  if (rayon === 'surgeles') return 'congel';
  if (['cremerie', 'boucherie', 'poissonnerie'].includes(rayon)) return 'frigo';
  if (rayon === 'fruits-legumes') {
    return /pomme terre|oignon|ail|echalote|banane|potiron|courge|patate|citron|orange/.test(norm(name)) ? 'placard' : 'frigo';
  }
  return 'placard';
}

/** Fin des courses : archive la liste, range les articles cochés dans le stock */
export async function finishShopping({ versStock = true } = {}) {
  const all = store.all('courses');
  const checked = all.filter(c => c.coche);
  if (!checked.length) return 0;
  await store.put('historique', {
    date: isoDate(), type: 'courses',
    libelle: `Courses du ${formatShortDate(new Date())} (${checked.length} article${checked.length > 1 ? 's' : ''})`,
    details: { items: checked.map(c => ({ nom: c.nom, quantite: c.quantite, unite: c.unite, rayon: c.rayon })) },
    valeur: null
  });
  if (versStock) {
    const stock = store.all('stock');
    for (const c of checked) {
      if (c.rayon === 'maison') continue;
      const zone = zoneForRayon(c.rayon, c.nom);
      const same = stock.find(s => norm(s.nom) === norm(c.nom) && (s.unite || '') === (c.unite || '') && s.zone === zone && !s.codeBarres);
      if (same && same.quantite !== null && c.quantite !== null) {
        await store.put('stock', { ...same, quantite: same.quantite + c.quantite, ajouteLe: isoDate() });
      } else {
        await store.put('stock', {
          nom: c.nom, zone, quantite: c.quantite ?? 1, unite: c.unite || '', ajouteLe: isoDate(), dlc: '',
          codeBarres: '', marque: '', photo: '', nutriscore: '', nutrition: null, allergenes: '', prix: null
        });
      }
    }
  }
  for (const c of checked) await store.remove('courses', c.id);
  return checked.length;
}

/** Sortie du stock : consommé ou jeté (alimente les statistiques anti-gaspillage) */
export async function stockOut(item, type) {
  const today = isoDate();
  const dlc = parseDate(item.dlc);
  const avantDlc = dlc ? today <= item.dlc : null;
  await store.put('historique', {
    date: today, type: type === 'jete' ? 'jete' : 'consomme',
    libelle: item.nom,
    details: { nom: item.nom, zone: item.zone, dlc: item.dlc || '', avantDlc, quantite: item.quantite, unite: item.unite },
    valeur: item.prix ?? settings.valeurProduit ?? 0
  });
  await store.remove('stock', item.id);
}

/** Texte de la liste, pour la partager par SMS / WhatsApp */
export function listAsText() {
  const items = store.all('courses').filter(c => !c.coche);
  return '🛒 Liste de courses\n' + items.map(c => `☐ ${c.nom}${c.quantite !== null ? ' (' + formatQty(c.quantite, c.unite) + ')' : ''}`).join('\n');
}
