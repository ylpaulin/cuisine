# Guide d'installation pas à pas (débutant)

Durée : **environ 30 minutes, une seule fois**. Aucune compétence technique n'est nécessaire : il suffit de suivre les étapes dans l'ordre.
Coût : **0 €**, maintenant et plus tard.

Vous allez :

1. créer le **Google Sheets** qui contiendra vos données ;
2. y installer le **script** qui sert de « serveur » gratuit ;
3. mettre l'**application** en ligne sur GitHub Pages (hébergement gratuit) ;
4. l'**installer** sur vos téléphones et ordinateurs.

---

## Étape 0 — Le compte Google familial

Toute l'installation se fait avec le compte familial (exemple : `famille.nom@gmail.com`).

- Si vous ne l'avez pas encore : <https://accounts.google.com/signup> → créez un compte Gmail gratuit.
- Conseil : ouvrez une fenêtre de navigation où **seul ce compte** est connecté (sinon Google peut créer les fichiers sur votre compte personnel). Dans Chrome : menu ⋮ → *Nouvelle fenêtre de navigation privée*, puis connectez-vous au compte familial.

---

## Étape 1 — Créer le Google Sheets

1. Allez sur <https://sheets.google.com> (connecté au compte familial).
2. Cliquez sur **« Vide »** (nouvelle feuille).
3. En haut à gauche, renommez-la : **Cuisine familiale**.

Ne créez rien d'autre : le script créera lui-même tous les onglets.

---

## Étape 2 — Installer le script (le « serveur » gratuit)

1. Dans le Google Sheets, menu **Extensions → Apps Script**. Un nouvel onglet s'ouvre.
2. Vous voyez un fichier `Code.gs` contenant `function myFunction() { }`. **Effacez tout** son contenu.
3. Ouvrez le fichier `Code.gs` de ce projet, **copiez tout** son contenu et **collez-le** dans l'éditeur.
4. Cliquez sur l'icône **💾 Enregistrer** (ou Ctrl+S / Cmd+S).
5. En haut, dans la liste déroulante à côté de « Déboguer », choisissez la fonction **`installer`**, puis cliquez sur **▶ Exécuter**.
6. Google demande une autorisation (c'est normal, le script doit accéder à *votre* Google Sheets et *votre* Drive) :
   - **Examiner les autorisations** → choisissez le compte familial ;
   - un écran « Google n'a pas validé cette application » apparaît (c'est votre propre script, pas une application tierce) : cliquez sur **Paramètres avancés** → **Accéder à Cuisine familiale (non sécurisé)** → **Autoriser**.
7. En bas, le journal d'exécution affiche `✅ Installation terminée` et un **jeton**.

Retournez sur l'onglet du Google Sheets : les onglets *Recettes, Ingrédients, Menus, Liste de courses, Stock, Utilisateurs, Historique, Synchronisation* ont été créés. Le **jeton** est aussi écrit en haut de l'onglet **Synchronisation** (cellule B1).

> 🔑 Le jeton est le « mot de passe » de l'application. Ne le publiez nulle part.

### Publier le script en « application Web »

1. Dans Apps Script, en haut à droite : **Déployer → Nouveau déploiement**.
2. Cliquez sur la roue ⚙️ à côté de « Sélectionner le type » → **Application Web**.
3. Remplissez :
   - Description : `Cuisine familiale`
   - **Exécuter en tant que : Moi** (le compte familial)
   - **Qui a accès : Tout le monde**
4. **Déployer**. (Si Google redemande l'autorisation, acceptez comme ci-dessus.)
5. Copiez l'**URL de l'application Web** (elle se termine par `/exec`). Gardez-la de côté avec le jeton, par exemple dans une note.

> « Tout le monde » signifie que l'adresse est joignable sans compte Google : c'est ce qui permet à l'application de fonctionner sans connexion compliquée. Vos données restent protégées par le jeton : sans lui, le script refuse toute lecture et toute écriture.

---

## Étape 3 — Mettre l'application en ligne sur GitHub Pages (gratuit)

1. Créez un compte gratuit sur <https://github.com/signup> (vous pouvez utiliser l'adresse du compte familial).
2. Une fois connecté, cliquez sur **+** (en haut à droite) → **New repository**.
   - Repository name : `cuisine` (ce nom apparaîtra dans l'adresse)
   - Cochez **Public** (obligatoire pour GitHub Pages gratuit ; **aucune donnée personnelle n'est dans ces fichiers** : vos recettes restent dans votre Google Sheets)
   - Cliquez sur **Create repository**.
3. Sur la page du dépôt vide, cliquez sur le lien **« uploading an existing file »**.
4. Décompressez l'archive, ouvrez le dossier `cuisine-familiale`, **sélectionnez tous les fichiers** qu'il contient et **glissez-les** dans la page GitHub (fonctionne aussi depuis l'iPhone avec « choose your files »).
   - Tous les fichiers sont au même niveau, sans sous-dossier : `index.html` doit être directement à la racine du dépôt.
5. En bas, cliquez sur **Commit changes**.
6. Allez dans **Settings** (onglet du dépôt) → **Pages** (menu de gauche).
   - Source : **Deploy from a branch**
   - Branch : **main** et dossier **/ (root)** → **Save**.
7. Patientez 1 à 2 minutes puis rafraîchissez : l'adresse apparaît, du type
   **`https://votre-nom.github.io/cuisine/`**

> Alternative : Netlify (gratuit). Sur <https://app.netlify.com/drop>, glissez le dossier `cuisine-familiale` (depuis un ordinateur) : une adresse est créée immédiatement.

---

## Étape 4 — Premier lancement et connexion

1. Ouvrez l'adresse GitHub Pages sur votre téléphone.
2. Collez l'**URL de l'application Web** (étape 2) et le **jeton**, puis **Se connecter**.
3. Indiquez votre prénom et choisissez un avatar.

### Pour votre conjoint(e) : un simple lien

Dans l'application : **Réglages → Installer sur un autre téléphone → Partager le lien**. Envoyez-le par SMS ou WhatsApp. En l'ouvrant, l'application se connecte toute seule ; il ne reste qu'à saisir son prénom.

(Le lien contient le jeton : envoyez-le uniquement en privé.)

---

## Étape 5 — Installer l'application sur l'écran d'accueil

| Appareil | Comment faire |
|---|---|
| **Android** (Chrome) | Ouvrir l'adresse → menu ⋮ → **Installer l'application** (ou *Ajouter à l'écran d'accueil*). |
| **iPhone / iPad** (Safari obligatoire) | Ouvrir l'adresse dans **Safari** → bouton **Partager** (carré avec flèche) → **Sur l'écran d'accueil** → Ajouter. |
| **Windows** (Chrome ou Edge) | Ouvrir l'adresse → icône **Installer** à droite de la barre d'adresse (ou menu → *Applications → Installer*). |
| **Mac** | Chrome : icône **Installer** dans la barre d'adresse. Safari (macOS 14+) : menu **Fichier → Ajouter au Dock**. |

L'application s'ouvre alors en plein écran, avec son icône, comme une application classique.

> **Particularité iPhone** : l'application ajoutée à l'écran d'accueil ne partage pas ses données avec Safari. À sa première ouverture, elle affiche donc à nouveau l'écran de connexion : **copiez le lien de configuration** (reçu par SMS/WhatsApp, ou *Réglages → Copier* sur un appareil déjà connecté) et **collez-le dans le champ « URL »** : les deux champs se remplissent tout seuls. Ensuite, utilisez uniquement l'icône de l'écran d'accueil.

---

## Utilisation au quotidien

- **Synchronisation automatique** : à l'ouverture, toutes les 30 secondes quand l'application est affichée, après chaque modification et au retour du réseau. La pastille en haut indique l'état : *À jour*, *En attente*, *Hors ligne*. Touchez-la pour forcer une synchronisation.
- **Sans réseau** (au supermarché, au sous-sol…) : tout fonctionne. Les modifications sont envoyées dès le retour de la connexion.
- **Import d'une recette** : *Recettes → Ajouter → Importer depuis un site*, collez l'adresse. Sur Android, vous pouvez aussi utiliser le bouton **Partager** du navigateur → *Cuisine*.
- **Scanner** : bouton *Scanner* dans *Stock* ou *Courses*. Autorisez l'accès à la caméra la première fois.
- **Fin des courses** : *Courses → Terminer les courses* archive la liste et range les articles achetés dans le stock.
- **Modifier directement dans Google Sheets** : possible pour corriger une valeur (stock, ingrédients…). Le changement apparaît sur les téléphones à la synchronisation suivante. Pour supprimer une ligne, écrivez **oui** dans la colonne `deleted` au lieu d'effacer la ligne.

---

## Mettre à jour l'application plus tard

- **Fichiers de l'application** : sur GitHub, ouvrez le dépôt → *Add file → Upload files* → glissez les fichiers modifiés → *Commit changes*. Déposez les nouveaux fichiers : ceux qui portent le même nom sont remplacés. Pensez à changer `VERSION` dans `sw.js` (ex. `v1.0.1`) : les téléphones afficheront « Nouvelle version disponible ».
- **Script Apps Script** : collez le nouveau code, enregistrez, puis **Déployer → Gérer les déploiements → ✏️ → Version : Nouvelle version → Déployer**. L'URL ne change pas : rien à refaire sur les téléphones.

---

## En cas de problème

| Symptôme | Solution |
|---|---|
| La page s'affiche en texte brut, sans couleurs ni champs | Un fichier manque dans le dépôt GitHub : vérifiez que tous les fichiers de l'archive sont bien à la racine (notamment `app.css` et `app.js`). |
| « Jeton invalide » | Recopiez le jeton depuis l'onglet *Synchronisation* (cellule B1) ou le menu **🍲 Cuisine familiale → Afficher le jeton** du Google Sheets. |
| « Réponse inattendue du serveur » | L'URL doit se terminer par `/exec`, et le déploiement doit être en **Qui a accès : Tout le monde**. |
| « Serveur non installé » | Exécutez à nouveau la fonction `installer` dans Apps Script. |
| Une modification du script n'est pas prise en compte | Créez une **nouvelle version** du déploiement (voir ci-dessus). |
| L'import d'un site échoue | Certains sites bloquent la lecture automatique ou changent leur format. Copiez le texte de la recette et utilisez **Coller un texte**. |
| Le scanner ne démarre pas sur iPhone | Autorisez la caméra (Réglages iOS → Safari → Caméra). Le code-barres peut toujours être saisi à la main. |
| Les données ont l'air incomplètes | *Réglages → Tout recharger*. |
| Le jeton a fuité | Menu **🍲 Cuisine familiale → Générer un nouveau jeton**, puis saisissez-le dans *Réglages* sur chaque appareil. |

---

## Sauvegarde

Vos données sont dans **votre** Google Sheets : Google en conserve l'historique des versions (*Fichier → Historique des versions*). En complément, *Réglages → Sauvegarde → Exporter* télécharge un fichier JSON complet, que *Restaurer* permet de réimporter.
