// Référentiel d'aliments courants (valeurs indicatives pour 100 g, ordre de grandeur
// proche des tables CIQUAL/ANSES). Sert à : calcul nutritionnel, rayon du magasin,
// conversion pièce -> grammes, et rapprochement recette <-> stock.
//
// n  = [kcal, protéines, glucides, lipides, fibres, sel]   (pour 100 g)
// pu = poids moyen d'une pièce / unité (g)    d = densité (g/ml)
// s  = produit de base (sel, huile...) : ignoré dans les suggestions et,
//      sans quantité, dans la liste de courses.
// Vous pouvez compléter/corriger ces valeurs dans l'onglet "Ingrédients".

export const RAYONS = [
  { id: 'fruits-legumes', label: 'Fruits & légumes', emoji: '🥕' },
  { id: 'boulangerie', label: 'Boulangerie', emoji: '🥖' },
  { id: 'boucherie', label: 'Boucherie & volaille', emoji: '🥩' },
  { id: 'poissonnerie', label: 'Poissonnerie', emoji: '🐟' },
  { id: 'cremerie', label: 'Crèmerie & œufs', emoji: '🧀' },
  { id: 'epicerie-salee', label: 'Épicerie salée', emoji: '🥫' },
  { id: 'epicerie-sucree', label: 'Épicerie sucrée', emoji: '🍫' },
  { id: 'surgeles', label: 'Surgelés', emoji: '❄️' },
  { id: 'boissons', label: 'Boissons', emoji: '🧃' },
  { id: 'maison', label: 'Hygiène & maison', emoji: '🧴' },
  { id: 'autres', label: 'Autres', emoji: '🛒' }
];

const FL = 'fruits-legumes', BO = 'boulangerie', BC = 'boucherie', PO = 'poissonnerie', CR = 'cremerie',
  ES = 'epicerie-salee', SU = 'epicerie-sucree', BS = 'boissons';

export const ALIMENTS = [
  // --- Fruits & légumes ---
  { k: 'pomme de terre', a: ['patate', 'grenaille'], r: FL, n: [77, 2, 16.5, 0.1, 2.1, 0.02], pu: 150 },
  { k: 'patate douce', r: FL, n: [86, 1.6, 20, 0.1, 3, 0.1], pu: 250 },
  { k: 'carotte', r: FL, n: [36, 0.8, 6.6, 0.3, 2.7, 0.07], pu: 100 },
  { k: 'oignon', a: ['oignon jaune', 'oignon rouge', 'oignon blanc', 'oignon nouveau'], r: FL, n: [40, 1.2, 7.6, 0.2, 1.7, 0.01], pu: 100 },
  { k: 'echalote', r: FL, n: [72, 2.5, 14, 0.1, 3.2, 0.03], pu: 30 },
  { k: 'ail', a: ['gousse d ail'], r: FL, n: [131, 6, 22, 0.5, 4.7, 0.04], pu: 5 },
  { k: 'tomate', a: ['tomate cerise', 'tomate grappe'], r: FL, n: [19, 0.9, 2.9, 0.3, 1.2, 0.01], pu: 120 },
  { k: 'courgette', r: FL, n: [17, 1.2, 1.9, 0.4, 1.1, 0.01], pu: 250 },
  { k: 'aubergine', r: FL, n: [22, 1, 3, 0.2, 2.5, 0.01], pu: 300 },
  { k: 'poivron', r: FL, n: [26, 0.9, 4.6, 0.3, 1.9, 0.01], pu: 150 },
  { k: 'concombre', r: FL, n: [13, 0.6, 1.8, 0.1, 0.7, 0.01], pu: 350 },
  { k: 'salade', a: ['laitue', 'mache', 'roquette', 'batavia', 'mesclun', 'jeune pousse', 'endive'], r: FL, n: [15, 1.2, 1.5, 0.2, 1.3, 0.02], pu: 300 },
  { k: 'epinard', r: FL, n: [28, 2.9, 1.4, 0.6, 2.6, 0.2] },
  { k: 'champignon', a: ['champignon de paris', 'cepe', 'girolle', 'pleurote'], r: FL, n: [24, 2.6, 1.4, 0.4, 1.7, 0.02], pu: 20 },
  { k: 'poireau', r: FL, n: [27, 1.5, 3.8, 0.3, 2.7, 0.03], pu: 200 },
  { k: 'brocoli', r: FL, n: [29, 3, 2.7, 0.4, 2.9, 0.05], pu: 400 },
  { k: 'chou fleur', r: FL, n: [25, 2, 2.5, 0.3, 2.4, 0.04], pu: 800 },
  { k: 'chou', a: ['chou vert', 'chou rouge', 'chou blanc', 'chou chinois'], r: FL, n: [26, 1.5, 3.6, 0.2, 2.5, 0.03], pu: 1000 },
  { k: 'haricot vert', r: FL, n: [28, 1.8, 3.8, 0.2, 3.2, 0.01] },
  { k: 'petit pois', r: FL, n: [72, 5.4, 9, 0.4, 5.5, 0.01] },
  { k: 'mais', a: ['mais doux'], r: ES, n: [100, 3, 17, 1.5, 2.5, 0.5] },
  { k: 'potiron', a: ['courge', 'butternut', 'potimarron', 'citrouille'], r: FL, n: [24, 1, 4, 0.1, 1.5, 0], pu: 1200 },
  { k: 'avocat', r: FL, n: [160, 1.6, 1.8, 15, 5, 0.01], pu: 200 },
  { k: 'citron', a: ['citron vert', 'jus de citron'], r: FL, n: [30, 0.7, 3, 0.3, 1.2, 0], pu: 100, d: 1 },
  { k: 'pomme', a: ['pomme golden', 'pomme granny'], r: FL, n: [53, 0.3, 11.5, 0.2, 1.9, 0], pu: 150 },
  { k: 'poire', r: FL, n: [51, 0.4, 11, 0.1, 3, 0], pu: 160 },
  { k: 'banane', r: FL, n: [90, 1.1, 20, 0.3, 2, 0], pu: 120 },
  { k: 'orange', r: FL, n: [46, 0.9, 9, 0.2, 2, 0], pu: 200 },
  { k: 'fraise', r: FL, n: [32, 0.7, 6, 0.3, 2, 0], pu: 15 },
  { k: 'framboise', r: FL, n: [45, 1.2, 5, 0.3, 6.5, 0] },
  { k: 'myrtille', r: FL, n: [57, 0.7, 12, 0.3, 2.4, 0] },
  { k: 'fruit rouge', r: FL, n: [45, 1, 7, 0.3, 4, 0] },
  { k: 'herbe fraiche', a: ['persil', 'basilic', 'ciboulette', 'coriandre', 'menthe', 'aneth', 'estragon', 'cerfeuil'], r: FL, n: [30, 3, 3, 0.6, 3, 0.02], pu: 20 },
  { k: 'gingembre', r: FL, n: [80, 1.8, 15, 0.8, 2, 0.03], pu: 30 },
  { k: 'radis', r: FL, n: [16, 0.7, 2, 0.1, 1.6, 0.04], pu: 10 },
  { k: 'betterave', r: FL, n: [43, 1.6, 8, 0.2, 2.8, 0.2], pu: 150 },
  { k: 'navet', r: FL, n: [21, 0.9, 3.5, 0.1, 2, 0.1], pu: 150 },
  { k: 'celeri', a: ['celeri rave', 'celeri branche'], r: FL, n: [18, 0.7, 2.5, 0.2, 1.6, 0.2], pu: 400 },

  // --- Boucherie / charcuterie ---
  { k: 'poulet', a: ['blanc de poulet', 'escalope de poulet', 'filet de poulet', 'cuisse de poulet', 'volaille', 'dinde', 'escalope de dinde', 'aiguillette de poulet'], r: BC, n: [121, 22, 0, 3.5, 0, 0.2], pu: 150 },
  { k: 'boeuf hache', a: ['steak hache', 'viande hachee', 'hache'], r: BC, n: [215, 18, 0, 15, 0, 0.2], pu: 100 },
  { k: 'boeuf', a: ['steak', 'bavette', 'bourguignon', 'paleron', 'rumsteck', 'roti de boeuf', 'entrecote'], r: BC, n: [150, 27, 0, 4.5, 0, 0.15], pu: 150 },
  { k: 'veau', a: ['escalope de veau', 'blanquette'], r: BC, n: [140, 23, 0, 5, 0, 0.2], pu: 150 },
  { k: 'porc', a: ['filet mignon', 'echine', 'cote de porc', 'roti de porc', 'travers'], r: BC, n: [180, 22, 0, 10, 0, 0.15], pu: 150 },
  { k: 'agneau', a: ['gigot', 'cote d agneau'], r: BC, n: [230, 19, 0, 17, 0, 0.2], pu: 150 },
  { k: 'lardon', a: ['bacon', 'poitrine fumee', 'allumette'], r: BC, n: [270, 15, 0.5, 23, 0, 2.5] },
  { k: 'jambon', a: ['jambon blanc', 'jambon de paris'], r: BC, n: [115, 20, 1, 3.5, 0, 1.9], pu: 40 },
  { k: 'jambon cru', a: ['jambon de bayonne', 'jambon serrano', 'prosciutto'], r: BC, n: [240, 27, 0.5, 14, 0, 5], pu: 15 },
  { k: 'saucisse', a: ['chipolata', 'merguez', 'saucisse de toulouse', 'saucisse de strasbourg', 'knack'], r: BC, n: [290, 13, 1, 26, 0, 2], pu: 80 },
  { k: 'chorizo', r: BC, n: [450, 24, 2, 38, 0, 4] },

  // --- Poissonnerie ---
  { k: 'saumon', a: ['pave de saumon', 'saumon fume'], r: PO, n: [190, 20, 0, 12, 0, 0.1], pu: 120 },
  { k: 'poisson blanc', a: ['cabillaud', 'colin', 'merlu', 'lieu', 'dos de cabillaud', 'filet de poisson'], r: PO, n: [80, 18, 0, 0.7, 0, 0.2], pu: 120 },
  { k: 'thon', a: ['thon au naturel', 'miette de thon'], r: ES, n: [115, 26, 0, 1, 0, 0.9], pu: 140 },
  { k: 'crevette', a: ['gambas'], r: PO, n: [95, 20, 0, 1.5, 0, 1.5], pu: 15 },
  { k: 'moule', r: PO, n: [90, 13, 3.5, 2.3, 0, 0.7] },
  { k: 'sardine', r: ES, n: [210, 24, 0, 12, 0, 0.8], pu: 30 },

  // --- Crèmerie ---
  { k: 'oeuf', a: ['jaune d oeuf', 'blanc d oeuf'], r: CR, n: [140, 12.5, 0.7, 9.8, 0, 0.35], pu: 55 },
  { k: 'lait', a: ['lait demi ecreme', 'lait entier', 'lait ecreme'], r: CR, n: [46, 3.3, 4.8, 1.6, 0, 0.11], d: 1.03 },
  { k: 'creme', a: ['creme fraiche', 'creme liquide', 'creme epaisse', 'creme entiere', 'creme semi epaisse'], r: CR, n: [292, 2.4, 3, 30, 0, 0.08], d: 1 },
  { k: 'beurre', a: ['beurre doux', 'beurre demi sel'], r: CR, n: [740, 0.7, 0.6, 82, 0, 0.03], pu: 10, d: 0.95 },
  { k: 'yaourt', a: ['yaourt nature', 'yogourt', 'yaourt grec'], r: CR, n: [60, 4, 5, 2.5, 0, 0.1], pu: 125 },
  { k: 'fromage blanc', a: ['faisselle', 'skyr'], r: CR, n: [75, 7.5, 4, 3, 0, 0.1] },
  { k: 'gruyere', a: ['emmental', 'comte', 'fromage rape', 'rape', 'gruyere rape', 'beaufort'], r: CR, n: [410, 28, 0, 33, 0, 0.7] },
  { k: 'parmesan', a: ['grana padano', 'pecorino'], r: CR, n: [390, 35, 0, 28, 0, 1.6] },
  { k: 'mozzarella', r: CR, n: [250, 18, 1, 19, 0, 0.5], pu: 125 },
  { k: 'chevre', a: ['buche de chevre', 'fromage de chevre', 'crottin'], r: CR, n: [300, 19, 1, 24, 0, 1.2], pu: 60 },
  { k: 'feta', r: CR, n: [270, 15, 1, 22, 0, 2.8], pu: 200 },
  { k: 'mascarpone', r: CR, n: [440, 4.5, 3, 45, 0, 0.1] },
  { k: 'ricotta', r: CR, n: [150, 9, 3.5, 11, 0, 0.2] },
  { k: 'fromage', a: ['camembert', 'brie', 'reblochon', 'raclette', 'tomme', 'roquefort', 'cheddar'], r: CR, n: [340, 21, 0.5, 28, 0, 1.6] },
  { k: 'pate brisee', a: ['pate feuilletee', 'pate sablee', 'pate a tarte', 'pate a pizza'], r: CR, n: [400, 6, 40, 24, 2, 1], pu: 230 },

  // --- Boulangerie ---
  { k: 'pain', a: ['baguette', 'pain de campagne', 'pain complet', 'pain rassis'], r: BO, n: [270, 9, 52, 1.5, 3.5, 1.2], pu: 250 },
  { k: 'pain de mie', a: ['pain burger', 'pain a hamburger'], r: BO, n: [270, 8.5, 48, 4, 3, 1.1], pu: 25 },
  { k: 'tortilla', a: ['wrap', 'galette de ble'], r: BO, n: [310, 8, 52, 7, 3, 1.2], pu: 60 },

  // --- Épicerie salée ---
  { k: 'pate', a: ['spaghetti', 'tagliatelle', 'penne', 'coquillette', 'fusilli', 'macaroni', 'linguine', 'farfalle', 'lasagne', 'nouille', 'pate seche'], r: ES, n: [355, 12, 71, 1.5, 3, 0.01] },
  { k: 'riz', a: ['riz basmati', 'riz rond', 'riz thai', 'riz arborio', 'riz complet'], r: ES, n: [350, 7, 78, 0.6, 1.4, 0] },
  { k: 'semoule', a: ['couscous', 'boulgour'], r: ES, n: [360, 12, 72, 1.5, 3.5, 0] },
  { k: 'quinoa', r: ES, n: [370, 14, 64, 6, 7, 0] },
  { k: 'lentille', a: ['lentille corail', 'lentille verte'], r: ES, n: [330, 24, 50, 1.5, 15, 0] },
  { k: 'pois chiche', r: ES, n: [150, 8, 20, 2.5, 6, 0.6] },
  { k: 'haricot rouge', a: ['haricot blanc', 'flageolet'], r: ES, n: [110, 8, 13, 0.5, 7, 0.4] },
  { k: 'farine', a: ['farine de ble', 'farine t45', 'farine t55'], r: ES, n: [350, 10, 73, 1.2, 3, 0], d: 0.55 },
  { k: 'fecule', a: ['maizena', 'fecule de mais', 'fecule de pomme de terre'], r: ES, n: [350, 0.3, 86, 0.1, 1, 0], d: 0.6 },
  { k: 'chapelure', r: ES, n: [380, 12, 72, 4, 4, 1.5], d: 0.45 },
  { k: 'huile', a: ['huile d olive', 'huile de tournesol', 'huile de colza', 'huile neutre'], r: ES, n: [900, 0, 0, 100, 0, 0], d: 0.92, s: 1 },
  { k: 'vinaigre', a: ['vinaigre balsamique', 'vinaigre de vin', 'vinaigre de cidre'], r: ES, n: [20, 0, 0.5, 0, 0, 0], d: 1, s: 1 },
  { k: 'sel', a: ['sel fin', 'gros sel', 'fleur de sel'], r: ES, n: [0, 0, 0, 0, 0, 100], d: 1.2, s: 1 },
  { k: 'poivre', a: ['poivre noir', 'poivre moulu'], r: ES, n: [250, 10, 40, 3, 25, 0.1], s: 1 },
  { k: 'epice', a: ['cumin', 'curry', 'paprika', 'curcuma', 'muscade', 'cannelle', 'herbe de provence', 'thym', 'laurier', 'origan', 'piment', 'ras el hanout', 'quatre epice'], r: ES, n: [300, 10, 50, 8, 25, 0.2], s: 1, pu: 1 },
  { k: 'moutarde', r: ES, n: [150, 7, 5, 11, 3, 5.5], d: 1 },
  { k: 'sauce soja', r: ES, n: [60, 8, 5, 0.5, 0.5, 15], d: 1.1 },
  { k: 'concentre de tomate', a: ['double concentre de tomate'], r: ES, n: [80, 4, 13, 0.5, 4, 0.2], d: 1.1 },
  { k: 'sauce tomate', a: ['coulis de tomate', 'tomate concassee', 'passata', 'pulpe de tomate', 'tomate pelee'], r: ES, n: [30, 1.3, 5, 0.2, 1.2, 0.4], d: 1, pu: 400 },
  { k: 'bouillon', a: ['bouillon de volaille', 'bouillon de legume', 'fond de veau'], r: ES, n: [5, 0.3, 0.4, 0.2, 0, 0.8], d: 1 },
  { k: 'cube de bouillon', a: ['bouillon cube', 'tablette de bouillon'], r: ES, n: [230, 8, 25, 12, 1, 55], pu: 10 },
  { k: 'olive', a: ['olive noire', 'olive verte'], r: ES, n: [150, 1, 1, 15, 3, 3], pu: 4 },
  { k: 'cornichon', r: ES, n: [15, 0.5, 2, 0.2, 1, 2.5], pu: 8 },
  { k: 'mayonnaise', r: ES, n: [700, 1.5, 1, 77, 0, 1.3], d: 0.95 },
  { k: 'ketchup', r: ES, n: [110, 1.3, 24, 0.2, 0.5, 1.8], d: 1.1 },
  { k: 'noix', a: ['noisette', 'amande', 'noix de cajou', 'pignon', 'poudre d amande', 'amande en poudre'], r: ES, n: [620, 18, 9, 55, 8, 0], d: 0.45 },
  { k: 'lait de coco', a: ['creme de coco'], r: ES, n: [190, 1.6, 3, 19, 0, 0.03], d: 1, pu: 400 },
  { k: 'levure', a: ['levure chimique', 'levure boulangere', 'bicarbonate'], r: SU, n: [100, 0, 25, 0, 0, 20], pu: 11 },

  // --- Épicerie sucrée ---
  { k: 'sucre', a: ['sucre en poudre', 'cassonade', 'sucre roux', 'sucre glace', 'sucre vanille', 'sucre vanille'], r: SU, n: [400, 0, 100, 0, 0, 0], d: 0.85, s: 1, pu: 7.5 },
  { k: 'miel', a: ['sirop d erable'], r: SU, n: [320, 0.4, 80, 0, 0, 0], d: 1.4 },
  { k: 'chocolat', a: ['chocolat noir', 'chocolat patissier', 'chocolat au lait', 'pepite de chocolat'], r: SU, n: [540, 6, 50, 33, 8, 0.02], pu: 5 },
  { k: 'cacao', a: ['cacao en poudre', 'cacao non sucre'], r: SU, n: [380, 20, 15, 20, 30, 0.1], d: 0.5 },
  { k: 'confiture', r: SU, n: [250, 0.4, 60, 0.1, 1, 0] },
  { k: 'flocon d avoine', a: ['avoine', 'muesli', 'granola'], r: SU, n: [370, 13, 59, 7, 10, 0], d: 0.4 },
  { k: 'vanille', a: ['gousse de vanille', 'extrait de vanille', 'arome vanille'], r: SU, n: [290, 0, 13, 0, 0, 0], pu: 2, d: 1 },
  { k: 'biscuit', a: ['speculoos', 'boudoir', 'petit beurre', 'biscuit cuiller'], r: SU, n: [480, 6, 68, 20, 2, 0.6], pu: 8 },
  { k: 'compote', r: SU, n: [75, 0.3, 17, 0.1, 1.5, 0], pu: 100 },

  // --- Boissons ---
  { k: 'vin', a: ['vin blanc', 'vin rouge'], r: BS, n: [80, 0, 2.6, 0, 0, 0], d: 1 },
  { k: 'biere', r: BS, n: [40, 0.4, 3, 0, 0, 0], d: 1 },
  { k: 'jus d orange', a: ['jus de fruit', 'jus de pomme'], r: BS, n: [45, 0.7, 10, 0.1, 0.2, 0], d: 1 },
  { k: 'eau', a: ['eau tiede', 'eau froide', 'eau chaude'], r: BS, n: [0, 0, 0, 0, 0, 0], d: 1, s: 1 }
];

// Mots-clés pour deviner le rayon d'un produit qui n'est pas dans le référentiel
export const RAYON_MOTS = [
  [/surgel|congel|glace|frite|nugget/, 'surgeles'],
  [/papier|lessive|savon|shampo|dentifrice|eponge|poubelle|vaisselle|essuie|mouchoir|nettoy|javel|couche|gel douche|deodorant|coton/, 'maison'],
  [/jus|soda|sirop|cafe|the |tisane|limonade|eau gazeuse|cola/, 'boissons'],
  [/yaourt|fromage|creme|lait|beurre|oeuf|dessert lacte|compote/, 'cremerie'],
  [/viande|steak|poulet|porc|boeuf|veau|saucisse|jambon|lardon|dinde|canard|rillette|pate de campagne/, 'boucherie'],
  [/poisson|saumon|thon|crevette|moule|cabillaud/, 'poissonnerie'],
  [/pain|brioche|croissant|viennoiserie|baguette/, 'boulangerie'],
  [/chocolat|biscuit|gateau|bonbon|cereale|confiture|sucre|miel|pate a tartiner/, 'epicerie-sucree'],
  [/legume|fruit|salade|herbe/, 'fruits-legumes'],
  [/conserve|sauce|epice|pate|riz|huile|vinaigre|bocal|soupe|chips|aperitif/, 'epicerie-salee']
];

// Idées de recettes simples, proposées quand le stock s'y prête
// (même si la recette n'est pas encore dans votre carnet)
export const IDEES = [
  { nom: 'Omelette', req: ['oeuf'], opt: ['gruyere', 'champignon', 'pomme de terre', 'oignon', 'jambon', 'herbe fraiche'] },
  { nom: 'Tortilla espagnole', req: ['oeuf', 'pomme de terre'], opt: ['oignon'] },
  { nom: 'Gratin dauphinois', req: ['pomme de terre', 'creme'], opt: ['lait', 'ail', 'gruyere'] },
  { nom: 'Purée maison', req: ['pomme de terre'], opt: ['lait', 'beurre'] },
  { nom: 'Gratin de pâtes', req: ['pate', 'gruyere'], opt: ['jambon', 'creme', 'lait'] },
  { nom: 'Pâtes carbonara', req: ['pate', 'lardon'], opt: ['oeuf', 'parmesan', 'creme'] },
  { nom: 'Quiche lorraine', req: ['pate brisee', 'oeuf'], opt: ['lardon', 'creme', 'lait', 'gruyere'] },
  { nom: 'Riz cantonais', req: ['riz', 'oeuf'], opt: ['jambon', 'petit pois', 'oignon'] },
  { nom: 'Crêpes', req: ['farine', 'oeuf', 'lait'], opt: ['beurre', 'sucre'] },
  { nom: 'Pain perdu', req: ['pain', 'oeuf', 'lait'], opt: ['sucre', 'beurre'] },
  { nom: 'Croque-monsieur', req: ['pain de mie', 'jambon', 'gruyere'], opt: ['beurre'] },
  { nom: 'Soupe de légumes', req: ['carotte', 'poireau'], opt: ['pomme de terre', 'oignon', 'courgette', 'potiron'] },
  { nom: 'Velouté de potiron', req: ['potiron'], opt: ['oignon', 'creme', 'pomme de terre'] },
  { nom: 'Ratatouille', req: ['courgette', 'tomate'], opt: ['aubergine', 'poivron', 'oignon', 'ail'] },
  { nom: 'Poêlée de légumes', req: ['courgette'], opt: ['carotte', 'poivron', 'champignon', 'oignon', 'haricot vert'] },
  { nom: 'Shakshuka', req: ['oeuf', 'tomate'], opt: ['poivron', 'oignon', 'sauce tomate'] },
  { nom: 'Chili con carne', req: ['boeuf hache', 'haricot rouge'], opt: ['tomate', 'sauce tomate', 'oignon', 'riz'] },
  { nom: 'Hachis parmentier', req: ['boeuf hache', 'pomme de terre'], opt: ['oignon', 'lait', 'gruyere'] },
  { nom: 'Curry de poulet', req: ['poulet', 'lait de coco'], opt: ['riz', 'oignon', 'epice'] },
  { nom: 'Salade composée', req: ['salade'], opt: ['tomate', 'oeuf', 'thon', 'mais', 'concombre', 'feta'] },
  { nom: 'Crumble aux pommes', req: ['pomme', 'farine', 'beurre'], opt: ['sucre'] },
  { nom: 'Gâteau au yaourt', req: ['yaourt', 'oeuf', 'farine'], opt: ['sucre', 'levure', 'huile'] },
  { nom: 'Clafoutis', req: ['oeuf', 'lait', 'farine'], opt: ['fruit rouge', 'sucre'] },
  { nom: 'Smoothie', req: ['banane'], opt: ['fruit rouge', 'yaourt', 'lait', 'fraise'] },
  { nom: 'Banana bread', req: ['banane', 'farine', 'oeuf'], opt: ['beurre', 'sucre'] }
];
