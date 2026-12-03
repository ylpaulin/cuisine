// Analyse d'une recette collée en texte libre, et mise en forme d'une recette importée d'un site.

import { parseIngredientLine, parseIngredientsText } from './units.js';
import { settings } from './db.js';

const H_ING = /^(?:les\s+)?(?:ingr[ée]dients?|il (?:vous )?faut|liste des ingr[ée]dients?)\b/i;
const H_STEP = /^(?:la\s+)?(?:pr[ée]paration|[ée]tapes?|instructions?|m[ée]thode|d[ée]roul[ée]|r[ée]alisation|recette)\b/i;
const H_NOTE = /^(?:astuces?|conseils?|notes?|variantes?|le petit plus)\b/i;

/** "1 h 30", "1h30", "45 min", "PT20M" -> minutes */
export function parseDuration(s) {
  s = String(s || '').toLowerCase();
  let m = s.match(/(\d+)\s*h(?:eures?)?\s*(\d+)?/);
  if (m) return (+m[1]) * 60 + (+m[2] || 0);
  m = s.match(/(\d+)\s*(?:min|mn|minutes?)/);
  if (m) return +m[1];
  return null;
}

/** Devine les catégories à partir d'un texte (catégorie du site, titre...) */
export function guessCategories(text) {
  const t = String(text || '').toLowerCase();
  const out = new Set();
  if (/entr[ée]e|soupe|velout[ée]|salade/.test(t)) out.add('entree');
  if (/plat|principal|gratin|curry|lasagne|r[ôo]ti|blanquette|bourguignon|risotto|quiche|tarte sal|pizza/.test(t)) out.add('plat');
  if (/dessert|g[âa]teau|cake sucr|tarte aux|mousse|cr[èe]me br|cookie|muffin|tiramisu|crumble|clafoutis|brownie|fondant/.test(t)) out.add('dessert');
  if (/petit[- ]d[ée]j|brunch|pancake|cr[êe]pe|granola|porridge/.test(t)) out.add('petit-dejeuner');
  if (/ap[ée]ritif|ap[ée]ro|amuse|tapas|verrine|toast/.test(t)) out.add('aperitif');
  if (/v[ée]g[ée]tar|vegan|v[ée]gan/.test(t)) out.add('vegetarien');
  if (/asiat|indien|italien|mexic|japon|chinois|tha[iï]|libanais|marocain|espagnol|grec|curry|tajine|sushi|wok|bo bun|chili/.test(t)) out.add('monde');
  if (/batch/.test(t)) out.add('batch');
  if (!out.size) out.add('plat');
  return [...out];
}

/** Ligne de titre de section ? Renvoie le reste de la ligne (chaîne, éventuellement vide) ou false */
function isHeading(re, line) {
  if (line.length > 50) return false;
  const m = line.match(re);
  if (!m) return false;
  const rest = line.slice(m[0].length).replace(/^[\s:]+/, '').trim();
  if (rest === '' || /^(?:pour|\()/i.test(rest)) return rest || '';
  return false;
}

function cleanStep(s) {
  return s.replace(/^\s*(?:[ée]tape\s*\d+\s*[:.)-]?|\d+\s*[.)\-–:]|[•·*\-–—])\s*/i, '').trim();
}

function looksLikeIngredient(line) {
  if (line.length > 90) return false;
  if (/^[\s•·*\-–—]*(\d|[½¼¾⅓⅔])/.test(line)) return true;
  if (/^[\s•·*\-–—]/.test(line) && line.split(' ').length <= 8) return true;
  return false;
}

/** Texte libre -> brouillon de recette */
export function parseRecipeText(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.trim());
  const r = {
    nom: '', description: '', portions: null, tempsPrep: null, tempsCuisson: null, difficulte: '',
    ingredients: [], etapes: [], notes: { astuces: '', conseils: '', variantes: '' }
  };
  let section = null;
  const ingLines = [], stepLines = [], noteLines = [], freeLines = [];

  for (const raw of lines) {
    if (!raw) continue;
    const line = raw.replace(/\s+/g, ' ');
    // Méta-informations
    const meta = line.toLowerCase();
    const mPers = meta.match(/^(?:pour\s*)?(\d+)\s*(?:personnes?|pers\.?|parts?|portions?|couverts?)\b|^(?:pour|portions?|personnes?|nombre de parts?)\s*:?\s*(\d+)/);
    if (mPers && line.length < 40) { r.portions = +(mPers[1] || mPers[2]); continue; }
    if (/^(?:temps de )?pr[ée]paration\s*:?\s*\d/.test(meta)) { r.tempsPrep = parseDuration(meta); continue; }
    if (/^(?:temps de )?cuisson\s*:?\s*\d/.test(meta)) { r.tempsCuisson = parseDuration(meta); continue; }
    if (/^(?:temps )?(?:total|repos)\s*:?\s*\d/.test(meta)) continue;
    if (/^difficult[ée]\s*:?/.test(meta)) {
      const d = meta.match(/tr[eè]s facile|facile|moyen|difficile/);
      if (d) r.difficulte = { 'tres facile': 'Très facile', 'très facile': 'Très facile', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' }[d[0]] || '';
      continue;
    }
    // Titres de section ("Ingrédients :", "Ingrédients (pour 4 personnes)", "Préparation")
    const head = isHeading(H_ING, line);
    if (head !== false) {
      section = 'ing';
      const p = head.match(/(\d+)/);
      if (p) r.portions = +p[1];
      continue;
    }
    if (isHeading(H_STEP, line) !== false && !/\d/.test(line)) { section = 'step'; continue; }
    if (line.length < 40 && H_NOTE.test(line)) {
      section = 'note';
      const rest = line.replace(H_NOTE, '').replace(/^\s*:\s*/, '');
      if (rest) noteLines.push(rest);
      continue;
    }
    if (!r.nom && !section) { r.nom = line.replace(/^#+\s*/, ''); continue; }

    if (section === 'ing') ingLines.push(line);
    else if (section === 'step') stepLines.push(line);
    else if (section === 'note') noteLines.push(line);
    else freeLines.push(line);
  }

  // Pas de sections : on devine ligne par ligne
  if (!ingLines.length && !stepLines.length) {
    for (const l of freeLines) {
      if (looksLikeIngredient(l)) ingLines.push(l);
      else if (l.length > 25) stepLines.push(l);
      else if (!r.description && !stepLines.length) r.description = l;
      else stepLines.push(l);
    }
  } else if (freeLines.length) {
    r.description = freeLines.join(' ');
  }

  r.ingredients = parseIngredientsText(ingLines.join('\n'));
  r.etapes = stepLines.map(cleanStep).filter(Boolean);
  r.notes.astuces = noteLines.join('\n');
  r.categories = guessCategories(r.nom + ' ' + r.description);
  r.portions = r.portions || settings.portionsDefaut || 2;
  r.difficulte = r.difficulte || 'Facile';
  return r;
}

/** Recette renvoyée par le serveur (import URL) -> brouillon */
export function fromImported(x) {
  return {
    nom: x.nom || '',
    description: x.description || '',
    photo: x.photo || x.image || '',
    portions: Number(x.portions) || settings.portionsDefaut || 2,
    tempsPrep: Number(x.tempsPrep) || null,
    tempsCuisson: Number(x.tempsCuisson) || null,
    difficulte: 'Facile',
    ingredients: (x.ingredients || []).map(parseIngredientLine).filter(Boolean),
    etapes: (x.etapes || []).map(cleanStep).filter(Boolean),
    notes: { astuces: '', conseils: '', variantes: '' },
    categories: guessCategories([x.categorie, x.cuisine, x.nom].join(' ')),
    source: x.source || ''
  };
}
