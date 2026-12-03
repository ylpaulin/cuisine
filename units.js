// Quantités et unités : lecture de "500 g de pommes de terre", conversions,
// fusion des doublons (500 g + 300 g de farine = 800 g) et affichage.

// ---------- Normalisation des noms (pour comparer "Pommes de terre" et "pomme de terre") ----------
const STOP = new Set(['de', 'd', 'du', 'des', 'la', 'le', 'les', 'l', 'a', 'au', 'aux', 'en', 'et', 'un', 'une', 'pour']);

export function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(w => w && !STOP.has(w))
    .map(w => (w.length > 3 && /[sx]$/.test(w) && !/(ss|is|us|os)$/.test(w) ? w.slice(0, -1) : w))
    .join(' ');
}

// Remplace les lettres accentuées sans changer la longueur (pour la détection d'unités)
const FOLD = { à: 'a', â: 'a', ä: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', î: 'i', ï: 'i', ô: 'o', ö: 'o', û: 'u', ù: 'u', ü: 'u', ç: 'c', '’': "'" };
const fold = s => s.toLowerCase().replace(/[àâäéèêëîïôöûùüç’]/g, c => FOLD[c]);

// ---------- Unités ----------
// dim : m = masse (base g), v = volume (base ml), c = nombre de pièces, autre = unité propre
export const UNITS = {
  g: { dim: 'm', f: 1, label: 'g' },
  kg: { dim: 'm', f: 1000, label: 'kg' },
  mg: { dim: 'm', f: 0.001, label: 'mg' },
  ml: { dim: 'v', f: 1, label: 'ml' },
  cl: { dim: 'v', f: 10, label: 'cl' },
  dl: { dim: 'v', f: 100, label: 'dl' },
  l: { dim: 'v', f: 1000, label: 'l' },
  cs: { dim: 'cs', label: 'c. à s.', ml: 15 },
  cc: { dim: 'cc', label: 'c. à c.', ml: 5 },
  verre: { dim: 'verre', label: 'verre', pl: 'verres', ml: 200 },
  tasse: { dim: 'tasse', label: 'tasse', pl: 'tasses', ml: 250 },
  pincee: { dim: 'pincee', label: 'pincée', pl: 'pincées', g: 0.5 },
  gousse: { dim: 'gousse', label: 'gousse', pl: 'gousses', g: 5 },
  tranche: { dim: 'tranche', label: 'tranche', pl: 'tranches', g: 30 },
  sachet: { dim: 'sachet', label: 'sachet', pl: 'sachets', g: 10 },
  boite: { dim: 'boite', label: 'boîte', pl: 'boîtes', g: 400 },
  pot: { dim: 'pot', label: 'pot', pl: 'pots', g: 125 },
  botte: { dim: 'botte', label: 'botte', pl: 'bottes', g: 100 },
  brin: { dim: 'brin', label: 'brin', pl: 'brins', g: 1 },
  feuille: { dim: 'feuille', label: 'feuille', pl: 'feuilles', g: 0.5 },
  noix: { dim: 'noix', label: 'noix', pl: 'noix', g: 10 },
  poignee: { dim: 'poignee', label: 'poignée', pl: 'poignées', g: 30 },
  bouquet: { dim: 'bouquet', label: 'bouquet', pl: 'bouquets', g: 30 },
  carre: { dim: 'carre', label: 'carré', pl: 'carrés', g: 5 },
  barquette: { dim: 'barquette', label: 'barquette', pl: 'barquettes', g: 250 },
  paquet: { dim: 'paquet', label: 'paquet', pl: 'paquets', g: 250 },
  bocal: { dim: 'bocal', label: 'bocal', pl: 'bocaux', g: 350 },
  '': { dim: 'c', f: 1, label: '' }
};

// Unités proposées dans les formulaires
export const UNIT_CHOICES = ['', 'g', 'kg', 'ml', 'cl', 'l', 'cs', 'cc', 'pincee', 'gousse', 'tranche', 'sachet', 'boite', 'pot', 'botte', 'paquet', 'barquette'];

// [motif, unité, exige "de" après ?]
const UNIT_PATTERNS = [
  ["cuill?(?:e|è)r(?:e|ée)s? (?:a|à) soupe|cuill?\\.? (?:a|à) soupe|c\\.? ?(?:a|à)\\.? ?soupe|c\\.? ?(?:a|à)\\.? ?s\\.?|cas|cs|c\\.s\\.?|cuill?(?:e|è)r(?:e|ée)s? (?:a|à) table", 'cs', false],
  ["cuill?(?:e|è)r(?:e|ée)s? (?:a|à) (?:cafe|the)|cuill?\\.? (?:a|à) (?:cafe|the)|c\\.? ?(?:a|à)\\.? ?(?:cafe|the)|c\\.? ?(?:a|à)\\.? ?c\\.?|cac|cc|c\\.c\\.?", 'cc', false],
  ['kilogrammes?|kilos?|kgs?', 'kg', false],
  ['milligrammes?|mg', 'mg', false],
  ['grammes?|grs?\\.?|g', 'g', false],
  ['millilitres?|ml', 'ml', false],
  ['centilitres?|cl', 'cl', false],
  ['decilitres?|dl', 'dl', false],
  ['litres?|l', 'l', false],
  ['pincees?', 'pincee', true],
  ['gousses?', 'gousse', true],
  ['tranches?', 'tranche', true],
  ['sachets?', 'sachet', true],
  ['boites?', 'boite', true],
  ['pots?', 'pot', true],
  ['bottes?', 'botte', true],
  ['brins?', 'brin', true],
  ['feuilles?', 'feuille', true],
  ['noix', 'noix', true],
  ['poignees?', 'poignee', true],
  ['bouquets?', 'bouquet', true],
  ['carres?', 'carre', true],
  ['barquettes?', 'barquette', true],
  ['paquets?', 'paquet', true],
  ['bocal|bocaux', 'bocal', true],
  ['verres?', 'verre', true],
  ['tasses?', 'tasse', true]
].map(([p, u, needDe]) => [new RegExp('^(?:' + p + ')(?=\\s|$|\\.|,)' + (needDe ? "(?=\\s*(?:de |d'|du |des ))" : ''), 'i'), u]);

const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

function readNumber(s) {
  s = s.trim();
  if (FRACTIONS[s] !== undefined) return FRACTIONS[s];
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[1] + (+m[2] / +m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return +m[1] / +m[2];
  m = s.match(/^(\d+(?:[.,]\d+)?)\s*([½¼¾⅓⅔⅛])?$/);
  if (m) return parseFloat(m[1].replace(',', '.')) + (m[2] ? FRACTIONS[m[2]] : 0);
  return null;
}

const QTY_RE = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])(?:\s*(?:-|à|a|ou)\s*(\d+(?:[.,]\d+)?))?\s*/;

function readUnit(rest) {
  const f = fold(rest);
  for (const [re, u] of UNIT_PATTERNS) {
    const m = f.match(re);
    if (m) return { u, rest: rest.slice(m[0].length) };
  }
  return { u: '', rest };
}

function cleanName(s) {
  return s
    .replace(/^\s*(?:de la |de l'|de l’|d'|d’|de |du |des )/i, '')
    .replace(/^[\s:,.\-–]+|[\s:,.;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "500 g de pommes de terre" -> { q: 500, u: 'g', n: 'pommes de terre' } */
export function parseIngredientLine(line) {
  let s = String(line || '')
    .replace(/^[\s•·*▢☐□✓✔➤►\-–—]+/, '')
    .replace(/ /g, ' ')
    .trim();
  if (!s) return null;
  let note = '';
  const par = s.match(/\(([^)]*)\)/);
  if (par) { note = par[1].trim(); s = s.replace(par[0], ' ').replace(/\s+/g, ' ').trim(); }

  let q = null, u = '', n = s;
  const m = s.match(QTY_RE);
  if (m) {
    const a = readNumber(m[1]);
    const b = m[2] ? parseFloat(m[2].replace(',', '.')) : null;
    q = b && a !== null ? Math.max(a, b) : a;
    const r = readUnit(s.slice(m[0].length));
    u = r.u;
    n = r.rest;
  } else {
    // Quantité en fin de ligne : "Farine : 250 g" / "farine 250g"
    const end = s.match(/^(.*?)[\s:,\-–]+(\d+(?:[.,]\d+)?)\s*([a-zA-Zàâéèêç.]*)\s*$/);
    if (end && end[1].length > 1) {
      const r = readUnit(end[3] || '');
      if (!end[3] || (r.u && !r.rest.trim())) {
        q = parseFloat(end[2].replace(',', '.'));
        u = r.u;
        n = end[1];
      }
    }
  }
  n = cleanName(n);
  if (!n) return null;
  const out = { q, u, n };
  if (note) out.note = note;
  return out;
}

/** Plusieurs lignes ; "sel, poivre" devient deux ingrédients */
export function parseIngredientsText(text) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach(line => {
    const p = parseIngredientLine(line);
    if (!p) return;
    if (p.q === null && /,| et /.test(p.n) && p.n.split(/,| et /).every(x => x.trim().split(' ').length <= 3)) {
      p.n.split(/,| et /).map(x => x.trim()).filter(Boolean).forEach(x => out.push({ q: null, u: '', n: x }));
    } else out.push(p);
  });
  return out;
}

// ---------- Affichage ----------
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const NICE = [[0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1 / 3, '⅓'], [2 / 3, '⅔']];

export function formatNumber(q, { fractions = false } = {}) {
  if (q === null || q === undefined || isNaN(q)) return '';
  if (fractions && q < 20) {
    const whole = Math.floor(q), frac = q - whole;
    if (frac < 0.05) return String(whole);
    if (frac > 0.95) return String(whole + 1);
    for (const [v, sym] of NICE) if (Math.abs(frac - v) < 0.06) return whole ? `${whole} ${sym}` : sym;
  }
  let r;
  if (q >= 100) r = Math.round(q);
  else if (q >= 10) r = Math.round(q * 2) / 2;
  else r = Math.round(q * 100) / 100;
  return nf.format(r);
}

export function unitLabel(u, q) {
  const U = UNITS[u] || { label: u };
  if (q > 1 && U.pl) return U.pl;
  return U.label;
}

/** Quantité lisible : (1500, 'g') -> "1,5 kg" ; (3, '') -> "3" ; (0.5, '') -> "½" */
export function formatQty(q, u) {
  if (q === null || q === undefined) return '';
  u = u || '';
  // Remonte vers l'unité la plus lisible
  if (u === 'g' && q >= 1000) { q = q / 1000; u = 'kg'; }
  if (u === 'ml' && q >= 1000) { q = q / 1000; u = 'l'; }
  else if (u === 'ml' && q >= 100 && q % 10 === 0) { q = q / 10; u = 'cl'; }
  if (u === 'kg' && q < 1) { q = q * 1000; u = 'g'; }
  const metric = ['g', 'kg', 'mg', 'ml', 'cl', 'dl', 'l'].includes(u);
  const n = formatNumber(q, { fractions: !metric });
  const label = unitLabel(u, q);
  return label ? `${n} ${label}` : n;
}

export function formatIngredient(i, factor = 1) {
  const q = i.q !== null && i.q !== undefined ? i.q * factor : null;
  const qty = formatQty(q, i.u);
  if (!qty) return i.n;
  // "Farine" -> "farine" derrière une quantité (sauf sigles / noms propres en majuscules)
  const name = /^[A-ZÀ-Ý][a-zà-ÿ]/.test(i.n) ? i.n.charAt(0).toLowerCase() + i.n.slice(1) : i.n;
  const U = UNITS[i.u || ''];
  if (!i.u) return `${qty} ${name}`;
  const de = /^[aeiouyhéèêàâîôûœ]/i.test(name) ? "d'" : 'de ';
  return U && U.dim !== 'c' ? `${qty} ${de}${name}` : `${qty} ${name}`;
}

// ---------- Conversions ----------
/** Ramène à une unité de base : masse en g, volume en ml, pièces, ou unité propre */
export function toBase(q, u) {
  const U = UNITS[u || ''] || { dim: u };
  if (U.dim === 'm' || U.dim === 'v' || U.dim === 'c') return { dim: U.dim, v: q * (U.f || 1) };
  return { dim: U.dim || u, v: q };
}

export function baseUnit(dim) {
  if (dim === 'm') return 'g';
  if (dim === 'v') return 'ml';
  if (dim === 'c') return '';
  return dim;
}

/**
 * Fusionne une liste d'ingrédients { q, u, n } :
 * mêmes noms -> quantités additionnées (dans l'unité commune si possible).
 * toGrams(item) (optionnel) permet de fusionner "2 oignons" et "100 g d'oignon".
 */
export function mergeIngredients(list, toGrams) {
  const groups = new Map();
  for (const it of list) {
    if (!it || !it.n) continue;
    const key = it.key || norm(it.n);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const out = [];
  for (const [key, items] of groups) {
    const name = items[0].n;
    const withQ = items.filter(i => i.q !== null && i.q !== undefined);
    const extra = { key, sources: [...new Set(items.flatMap(i => i.sources || []))] };
    if (!withQ.length) { out.push({ ...extra, n: name, q: null, u: '' }); continue; }
    const units = new Set(withQ.map(i => i.u || ''));
    if (units.size === 1) {
      out.push({ ...extra, n: name, u: withQ[0].u || '', q: withQ.reduce((s, i) => s + i.q, 0) });
      continue;
    }
    // Plusieurs unités : par dimension
    const byDim = new Map();
    for (const i of withQ) {
      const b = toBase(i.q, i.u);
      byDim.set(b.dim, (byDim.get(b.dim) || 0) + b.v);
    }
    if (byDim.size > 1 && toGrams) {
      const grams = withQ.map(i => toGrams(i));
      if (grams.every(g => g !== null && g !== undefined)) {
        out.push({ ...extra, n: name, u: 'g', q: grams.reduce((s, g) => s + g, 0) });
        continue;
      }
    }
    for (const [dim, v] of byDim) out.push({ ...extra, n: name, u: baseUnit(dim), q: v });
  }
  return out;
}

/** Lit une quantité seule, ex. "500 g" -> { q: 500, u: 'g' } */
export function parseQtyUnit(s) {
  const p = parseIngredientLine(String(s || '') + ' x');
  return p ? { q: p.q, u: p.u } : { q: null, u: '' };
}
