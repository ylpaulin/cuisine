// Schéma des données (identique aux onglets Google Sheets)
// Types : s = texte, n = nombre, b = oui/non, j = JSON (liste ou objet)

export const TABLES = {
  recettes: {
    id: 's', nom: 's', description: 's', categories: 'j', photo: 's', difficulte: 's',
    tempsPrep: 'n', tempsCuisson: 'n', portions: 'n', ingredients: 'j', etapes: 'j',
    notes: 'j', favori: 'b', note: 'n', source: 's', creeLe: 's'
  },
  ingredients: {
    id: 's', nom: 's', rayon: 's', kcal: 'n', proteines: 'n', glucides: 'n', lipides: 'n',
    fibres: 'n', sel: 'n', poidsUnite: 'n', densite: 'n', codeBarres: 's', marque: 's', source: 's'
  },
  menus: { id: 's', date: 's', repas: 's', recetteId: 's', libelle: 's', portions: 'n' },
  courses: {
    id: 's', nom: 's', quantite: 'n', unite: 's', rayon: 's', coche: 'b', origine: 's', note: 's'
  },
  stock: {
    id: 's', nom: 's', zone: 's', quantite: 'n', unite: 's', ajouteLe: 's', dlc: 's', codeBarres: 's',
    marque: 's', photo: 's', nutriscore: 's', nutrition: 'j', allergenes: 's', prix: 'n'
  },
  utilisateurs: { id: 's', nom: 's', couleur: 's', emoji: 's' },
  historique: { id: 's', date: 's', type: 's', libelle: 's', details: 'j', valeur: 'n' }
};

export const META = { updatedAt: 'n', updatedBy: 's', deleted: 'b', rev: 'n' };

export const CATEGORIES = [
  { id: 'entree', label: 'Entrées', emoji: '🥗' },
  { id: 'plat', label: 'Plats', emoji: '🍲' },
  { id: 'dessert', label: 'Desserts', emoji: '🍰' },
  { id: 'petit-dejeuner', label: 'Petit-déjeuner', emoji: '🥐' },
  { id: 'aperitif', label: 'Apéritif', emoji: '🥂' },
  { id: 'vegetarien', label: 'Végétarien', emoji: '🥕' },
  { id: 'monde', label: 'Cuisine du monde', emoji: '🌍' },
  { id: 'batch', label: 'Batch cooking', emoji: '📦' }
];

export const DIFFICULTES = ['Très facile', 'Facile', 'Moyen', 'Difficile'];

export const ZONES = [
  { id: 'placard', label: 'Placard', emoji: '🗄️' },
  { id: 'frigo', label: 'Réfrigérateur', emoji: '🧊' },
  { id: 'congel', label: 'Congélateur', emoji: '❄️' }
];

export const REPAS = [
  { id: 'dejeuner', label: 'Déjeuner' },
  { id: 'diner', label: 'Dîner' }
];

const truthy = v => v === true || ['oui', 'true', '1', 'vrai', 'x', 'yes'].includes(String(v).trim().toLowerCase());

function typeOf(table, key) {
  return (TABLES[table] && TABLES[table][key]) || META[key] || 's';
}

/** Ligne venant de Google Sheets (textes) -> objet JS typé */
export function fromSheet(table, row) {
  const o = {};
  for (const [k, v] of Object.entries(row)) {
    const t = typeOf(table, k);
    if (t === 'n') {
      const s = String(v ?? '').trim().replace(',', '.');
      o[k] = s === '' || isNaN(Number(s)) ? null : Number(s);
    } else if (t === 'b') {
      o[k] = truthy(v);
    } else if (t === 'j') {
      if (v && typeof v === 'object') o[k] = v;
      else {
        try { o[k] = v ? JSON.parse(v) : null; } catch { o[k] = null; }
      }
    } else {
      o[k] = v == null ? '' : String(v);
    }
  }
  return o;
}

/** Objet JS -> ligne texte pour Google Sheets */
export function toSheet(table, obj) {
  const o = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('_')) continue;
    const t = typeOf(table, k);
    if (v === null || v === undefined) o[k] = '';
    else if (t === 'b') o[k] = v ? 'oui' : '';
    else if (t === 'j') o[k] = JSON.stringify(v);
    else o[k] = String(v);
  }
  return o;
}
