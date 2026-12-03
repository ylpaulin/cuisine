# 🍲 Cuisine familiale

Application familiale de recettes, menus, stock et liste de courses.
**Installable sur Android, iPhone, Windows et Mac, utilisable hors ligne, synchronisée entre les membres du foyer, et gratuite à vie** (GitHub Pages + Google Sheets + Google Apps Script + Open Food Facts).

## Fonctionnalités

- **Recettes** : photo, catégories, difficulté, temps, portions, ingrédients, étapes, astuces/conseils/variantes, favoris, notes, filtres et recherche
- **Import automatique** depuis Marmiton, 750g, Cuisine AZ, Journal des Femmes, Chefclub… (adresse de la page) ou depuis un **texte collé**
- **Menu de la semaine** (déjeuner/dîner), duplication de semaine
- **Liste de courses générée** : doublons fusionnés, quantités additionnées, stock déduit, tri par rayon ; cases à cocher, avancement en %
- **Stock** placard / réfrigérateur / congélateur avec dates limites
- **Scan de codes-barres** + fiche Open Food Facts (Nutri-Score, nutrition, allergènes)
- **Calcul nutritionnel** par recette et par portion, répartition protéines/glucides/lipides
- **Ajustement des portions** (ingrédients, calories, liste de courses)
- **Suggestions anti-gaspillage** selon le stock
- **Historique** et **tableau de bord familial**

## Installation

👉 Suivez le guide pas à pas : [GUIDE-INSTALLATION.md](GUIDE-INSTALLATION.md)

En bref :
1. Créez un Google Sheets avec le compte familial, collez le contenu de `Code.gs` dans *Extensions → Apps Script*, exécutez `installer`, puis déployez en **Application Web** (Exécuter en tant que : Moi ; Accès : Tout le monde).
2. Déposez tous les fichiers (à plat, sans dossier) sur GitHub et activez **GitHub Pages** (branche `main`, dossier racine).
3. Ouvrez l'adresse, collez l'URL `/exec` et le jeton, puis installez l'application sur l'écran d'accueil.

## Documentation technique

[ARCHITECTURE.md](ARCHITECTURE.md) : architecture, schéma Google Sheets, protocole de synchronisation, import, scan, calcul nutritionnel.

## Essai en local

```bash
cd cuisine-familiale
python3 -m http.server 8080
# puis ouvrir http://localhost:8080
```
(Le scan par caméra exige `https` ou `localhost`.)

## Licences et crédits

- Code : libre d'utilisation pour votre famille.
- Données produits : © contributeurs [Open Food Facts](https://world.openfoodfacts.org), licence ODbL.
- Scan sur iPhone : [html5-qrcode](https://github.com/mebjas/html5-qrcode), licence Apache 2.0.
- Valeurs nutritionnelles intégrées : ordres de grandeur indicatifs, inspirés des tables publiques (CIQUAL/ANSES).
