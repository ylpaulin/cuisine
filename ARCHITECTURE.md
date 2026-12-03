# Architecture technique

## Vue d'ensemble

```
 Téléphone / ordinateur (PWA)                         Compte Google familial
 ┌──────────────────────────────────┐   HTTPS (JSON)   ┌───────────────────────────────┐
 │ HTML / CSS / JavaScript natif    │ ───────────────▶ │ Google Apps Script            │
 │  • IndexedDB  (toutes les données│ ◀─────────────── │  (application Web, gratuite)  │
 │    en local → hors ligne)        │                  │   • sync / import / photos    │
 │  • file d'attente des modifs     │                  └──────────────┬────────────────┘
 │  • Service worker (cache)        │                                 │
 └──────────┬───────────────────────┘                 ┌───────────────▼────────────────┐
            │ HTTPS                                    │ Google Sheets (base de données)│
            ▼                                          │ Google Drive (photos)          │
 Open Food Facts (gratuit, sans clé)                   └────────────────────────────────┘
 GitHub Pages (hébergement des fichiers, gratuit)
```

| Brique | Rôle | Coût | Pérennité |
|---|---|---|---|
| GitHub Pages / Netlify | Héberge les fichiers statiques | 0 € | Fichiers statiques : déplaçables vers n'importe quel hébergeur en quelques minutes |
| Google Sheets | Base de données lisible et modifiable à la main | 0 € (compte Gmail) | Export possible à tout moment (xlsx, csv) + sauvegarde JSON intégrée |
| Google Apps Script | « Serveur » : synchronisation, import d'URL, photos | 0 € | Service Google existant depuis 2009 ; quotas gratuits largement suffisants pour un foyer |
| Open Food Facts | Produits, Nutri-Score, valeurs nutritionnelles | 0 € (base libre ODbL) | Projet associatif ; l'appli fonctionne sans (saisie manuelle, base intégrée) |
| html5-qrcode | Scan sur iPhone/Firefox (Android utilise le détecteur natif) | 0 € (Apache 2.0) | Chargée à la demande ; copie locale possible dans `/vendor` |

Aucun framework, aucune étape de compilation, aucune dépendance npm : les fichiers sont servis tels quels.

## Organisation des dossiers

```
cuisine-familiale/
├── index.html               Coquille de l'application (barre de navigation, zone d'affichage)
├── manifest.webmanifest     Manifest PWA (nom, icônes, raccourcis, partage Android)
├── sw.js                    Service worker (hors ligne, cache des photos)
├── .nojekyll                Indique à GitHub Pages de servir les fichiers tels quels
├── css/app.css              Styles (mobile d'abord, thème clair/sombre)
├── icons/                   Icônes de l'application (PNG + SVG)
├── vendor/                  (optionnel) copie locale de la bibliothèque de scan
├── js/
│   ├── app.js               Démarrage, navigation (routeur #/…), pastille de synchro, mises à jour
│   ├── db.js                Stockage local IndexedDB + cache mémoire + file d'attente + réglages
│   ├── sync.js              Synchronisation avec Apps Script, import d'URL, envoi de photos
│   ├── schema.js            Tables, champs, catégories, zones, conversions Sheets <-> JS
│   ├── units.js             Lecture des quantités ("500 g de…"), unités, fusion des doublons
│   ├── parser.js            Analyse d'une recette collée en texte / importée d'un site
│   ├── nutrition.js         Référentiel aliments, conversion en grammes, calcul nutritionnel
│   ├── off.js               Client Open Food Facts (code-barres, recherche)
│   ├── scanner.js           Caméra + lecture de codes-barres
│   ├── shopping.js          Liste depuis le menu, déduction du stock, fin des courses
│   ├── insights.js          Suggestions anti-gaspillage, statistiques du tableau de bord
│   ├── ui.js                Composants partagés (cartes, étoiles, sélecteur de recette…)
│   ├── utils.js             Dates, icônes, fenêtres, notifications
│   ├── data/aliments.js     Base intégrée (~110 aliments : nutrition, rayon, poids/pièce) + idées
│   └── views/               Un fichier par écran
│       ├── home.js          Accueil + tableau de bord familial
│       ├── recipes.js       Liste, fiche, formulaire, import
│       ├── planner.js       Menu de la semaine
│       ├── courses.js       Liste de courses
│       ├── stock.js         Stock (placard / frigo / congélateur)
│       ├── product.js       Fiche d'un produit scanné
│       ├── suggestions.js   « Que cuisiner avec mon stock ? »
│       ├── history.js       Menus, listes et produits passés
│       ├── ingredient-ref.js Fiche nutritionnelle d'un ingrédient
│       ├── settings.js      Réglages
│       └── welcome.js       Premier lancement
├── apps-script/
│   ├── Code.gs              Code à coller dans Apps Script
│   └── appsscript.json      Manifest Apps Script (facultatif)
└── docs/
    ├── GUIDE-INSTALLATION.md
    └── ARCHITECTURE.md
```

## Schéma Google Sheets

Chaque onglet a une ligne d'en-têtes ; une ligne = un élément. Les colonnes techniques communes sont :

| Colonne | Rôle |
|---|---|
| `id` | Identifiant unique (créé par l'appareil) |
| `updatedAt` | Date de dernière modification (millisecondes) – sert à résoudre les conflits |
| `updatedBy` | Identifiant de la personne (onglet Utilisateurs) ou « Google Sheets » |
| `deleted` | `oui` = supprimé (suppression « douce », propagée à tous les appareils) |
| `rev` | Numéro de révision attribué par le serveur (croissant) |

Les champs marqués JSON contiennent une liste ou un objet (lisible, mais à modifier avec précaution à la main).

### Recettes
| Colonne | Type | Exemple |
|---|---|---|
| nom | texte | Gratin dauphinois |
| description | texte | |
| categories | JSON | `["plat","vegetarien"]` (entree, plat, dessert, petit-dejeuner, aperitif, vegetarien, monde, batch) |
| photo | URL | lien Google Drive ou du site d'origine |
| difficulte | texte | Très facile / Facile / Moyen / Difficile |
| tempsPrep, tempsCuisson | nombre (min) | 20 |
| portions | nombre | 6 |
| ingredients | JSON | `[{"q":500,"u":"g","n":"pommes de terre"}]` – q = quantité, u = unité, n = nom |
| etapes | JSON | `["Préchauffer le four…","…"]` |
| notes | JSON | `{"astuces":"…","conseils":"…","variantes":"…"}` |
| favori | oui/vide | |
| note | 0–5 | 4 |
| source | URL | adresse d'origine |
| creeLe | date ISO | |

Unités reconnues : `g kg mg ml cl dl l cs cc pincee gousse tranche sachet boite pot botte brin feuille noix poignee bouquet carre barquette paquet bocal verre tasse`, vide = pièce(s).

### Ingrédients (référentiel personnalisé)
`nom, rayon, kcal, proteines, glucides, lipides, fibres, sel` (pour 100 g), `poidsUnite` (g par pièce), `densite` (g/ml), `codeBarres, marque, source` (perso / openfoodfacts).
Complète et remplace, au besoin, la base intégrée `js/data/aliments.js`.

### Menus
`date` (AAAA-MM-JJ), `repas` (dejeuner/diner), `recetteId`, `libelle` (texte libre : « Restes », « Restaurant »), `portions`.
L'`id` vaut `date_repas` : un seul repas par créneau, ce qui évite les doublons entre appareils.

### Liste de courses
`nom, quantite, unite, rayon, coche, origine` (menu / recette / manuel / scan / stock), `note` (ex. « déjà 1 l en stock »).

### Stock
`nom, zone` (placard / frigo / congel), `quantite, unite, ajouteLe, dlc` (facultative), `codeBarres, marque, photo, nutriscore, nutrition` (JSON pour 100 g), `allergenes, prix`.

### Utilisateurs
`nom, couleur, emoji` — uniquement pour savoir qui a modifié quoi (pas de mot de passe).

### Historique
`date, type, libelle, details` (JSON), `valeur` (€)
- `courses` : liste archivée (`details.items`)
- `consomme` : produit sorti du stock (`details.avantDlc` = consommé avant la date limite)
- `jete` : produit jeté

Les menus passés restent dans l'onglet Menus : ils constituent l'historique des menus et le décompte des recettes les plus cuisinées.

### Synchronisation
Jeton (cellule B1) et journal des 300 dernières synchronisations (date, personne, appareil, nombre de modifications, révision).

## Protocole de synchronisation

Approche « hors ligne d'abord » :

1. **Écriture locale immédiate** : chaque modification est écrite dans IndexedDB, horodatée (`updatedAt`) et ajoutée à une file d'attente (`outbox`). L'écran est mis à jour sans attendre le réseau.
2. **Envoi + réception en un seul appel** : `POST {action:"sync", token, since: <dernière révision connue>, changes:[{table,row}]}`.
3. **Côté serveur** (verrou `LockService` : un seul appel à la fois) :
   - pour chaque ligne reçue : si elle est plus récente (`updatedAt`) que celle du tableur → écrite, avec une nouvelle révision `rev` ; sinon ignorée (la version du serveur est renvoyée) ;
   - renvoie toutes les lignes dont `rev > since`, et la nouvelle révision.
4. **Côté appareil** : les lignes reçues remplacent les lignes locales, sauf si une modification locale plus récente est encore en attente. La file d'attente est vidée pour les lignes envoyées (si elles n'ont pas été remodifiées entre-temps).
5. **Déclenchement** : au démarrage, toutes les 30 s quand l'application est visible, 1,2 s après une modification, au retour du réseau (`online`) et quand l'application revient au premier plan.

Conflits : « la dernière modification gagne », ligne par ligne. Pour un foyer de deux personnes, c'est simple et prévisible.
Modifications faites directement dans Google Sheets : un déclencheur `onEdit` installé par le script met à jour `updatedAt` et `rev` ; elles sont donc propagées aux téléphones.
Suppressions : jamais physiques (colonne `deleted`), pour qu'un appareil resté hors ligne longtemps apprenne aussi les suppressions.

Pourquoi `Content-Type: text/plain` ? Apps Script ne répond pas aux requêtes de pré-vérification CORS (OPTIONS) ; une requête « simple » en `text/plain` les évite, et la réponse d'Apps Script autorise toutes les origines.

## Import de recettes depuis une URL

Le navigateur ne peut pas lire directement Marmiton & co (politique CORS). L'application demande donc au script Apps Script de lire la page (`UrlFetchApp`). Le script extrait les **données structurées schema.org/Recipe** (JSON-LD) que ces sites publient pour les moteurs de recherche : titre, ingrédients, étapes, portions, temps, photo. Secours : microdonnées HTML, puis balises Open Graph. Les lignes d'ingrédients sont ensuite découpées (quantité, unité, nom) par `units.js`, et la photo est copiée dans Google Drive (option) pour ne pas dépendre du site.

Limite assumée : si un site bloque les robots ou change de format, l'import par **texte collé** prend le relais.

## Scan de codes-barres

1. **Détecteur natif `BarcodeDetector`** (Chrome/Edge Android, ChromeOS…) : rapide, sans bibliothèque.
2. Sinon (**iPhone/Safari**, Firefox) : bibliothèque libre **html5-qrcode**, chargée seulement au premier scan, depuis `vendor/` si vous l'y avez copiée, sinon depuis le CDN gratuit unpkg ; ensuite mise en cache par le service worker.
3. Toujours : **saisie manuelle** du code.

Le code est ensuite recherché dans Open Food Facts (`/api/v2/product/{code}.json`) : nom, marque, photo, Nutri-Score, kcal, protéines, glucides, lipides, fibres, sel, allergènes. Le produit peut être ajouté au stock, à la liste de courses ou à une recette (ses valeurs nutritionnelles alimentent alors l'onglet Ingrédients).

## Calcul nutritionnel

Pour chaque ingrédient d'une recette :
1. **Identification** : onglet *Ingrédients* (prioritaire), sinon base intégrée (~110 aliments courants, alias compris : « blanc de poulet » → poulet, « spaghetti » → pâtes…).
2. **Conversion en grammes** : masse directe ; volume × densité (c. à soupe = 15 ml, c. à café = 5 ml) ; pièce × poids moyen (œuf 55 g, oignon 100 g…) ; unités usuelles (gousse 5 g, sachet ~10 g…).
3. **Somme** des valeurs pour 100 g × grammes / 100 → total recette et par portion ; répartition énergétique protéines (4 kcal/g), glucides (4 kcal/g), lipides (9 kcal/g) affichée en anneau.
4. Les ingrédients non identifiés sont listés : un toucher ouvre leur fiche, avec **recherche Open Food Facts** pour compléter les valeurs.

Un pourcentage « calculé » indique la part des ingrédients pris en compte. Valeurs indicatives, pas un suivi médical.

## Liste de courses

1. Ingrédients de tous les repas de la semaine, mis à l'échelle (`portions du repas / portions de la recette`).
2. **Fusion des doublons** par nom normalisé (accents, pluriels, articles) : 500 g + 300 g de farine = 800 g ; unités compatibles converties (g/kg, ml/cl/l) ; « 2 oignons » + « 100 g d'oignon » fusionnés via le poids moyen.
3. **Déduction du stock** (rapprochement par aliment de référence : « pâtes penne » en stock couvre « spaghetti » de la recette).
4. Arrondi à une quantité achetable, classement par **rayon** (ordre d'un parcours de magasin).
5. Les articles ajoutés à la main sont conservés lors d'une nouvelle génération.

« Terminer les courses » archive les articles cochés dans l'Historique et peut les ranger automatiquement dans le stock (zone devinée selon le rayon).

## Sécurité et confidentialité

- Les fichiers publiés sur GitHub ne contiennent **aucune donnée ni aucun secret** : l'URL et le jeton sont saisis dans l'application et stockés uniquement sur chaque appareil.
- Le script refuse tout appel sans le bon jeton. Pour le changer : menu *🍲 Cuisine familiale → Générer un nouveau jeton*.
- Les photos envoyées sont stockées dans le Drive familial et partagées « toute personne disposant du lien » (nécessaire à leur affichage dans l'application) : ne mettez pas de photos privées dans les recettes.
- Niveau de sécurité adapté à des recettes et des listes de courses familiales ; ne stockez pas d'informations sensibles dans l'application.

## Limites connues et pistes d'évolution

- Quotas gratuits Apps Script : très au-delà des besoins d'un foyer (quelques centaines d'appels par jour). Détail : <https://developers.google.com/apps-script/guides/services/quotas>.
- Délai de synchronisation : quelques secondes à 30 s entre deux téléphones ouverts (pas de notification push, par choix de simplicité et de gratuité).
- Le BarcodeDetector natif n'existe pas sur iPhone : la bibliothèque de secours est un peu moins rapide.
- Évolutions possibles : décompte automatique du stock quand une recette est cuisinée, prix moyens par produit, plusieurs listes (drive, marché), impression du menu de la semaine.
