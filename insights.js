// Suggestions anti-gaspillage et statistiques du tableau de bord familial.

import { store } from './db.js';
import { IDEES } from './data/aliments.js';
import { lookup, canonicalKey, recipeNutrition, macroSplit } from './nutrition.js';
import { isoDate, addDays, daysBetween, parseDate } from './utils.js';
import { norm } from './units.js';

/** Produits du stock, indexés par clé canonique ; "bientôt" = DLC dans 3 jours ou moins */
function stockIndex() {
  const map = new Map();
  const today = new Date();
  for (const s of store.all('stock')) {
    const k = canonicalKey(s.nom);
    const d = parseDate(s.dlc);
    const days = d ? daysBetween(today, d) : null;
    const prev = map.get(k);
    const soon = days !== null && days <= 3;
    if (!prev || soon) map.set(k, { item: s, soon, days });
  }
  return map;
}

export function stockSuggestions() {
  const have = stockIndex();
  const recettes = [];
  for (const r of store.all('recettes')) {
    const ings = (r.ingredients || []).filter(i => !lookup(i.n).staple);
    if (!ings.length) continue;
    const matched = [], missing = [];
    let urgent = false;
    for (const i of ings) {
      const h = have.get(canonicalKey(i.n));
      if (h) { matched.push(i.n); if (h.soon) urgent = true; } else missing.push(i.n);
    }
    const score = matched.length / ings.length;
    if (matched.length && (score >= 0.4 || urgent)) recettes.push({ r, score, matched, missing, urgent });
  }
  recettes.sort((a, b) => (b.urgent - a.urgent) || (b.score - a.score));

  const idees = [];
  for (const idee of IDEES) {
    const req = idee.req.map(canonicalKey);
    if (!req.every(k => have.has(k))) continue;
    const opt = idee.opt.filter(k => have.has(canonicalKey(k)));
    const urgent = [...req, ...opt.map(canonicalKey)].some(k => have.get(k)?.soon);
    idees.push({ nom: idee.nom, avec: [...idee.req, ...opt], urgent, score: req.length + opt.length });
  }
  idees.sort((a, b) => (b.urgent - a.urgent) || (b.score - a.score));
  return { recettes: recettes.slice(0, 12), idees: idees.slice(0, 8) };
}

export function expiringSoon(days = 3) {
  const today = new Date();
  return store.all('stock')
    .filter(s => s.dlc)
    .map(s => ({ s, days: daysBetween(today, parseDate(s.dlc)) }))
    .filter(x => x.days <= days)
    .sort((a, b) => a.days - b.days);
}

const top = (map, n = 5) => [...map.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, n).map(([, v]) => v);

export function dashboardStats() {
  const today = isoDate();
  const recettes = store.all('recettes');
  const menus = store.all('menus').filter(m => m.recetteId && m.date <= today);

  // Recettes les plus utilisées (d'après les menus passés)
  const usage = new Map();
  for (const m of menus) {
    const r = store.get('recettes', m.recetteId);
    if (!r) continue;
    const u = usage.get(r.id) || { r, count: 0 };
    u.count++;
    usage.set(r.id, u);
  }

  // Nutrition moyenne des repas des 30 derniers jours
  const since = isoDate(addDays(new Date(), -30));
  const cache = new Map();
  let kcalSum = 0, nMeals = 0;
  const macro = { proteines: 0, glucides: 0, lipides: 0 };
  for (const m of menus.filter(x => x.date >= since)) {
    const r = store.get('recettes', m.recetteId);
    if (!r) continue;
    if (!cache.has(r.id)) cache.set(r.id, recipeNutrition(r));
    const n = cache.get(r.id);
    if (n.couverture < 0.5) continue;
    kcalSum += n.parPortion.kcal;
    macro.proteines += n.parPortion.proteines;
    macro.glucides += n.parPortion.glucides;
    macro.lipides += n.parPortion.lipides;
    nMeals++;
  }

  // Produits les plus achetés (listes archivées)
  const bought = new Map();
  const hist = store.all('historique');
  for (const h of hist.filter(x => x.type === 'courses')) {
    for (const it of h.details?.items || []) {
      const k = norm(it.nom);
      const b = bought.get(k) || { nom: it.nom, count: 0 };
      b.count++;
      bought.set(k, b);
    }
  }

  // Anti-gaspillage
  const consommes = hist.filter(h => h.type === 'consomme');
  const sauves = consommes.filter(h => h.details?.avantDlc === true);
  const jetes = hist.filter(h => h.type === 'jete');

  return {
    nbRecettes: recettes.length,
    nbFavoris: recettes.filter(r => r.favori).length,
    favoris: recettes.filter(r => r.favori).slice(0, 6),
    plusUtilisees: top(usage),
    plusAchetes: top(bought),
    kcalMoy: nMeals ? Math.round(kcalSum / nMeals) : null,
    nbRepasAnalyses: nMeals,
    macroMoy: nMeals ? macroSplit(macro) : null,
    sauves: sauves.length,
    jetes: jetes.length,
    economies: sauves.reduce((s, h) => s + (h.valeur || 0), 0),
    perte: jetes.reduce((s, h) => s + (h.valeur || 0), 0),
    tauxAntiGaspi: (sauves.length + jetes.length) ? Math.round(sauves.length / (sauves.length + jetes.length) * 100) : null
  };
}
