// Référentiel aliments (base intégrée + onglet "Ingrédients" personnalisé),
// conversion en grammes et calcul nutritionnel des recettes.

import { ALIMENTS, RAYONS, RAYON_MOTS } from './data/aliments.js';
import { norm, UNITS } from './units.js';
import { store } from './db.js';

const KEYS = ['kcal', 'proteines', 'glucides', 'lipides', 'fibres', 'sel'];

// Index de la base intégrée : chaque nom/alias -> aliment
const BASE_INDEX = ALIMENTS.flatMap(a => [a.k, ...(a.a || [])].map(name => {
  const key = norm(name);
  return { key, words: key.split(' '), a };
})).sort((x, y) => y.words.length - x.words.length || y.key.length - x.key.length);

const EXACT = new Map(BASE_INDEX.map(e => [e.key, e.a]));

function bestMatch(index, key) {
  if (!key) return null;
  const words = new Set(key.split(' '));
  for (const e of index) {
    if (e.words.every(w => words.has(w))) return e;
  }
  return null;
}

function baseFor(key) {
  if (EXACT.has(key)) return EXACT.get(key);
  const m = bestMatch(BASE_INDEX, key);
  return m ? m.a : null;
}

function userRefFor(key) {
  const refs = store.all('ingredients');
  let r = refs.find(i => norm(i.nom) === key);
  if (r) return r;
  const idx = refs.map(i => { const k = norm(i.nom); return { key: k, words: k.split(' '), a: i }; })
    .filter(e => e.key)
    .sort((x, y) => y.words.length - x.words.length);
  const m = bestMatch(idx, key);
  return m ? m.a : null;
}

/** Clé canonique d'un produit (sert à rapprocher recette, stock et courses) */
export function canonicalKey(name) {
  const key = norm(name);
  const b = baseFor(key);
  return b ? 'base:' + norm(b.k) : key;
}

/**
 * Infos sur un ingrédient : rayon, valeurs pour 100 g, poids d'une pièce, densité...
 * L'onglet "Ingrédients" (personnalisé) est prioritaire sur la base intégrée.
 */
export function lookup(name) {
  const key = norm(name);
  const base = baseFor(key);
  const user = userRefFor(key);
  const info = {
    key,
    canon: base ? 'base:' + norm(base.k) : key,
    rayon: '', per100: null, pu: null, d: null, staple: false, source: null, ref: user || null
  };
  if (base) {
    info.rayon = base.r;
    info.per100 = Object.fromEntries(KEYS.map((k, i) => [k, base.n[i]]));
    info.pu = base.pu || null;
    info.d = base.d || null;
    info.staple = !!base.s;
    info.source = 'base';
  }
  if (user) {
    if (user.rayon) info.rayon = user.rayon;
    if (KEYS.some(k => user[k] !== null && user[k] !== undefined)) {
      info.per100 = { ...(info.per100 || {}) };
      KEYS.forEach(k => { if (user[k] !== null && user[k] !== undefined) info.per100[k] = user[k]; });
      info.source = user.source || 'perso';
    }
    if (user.poidsUnite) info.pu = user.poidsUnite;
    if (user.densite) info.d = user.densite;
  }
  if (!info.rayon) info.rayon = guessRayon(key);
  return info;
}

export function guessRayon(name) {
  const k = ' ' + norm(name) + ' ';
  for (const [re, r] of RAYON_MOTS) if (re.test(k)) return r;
  return 'autres';
}

export const rayonInfo = id => RAYONS.find(r => r.id === id) || RAYONS[RAYONS.length - 1];

/** Convertit une quantité en grammes (null si impossible) */
export function toGrams(q, u, info) {
  if (q === null || q === undefined) return null;
  u = u || '';
  const U = UNITS[u];
  if (!U) return null;
  if (U.dim === 'm') return q * U.f;
  if (U.dim === 'v') return q * U.f * (info?.d || 1);
  if (U.ml) return q * U.ml * (info?.d || 1);
  if (U.dim === 'c') return info?.pu ? q * info.pu : null;
  if (['gousse', 'tranche', 'sachet', 'pot', 'noix', 'carre', 'boite', 'barquette', 'paquet', 'bocal'].includes(u) && info?.pu) return q * info.pu;
  return U.g ? q * U.g : null;
}

const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));

/**
 * Valeurs nutritionnelles d'une recette.
 * Retourne { total, parPortion, manquants: [noms], couverture: 0..1 }
 */
export function recipeNutrition(recipe, portions) {
  const basePortions = recipe.portions || 1;
  const factor = portions ? portions / basePortions : 1;
  const total = zero();
  const manquants = [];
  let counted = 0, considered = 0;
  for (const ing of recipe.ingredients || []) {
    const info = lookup(ing.n);
    if (ing.q === null || ing.q === undefined) continue; // "sel, poivre", "persil"... : négligeable
    considered++;
    const g = toGrams(ing.q * factor, ing.u, info);
    if (g === null || !info.per100) { manquants.push(ing.n); continue; }
    counted++;
    KEYS.forEach(k => { total[k] += (info.per100[k] || 0) * g / 100; });
  }
  const n = portions || basePortions;
  const parPortion = Object.fromEntries(KEYS.map(k => [k, total[k] / n]));
  return { total, parPortion, manquants, couverture: considered ? counted / considered : 0, portions: n };
}

/** Répartition énergétique protéines / glucides / lipides (en %) */
export function macroSplit(n) {
  const p = (n.proteines || 0) * 4, g = (n.glucides || 0) * 4, l = (n.lipides || 0) * 9;
  const t = p + g + l;
  if (!t) return { p: 0, g: 0, l: 0 };
  return { p: Math.round(p / t * 100), g: Math.round(g / t * 100), l: 100 - Math.round(p / t * 100) - Math.round(g / t * 100) };
}

/** Graphique en anneau (SVG) de la répartition */
export function donutSVG(split, size = 120) {
  const r = 15.915, c = 100;
  const parts = [
    { v: split.p, cls: 'm-prot' },
    { v: split.g, cls: 'm-gluc' },
    { v: split.l, cls: 'm-lip' }
  ];
  let offset = 25;
  const arcs = parts.map(p => {
    const s = `<circle class="${p.cls}" cx="21" cy="21" r="${r}" fill="none" stroke-width="5.5" stroke-dasharray="${p.v} ${c - p.v}" stroke-dashoffset="${offset}"/>`;
    offset -= p.v;
    return s;
  }).join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 42 42" class="donut" role="img" aria-label="Répartition protéines ${split.p} %, glucides ${split.g} %, lipides ${split.l} %">
    <circle cx="21" cy="21" r="${r}" fill="none" class="donut-bg" stroke-width="5.5"/>${arcs}</svg>`;
}

export { KEYS as NUTRI_KEYS };
