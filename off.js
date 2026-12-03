// Open Food Facts : base de données alimentaire libre et gratuite (sans clé d'API).
// https://world.openfoodfacts.org — merci de rester raisonnable dans le nombre d'appels.

const FIELDS = 'code,product_name,product_name_fr,generic_name_fr,brands,image_front_small_url,image_front_url,image_url,nutriscore_grade,nutriments,allergens_tags,quantity,categories_tags';

const ALLERGENES = {
  gluten: 'gluten', milk: 'lait', eggs: 'œufs', nuts: 'fruits à coque', peanuts: 'arachides',
  soybeans: 'soja', fish: 'poisson', crustaceans: 'crustacés', molluscs: 'mollusques', celery: 'céleri',
  mustard: 'moutarde', 'sesame-seeds': 'sésame', 'sulphur-dioxide-and-sulphites': 'sulfites', lupin: 'lupin'
};

const numOrNull = v => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v) * 100) / 100);

export function mapProduct(p) {
  const n = p.nutriments || {};
  let kcal = numOrNull(n['energy-kcal_100g']);
  if (kcal === null && n.energy_100g) kcal = Math.round(Number(n.energy_100g) / 4.184);
  const grade = String(p.nutriscore_grade || '').toLowerCase();
  return {
    code: p.code || '',
    nom: (p.product_name_fr || p.product_name || p.generic_name_fr || 'Produit sans nom').trim(),
    marque: String(p.brands || '').split(',')[0].trim(),
    photo: p.image_front_small_url || p.image_front_url || p.image_url || '',
    nutriscore: /^[a-e]$/.test(grade) ? grade.toUpperCase() : '',
    quantite: p.quantity || '',
    nutrition: {
      kcal,
      proteines: numOrNull(n.proteins_100g),
      glucides: numOrNull(n.carbohydrates_100g),
      lipides: numOrNull(n.fat_100g),
      fibres: numOrNull(n.fiber_100g),
      sel: numOrNull(n.salt_100g)
    },
    allergenes: (p.allergens_tags || []).map(t => {
      const k = String(t).replace(/^[a-z]{2}:/, '');
      return ALLERGENES[k] || k.replace(/-/g, ' ');
    }).join(', '),
    categories: p.categories_tags || []
  };
}

async function getJSON(url, timeout = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error('Open Food Facts indisponible (' + res.status + ')');
    return await res.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Open Food Facts ne répond pas');
    if (e instanceof TypeError) throw new Error('Pas de connexion à Open Food Facts');
    throw e;
  } finally { clearTimeout(t); }
}

/** Produit par code-barres (null si inconnu) */
export async function getProduct(code) {
  const clean = String(code).replace(/\D/g, '');
  if (!clean) return null;
  const data = await getJSON(`https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=${FIELDS}`);
  if (!data || data.status !== 1 || !data.product) return null;
  return mapProduct({ code: clean, ...data.product });
}

/** Recherche texte (pour trouver les valeurs nutritionnelles d'un ingrédient) */
export async function searchProducts(query) {
  const url = 'https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=15'
    + '&lc=fr&cc=fr&fields=' + FIELDS + '&search_terms=' + encodeURIComponent(query);
  const data = await getJSON(url, 20000);
  return (data.products || []).map(mapProduct).filter(p => p.nutrition.kcal !== null);
}

export const nutriscoreBadge = g => g ? `<span class="nutriscore ns-${g.toLowerCase()}" title="Nutri-Score ${g}">${g}</span>` : '';
