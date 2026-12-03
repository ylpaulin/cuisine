/**
 * ============================================================================
 *  CUISINE FAMILIALE — Back-end gratuit (Google Apps Script + Google Sheets)
 * ============================================================================
 *
 *  Ce script transforme votre Google Sheets en "serveur" pour l'application.
 *  Il est exécuté gratuitement par Google, avec le compte familial.
 *
 *  INSTALLATION (résumé — voir docs/GUIDE-INSTALLATION.md) :
 *   1. Ouvrir le Google Sheets > Extensions > Apps Script
 *   2. Coller tout ce fichier à la place du contenu de Code.gs, enregistrer
 *   3. Choisir la fonction "installer" dans la barre du haut > Exécuter
 *      (accepter les autorisations demandées par Google)
 *   4. Déployer > Nouveau déploiement > Application Web
 *        - Exécuter en tant que : Moi
 *        - Qui a accès : Tout le monde
 *   5. Copier l'URL de l'application Web + le jeton affiché dans l'onglet
 *      "Synchronisation", et les coller dans l'application (Réglages).
 *
 *  Après toute modification de ce fichier : Déployer > Gérer les déploiements
 *  > crayon > Version : "Nouvelle version" > Déployer (l'URL reste la même).
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// Schéma : nom technique de la table -> onglet + colonnes
// (les colonnes manquantes sont ajoutées automatiquement si besoin)
// ---------------------------------------------------------------------------
var TABLES = {
  recettes: {
    sheet: 'Recettes',
    cols: ['id', 'nom', 'description', 'categories', 'photo', 'difficulte', 'tempsPrep', 'tempsCuisson',
      'portions', 'ingredients', 'etapes', 'notes', 'favori', 'note', 'source', 'creeLe']
  },
  ingredients: {
    sheet: 'Ingrédients',
    cols: ['id', 'nom', 'rayon', 'kcal', 'proteines', 'glucides', 'lipides', 'fibres', 'sel',
      'poidsUnite', 'densite', 'codeBarres', 'marque', 'source']
  },
  menus: {
    sheet: 'Menus',
    cols: ['id', 'date', 'repas', 'recetteId', 'libelle', 'portions']
  },
  courses: {
    sheet: 'Liste de courses',
    cols: ['id', 'nom', 'quantite', 'unite', 'rayon', 'coche', 'origine', 'note']
  },
  stock: {
    sheet: 'Stock',
    cols: ['id', 'nom', 'zone', 'quantite', 'unite', 'ajouteLe', 'dlc', 'codeBarres', 'marque', 'photo',
      'nutriscore', 'nutrition', 'allergenes', 'prix']
  },
  utilisateurs: {
    sheet: 'Utilisateurs',
    cols: ['id', 'nom', 'couleur', 'emoji']
  },
  historique: {
    sheet: 'Historique',
    cols: ['id', 'date', 'type', 'libelle', 'details', 'valeur']
  }
};
var META_COLS = ['updatedAt', 'updatedBy', 'deleted', 'rev'];
var SYNC_SHEET = 'Synchronisation';
var SYNC_LOG_START_ROW = 6;
var SYNC_LOG_MAX = 300;

// ---------------------------------------------------------------------------
// Points d'entrée de l'application Web
// ---------------------------------------------------------------------------
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!p.action) {
    return HtmlService.createHtmlOutput(
      '<p style="font-family:sans-serif">✅ Le serveur Cuisine familiale fonctionne. ' +
      'Copiez cette URL dans les Réglages de l\'application.</p>');
  }
  return handle_(p);
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { body = {}; }
  return handle_(body);
}

function handle_(req) {
  try {
    checkToken_(req.token);
    var out;
    switch (req.action) {
      case 'ping': out = { version: 1, rev: getRev_(), serverTime: Date.now() }; break;
      case 'sync': out = sync_(req); break;
      case 'import': out = importRecipe_(req); break;
      case 'uploadPhoto': out = uploadPhoto_(req); break;
      default: throw new Error('Action inconnue : ' + req.action);
    }
    out.ok = true;
    return json_(out);
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function props_() { return PropertiesService.getScriptProperties(); }

function checkToken_(token) {
  var expected = props_().getProperty('TOKEN');
  if (!expected) throw new Error('Serveur non installé : exécutez la fonction "installer" dans Apps Script.');
  if (!token || String(token) !== expected) throw new Error('Jeton invalide. Vérifiez le jeton dans les Réglages.');
}

function ss_() {
  var id = props_().getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function getRev_() { return Number(props_().getProperty('REV') || 0); }

// ---------------------------------------------------------------------------
// SYNCHRONISATION
//  - Le client envoie ses modifications (changes) + le dernier numéro de
//    révision qu'il connaît (since).
//  - Chaque ligne écrite reçoit un numéro de révision croissant (rev).
//  - Conflits : la modification la plus récente (updatedAt) gagne.
//  - Le serveur renvoie toutes les lignes dont rev > since.
// ---------------------------------------------------------------------------
function sync_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var props = props_();
    var rev = Number(props.getProperty('REV') || 0);
    var changes = req.changes || [];
    var since = Number(req.since || 0);

    if (changes.length) {
      var byTable = {};
      changes.forEach(function (c) {
        if (!c || !c.table || !TABLES[c.table] || !c.row || !c.row.id) return;
        (byTable[c.table] = byTable[c.table] || []).push(c.row);
      });
      Object.keys(byTable).forEach(function (t) {
        rev = applyChanges_(t, byTable[t], rev);
      });
      props.setProperty('REV', String(rev));
      logSync_(req, changes.length, rev);
    }

    // Le client a un numéro plus grand que le serveur (serveur réinstallé) :
    // on lui demande de tout recharger.
    if (since > rev) return { rev: rev, reset: true, data: {}, serverTime: Date.now() };

    var data = {};
    if (since < rev) {
      Object.keys(TABLES).forEach(function (t) {
        var rows = readTable_(t, since);
        if (rows.length) data[t] = rows;
      });
    }
    return { rev: rev, data: data, serverTime: Date.now() };
  } finally {
    lock.releaseLock();
  }
}

function sheetFor_(table) {
  var def = TABLES[table];
  var ss = ss_();
  var sh = ss.getSheetByName(def.sheet);
  if (!sh) {
    sh = ss.insertSheet(def.sheet);
    prepareSheet_(sh, def.cols.concat(META_COLS));
  }
  return sh;
}

function headers_(sh) {
  var lastCol = sh.getLastColumn();
  if (lastCol === 0) return [];
  return sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
}

function cell_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') v = JSON.stringify(v);
  v = String(v);
  if (v.charAt(0) === '=') v = "'" + v; // jamais de formule injectée
  return v;
}

function applyChanges_(table, rows, rev) {
  var sh = sheetFor_(table);
  var headers = headers_(sh);

  // Ajoute les colonnes manquantes
  var missing = [];
  rows.forEach(function (r) {
    Object.keys(r).forEach(function (k) {
      if (headers.indexOf(k) < 0 && missing.indexOf(k) < 0) missing.push(k);
    });
  });
  if (missing.length) {
    sh.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    sh.getRange(1, headers.length + 1, sh.getMaxRows(), missing.length).setNumberFormat('@');
    headers = headers.concat(missing);
  }

  var idCol = headers.indexOf('id');
  var updCol = headers.indexOf('updatedAt');
  var revCol = headers.indexOf('rev');
  var lastRow = sh.getLastRow();
  var data = lastRow > 1 ? sh.getRange(2, 1, lastRow - 1, headers.length).getValues() : [];
  var index = {};
  data.forEach(function (r, i) { if (r[idCol] !== '') index[String(r[idCol])] = i; });

  rows.forEach(function (row) {
    var i = index[String(row.id)];
    if (i !== undefined) {
      var existingUpd = Number(data[i][updCol] || 0);
      if (Number(row.updatedAt || 0) < existingUpd) {
        // Version reçue plus ancienne : on garde le serveur, mais on "re-publie"
        // la ligne pour que l'appareil récupère la bonne version.
        data[i][revCol] = String(++rev);
        return;
      }
      rev++;
      data[i] = headers.map(function (h, c) {
        if (h === 'rev') return String(rev);
        return Object.prototype.hasOwnProperty.call(row, h) ? cell_(row[h]) : data[i][c];
      });
    } else {
      rev++;
      index[String(row.id)] = data.length;
      data.push(headers.map(function (h) { return h === 'rev' ? String(rev) : cell_(row[h]); }));
    }
  });

  if (data.length) {
    sh.getRange(2, 1, data.length, headers.length).setNumberFormat('@').setValues(data);
  }
  return rev;
}

function readTable_(table, since) {
  var sh = sheetFor_(table);
  var headers = headers_(sh);
  var lastRow = sh.getLastRow();
  if (lastRow < 2 || !headers.length) return [];
  var revCol = headers.indexOf('rev');
  var values = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var out = [];
  values.forEach(function (r) {
    if (!r[0]) return;
    if (Number(r[revCol] || 0) <= since) return;
    var o = {};
    headers.forEach(function (h, c) {
      var v = r[c];
      if (v instanceof Date) v = Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      o[h] = v === null || v === undefined ? '' : String(v);
    });
    out.push(o);
  });
  return out;
}

function logSync_(req, n, rev) {
  try {
    var sh = ss_().getSheetByName(SYNC_SHEET);
    if (!sh) return;
    sh.insertRowBefore(SYNC_LOG_START_ROW);
    sh.getRange(SYNC_LOG_START_ROW, 1, 1, 5).setValues([[
      Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'),
      String(req.user || ''), String(req.device || ''), n, rev
    ]]);
    var max = SYNC_LOG_START_ROW + SYNC_LOG_MAX;
    if (sh.getLastRow() > max) sh.deleteRows(max + 1, sh.getLastRow() - max);
  } catch (e) { /* le journal n'est jamais bloquant */ }
}

// ---------------------------------------------------------------------------
// Modification manuelle dans Google Sheets -> propagée aux téléphones
// (déclencheur installé automatiquement par installer())
// ---------------------------------------------------------------------------
function surModificationManuelle(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  var table = null;
  Object.keys(TABLES).forEach(function (t) { if (TABLES[t].sheet === sh.getName()) table = t; });
  if (!table) return;
  var firstRow = Math.max(2, e.range.getRow());
  var lastRow = e.range.getLastRow();
  if (lastRow < firstRow) return;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    var headers = headers_(sh);
    var idCol = headers.indexOf('id') + 1;
    var updCol = headers.indexOf('updatedAt') + 1;
    var byCol = headers.indexOf('updatedBy') + 1;
    var revCol = headers.indexOf('rev') + 1;
    if (!idCol || !updCol || !revCol) return;
    var props = props_();
    var rev = Number(props.getProperty('REV') || 0);
    for (var r = firstRow; r <= lastRow; r++) {
      var rowVals = sh.getRange(r, 1, 1, headers.length).getValues()[0];
      var empty = rowVals.every(function (v) { return v === '' || v === null; });
      if (empty) continue;
      if (!rowVals[idCol - 1]) sh.getRange(r, idCol).setValue(Utilities.getUuid());
      sh.getRange(r, updCol).setValue(String(Date.now()));
      if (byCol) sh.getRange(r, byCol).setValue('Google Sheets');
      sh.getRange(r, revCol).setValue(String(++rev));
    }
    props.setProperty('REV', String(rev));
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// IMPORT DE RECETTE DEPUIS UNE URL
// Le navigateur ne peut pas lire Marmiton & co (sécurité CORS) : c'est donc
// Google qui récupère la page, puis on lit les données "schema.org/Recipe"
// que ces sites publient pour Google.
// ---------------------------------------------------------------------------
function importRecipe_(req) {
  var url = String(req.url || '').trim();
  if (!/^https?:\/\//i.test(url)) throw new Error('URL invalide');
  var resp = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
      'Accept-Language': 'fr-FR,fr;q=0.9'
    }
  });
  var code = resp.getResponseCode();
  if (code >= 400) throw new Error('Le site a refusé la lecture (code ' + code + '). Essayez l\'import par texte.');
  var html = resp.getContentText();
  var recipe = extractRecipe_(html);
  recipe.source = url;
  if (req.savePhoto && recipe.image) {
    try { recipe.photo = savePhotoFromUrl_(recipe.image, recipe.nom); } catch (e) { recipe.photo = recipe.image; }
  } else {
    recipe.photo = recipe.image || '';
  }
  return { recipe: recipe };
}

function extractRecipe_(html) {
  var found = null;
  var re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  var m;
  while ((m = re.exec(html)) && !found) {
    var txt = m[1].trim();
    var obj = null;
    try { obj = JSON.parse(txt); } catch (e) {
      try { obj = JSON.parse(txt.replace(/[\u0000-\u001F]+/g, ' ')); } catch (e2) { obj = null; }
    }
    if (obj) found = findRecipe_(obj, 0);
  }

  var r = { nom: '', description: '', image: '', ingredients: [], etapes: [], portions: '', tempsPrep: '', tempsCuisson: '', categorie: '' };
  if (found) {
    r.nom = clean_(found.name);
    r.description = clean_(found.description);
    r.image = pickImage_(found.image);
    r.ingredients = toArray_(found.recipeIngredient || found.ingredients).map(clean_).filter(String);
    r.etapes = flattenInstructions_(found.recipeInstructions);
    r.portions = parseYield_(found.recipeYield);
    r.tempsPrep = isoMinutes_(found.prepTime);
    r.tempsCuisson = isoMinutes_(found.cookTime);
    if (!r.tempsPrep && !r.tempsCuisson && found.totalTime) r.tempsPrep = isoMinutes_(found.totalTime);
    r.categorie = clean_(toArray_(found.recipeCategory).join(', '));
    r.cuisine = clean_(toArray_(found.recipeCuisine).join(', '));
  }

  // Secours : microdonnées HTML (itemprop)
  if (!r.ingredients.length) {
    var ing = [];
    var reIng = /itemprop=["'](?:recipeIngredient|ingredients)["'][^>]*>([\s\S]*?)<\/(?:li|span|p|div)>/gi;
    while ((m = reIng.exec(html))) ing.push(clean_(m[1]));
    r.ingredients = ing.filter(String);
  }
  if (!r.etapes.length) {
    var st = [];
    var reSt = /itemprop=["']recipeInstructions["'][^>]*>([\s\S]*?)<\/(?:li|div|p|ol)>/gi;
    while ((m = reSt.exec(html))) st.push(clean_(m[1]));
    r.etapes = st.filter(String);
  }
  // Secours : balises Open Graph
  if (!r.nom) r.nom = metaContent_(html, 'og:title') || clean_((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
  if (!r.image) r.image = metaContent_(html, 'og:image');
  if (!r.description) r.description = metaContent_(html, 'og:description');
  return r;
}

function findRecipe_(obj, depth) {
  if (!obj || depth > 6) return null;
  if (Array.isArray(obj)) {
    for (var i = 0; i < obj.length; i++) { var f = findRecipe_(obj[i], depth + 1); if (f) return f; }
    return null;
  }
  if (typeof obj !== 'object') return null;
  var t = obj['@type'];
  if (t === 'Recipe' || (Array.isArray(t) && t.indexOf('Recipe') >= 0)) return obj;
  if (obj['@graph']) return findRecipe_(obj['@graph'], depth + 1);
  if (obj.mainEntity) return findRecipe_(obj.mainEntity, depth + 1);
  return null;
}

function toArray_(v) { return v === undefined || v === null ? [] : (Array.isArray(v) ? v : [v]); }

function pickImage_(img) {
  var a = toArray_(img);
  for (var i = 0; i < a.length; i++) {
    if (typeof a[i] === 'string' && a[i]) return a[i];
    if (a[i] && a[i].url) return String(a[i].url);
  }
  return '';
}

function flattenInstructions_(ins) {
  var out = [];
  (function walk(x) {
    if (!x) return;
    if (typeof x === 'string') {
      clean_(x).split(/\n+|(?:\s*\d+[\.\)]\s+)/).forEach(function (s) { s = s.trim(); if (s) out.push(s); });
      return;
    }
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x.itemListElement) { walk(x.itemListElement); return; }
    if (x.text) { out.push(clean_(x.text)); return; }
    if (x.name) out.push(clean_(x.name));
  })(ins);
  return out.filter(String);
}

function parseYield_(y) {
  var a = toArray_(y);
  for (var i = 0; i < a.length; i++) {
    var n = String(a[i]).match(/\d+/);
    if (n) return Number(n[0]);
  }
  return '';
}

function isoMinutes_(d) {
  if (!d) return '';
  var m = String(d).match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m) return '';
  var total = (Number(m[1] || 0) * 1440) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
  return total || '';
}

function metaContent_(html, prop) {
  var re = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]*content=["\']([^"\']*)["\']', 'i');
  var m = html.match(re);
  if (!m) {
    re = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + prop + '["\']', 'i');
    m = html.match(re);
  }
  return m ? clean_(m[1]) : '';
}

function clean_(s) {
  if (s === undefined || s === null) return '';
  s = String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ');
  s = decodeEntities_(s);
  return s.replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

function decodeEntities_(s) {
  var map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', ecirc: 'ê',
    agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', icirc: 'î', iuml: 'ï', ucirc: 'û', ugrave: 'ù', oelig: 'œ',
    deg: '°', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', hellip: '…', frac12: '½', frac14: '¼', frac34: '¾',
    Eacute: 'É', Egrave: 'È', Agrave: 'À', Ccedil: 'Ç', OElig: 'Œ' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, code) {
    if (code.charAt(0) === '#') {
      var n = code.charAt(1).toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return isNaN(n) ? all : String.fromCharCode(n);
    }
    return map[code] !== undefined ? map[code] : all;
  });
}

// ---------------------------------------------------------------------------
// PHOTOS : stockées dans un dossier Google Drive du compte familial
// ---------------------------------------------------------------------------
function photoFolder_() {
  var props = props_();
  var id = props.getProperty('PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recréé ci-dessous */ } }
  var f = DriveApp.createFolder('Cuisine familiale – Photos');
  props.setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}

function publishFile_(file) {
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
}

function uploadPhoto_(req) {
  if (!req.data) throw new Error('Photo manquante');
  var bytes = Utilities.base64Decode(String(req.data));
  if (bytes.length > 5 * 1024 * 1024) throw new Error('Photo trop lourde (5 Mo max)');
  var blob = Utilities.newBlob(bytes, req.mime || 'image/jpeg', (req.name || 'photo') + '.jpg');
  var file = photoFolder_().createFile(blob);
  return { url: publishFile_(file) };
}

function savePhotoFromUrl_(url, name) {
  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (resp.getResponseCode() >= 400) throw new Error('image inaccessible');
  var blob = resp.getBlob().setName((name || 'recette').slice(0, 60) + '.jpg');
  return publishFile_(photoFolder_().createFile(blob));
}

// ---------------------------------------------------------------------------
// INSTALLATION (à exécuter une seule fois depuis l'éditeur Apps Script)
// ---------------------------------------------------------------------------
function installer() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Ouvrez ce script depuis le Google Sheets (Extensions > Apps Script).');
  var props = props_();
  props.setProperty('SPREADSHEET_ID', ss.getId());
  if (!props.getProperty('REV')) props.setProperty('REV', '0');
  if (!props.getProperty('TOKEN')) props.setProperty('TOKEN', nouveauJeton_());

  Object.keys(TABLES).forEach(function (t) {
    var def = TABLES[t];
    var sh = ss.getSheetByName(def.sheet) || ss.insertSheet(def.sheet);
    if (sh.getLastColumn() === 0) prepareSheet_(sh, def.cols.concat(META_COLS));
  });

  var sync = ss.getSheetByName(SYNC_SHEET) || ss.insertSheet(SYNC_SHEET);
  ecrireInfosSync_(sync);

  // Supprime l'onglet vide "Feuille 1" / "Sheet1" s'il existe
  ['Feuille 1', 'Sheet1', 'Feuille1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });

  photoFolder_();

  // Déclencheur : modifications manuelles dans le tableur
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'surModificationManuelle') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('surModificationManuelle').forSpreadsheet(ss).onEdit().create();

  Logger.log('✅ Installation terminée.');
  Logger.log('🔑 Jeton à copier dans l\'application : ' + props.getProperty('TOKEN'));
  Logger.log('➡️ Étape suivante : Déployer > Nouveau déploiement > Application Web.');
}

function prepareSheet_(sh, cols) {
  sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#E3F1EA');
  sh.setFrozenRows(1);
  sh.getRange(1, 1, sh.getMaxRows(), Math.max(cols.length, 1)).setNumberFormat('@');
}

function ecrireInfosSync_(sh) {
  sh.getRange(1, 1, 4, 2).setValues([
    ['Jeton (token) de l\'application', props_().getProperty('TOKEN')],
    ['Révision actuelle', 'voir le journal ci-dessous'],
    ['Aide', 'Copiez le jeton dans Réglages > Connexion. Pour supprimer une ligne d\'un onglet, écrivez "oui" dans la colonne deleted.'],
    ['', '']
  ]);
  sh.getRange(1, 1, 3, 1).setFontWeight('bold');
  sh.getRange(SYNC_LOG_START_ROW - 1, 1, 1, 5)
    .setValues([['Date', 'Utilisateur', 'Appareil', 'Modifications reçues', 'Révision']])
    .setFontWeight('bold').setBackground('#E3F1EA');
  sh.setColumnWidth(1, 240);
  sh.setColumnWidth(2, 320);
}

function nouveauJeton_() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

/** Génère un nouveau jeton (les appareils devront saisir le nouveau). */
function regenererJeton() {
  props_().setProperty('TOKEN', nouveauJeton_());
  var sh = ss_().getSheetByName(SYNC_SHEET);
  if (sh) ecrireInfosSync_(sh);
  Logger.log('Nouveau jeton : ' + props_().getProperty('TOKEN'));
}

/** Menu dans Google Sheets */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🍲 Cuisine familiale')
    .addItem('Installer / réparer', 'installer')
    .addItem('Afficher le jeton', 'afficherJeton')
    .addItem('Générer un nouveau jeton', 'regenererJeton')
    .addToUi();
}

function afficherJeton() {
  SpreadsheetApp.getUi().alert('Jeton de l\'application :\n\n' + (props_().getProperty('TOKEN') || '(non installé)'));
}
