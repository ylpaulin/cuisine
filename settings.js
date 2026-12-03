// Réglages : connexion Google Sheets, partage de la configuration, profil, préférences, sauvegarde

import { store, settings, saveSettings } from '../db.js';
import { TABLES } from '../schema.js';
import { testConnection, sync, status, isConfigured } from '../sync.js';
import { esc, icon, toast, openSheet, confirmBox, num, formData } from '../utils.js';
import { setBusy } from '../ui.js';
import { profileForm } from './welcome.js';

const VERSION = '1.0.0';

function setupLink() {
  const base = location.origin + location.pathname;
  return `${base}#/bienvenue?api=${encodeURIComponent(settings.apiUrl)}&token=${encodeURIComponent(settings.token)}`;
}

function draw(el) {
  const me = store.get('utilisateurs', settings.userId);
  const last = status.lastSync ? new Date(status.lastSync).toLocaleString('fr-FR') : 'jamais';
  el.innerHTML = `
    <section class="card">
      <div class="card-head"><h2>${icon('cloud', 20)} Google Sheets</h2>
        <span class="badge ${isConfigured() ? (status.state === 'error' ? 'danger' : 'ok') : 'warn'}">${isConfigured() ? (status.state === 'error' ? 'Erreur' : 'Connecté') : 'Non connecté'}</span></div>
      ${status.error ? `<p class="small" style="color:var(--danger)">${esc(status.error)}</p>` : ''}
      <form data-conn>
        <label class="field"><span>URL de l'application Web (Apps Script)</span><input name="api" type="url" value="${esc(settings.apiUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
        <label class="field"><span>Jeton</span><input name="token" type="password" value="${esc(settings.token)}" autocomplete="off"></label>
        <div class="btn-row"><button class="btn primary small" type="submit">Enregistrer et tester</button>
          <button class="btn small" type="button" data-action="sync">${icon('refresh', 16)} Synchroniser</button>
          <button class="btn ghost small" type="button" data-action="full">Tout recharger</button></div>
      </form>
      <p class="tiny muted" style="margin-top:10px">Dernière synchronisation : ${last} · ${store.pendingCount()} modification(s) en attente</p>
    </section>

    ${isConfigured() ? `<section class="card">
      <div class="card-head"><h2>${icon('users', 20)} Installer sur un autre téléphone</h2></div>
      <p class="small muted">Envoyez ce lien à votre conjoint(e) (SMS, WhatsApp…) : en l'ouvrant, l'application se configure toute seule. Il contient la clé d'accès : ne le partagez qu'au sein du foyer.</p>
      <div class="btn-row"><button class="btn soft small" data-action="share-link">${icon('share', 16)} Partager le lien</button><button class="btn ghost small" data-action="copy-link">${icon('copy', 16)} Copier</button></div>
    </section>` : ''}

    <section class="card">
      <div class="card-head"><h2>Profil</h2></div>
      <p>Cet appareil est utilisé par : <b>${me ? esc((me.emoji || '') + ' ' + me.nom) : '—'}</b></p>
      <div class="btn-row"><button class="btn small" data-action="profile">Changer / ajouter une personne</button>${me ? '<button class="btn ghost small" data-action="rename">Renommer</button>' : ''}</div>
    </section>

    <section class="card">
      <div class="card-head"><h2>Préférences</h2></div>
      <form data-prefs>
        <div class="row">
          <label class="field"><span>Personnes par défaut</span><input name="portionsDefaut" type="number" min="1" value="${settings.portionsDefaut}"></label>
          <label class="field"><span>Valeur moyenne d'un produit (€)</span><input name="valeurProduit" inputmode="decimal" value="${settings.valeurProduit}"></label>
        </div>
        <label class="field"><span>Thème</span><select name="theme">
          <option value="auto" ${settings.theme === 'auto' ? 'selected' : ''}>Automatique</option>
          <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Clair</option>
          <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Sombre</option></select></label>
        <label class="field"><span>Nom de cet appareil</span><input name="deviceName" value="${esc(settings.deviceName)}"></label>
        <label class="check"><input type="checkbox" name="deduireStock" ${settings.deduireStock ? 'checked' : ''}> Déduire le stock en générant la liste de courses</label>
        <label class="check"><input type="checkbox" name="savePhotos" ${settings.savePhotos ? 'checked' : ''}> Copier les photos des recettes importées dans Google Drive</label>
      </form>
    </section>

    <section class="card">
      <div class="card-head"><h2>Sauvegarde</h2></div>
      <p class="small muted">Vos données sont déjà dans Google Sheets. Vous pouvez aussi télécharger une copie complète (fichier JSON).</p>
      <div class="btn-row">
        <button class="btn small" data-action="export">${icon('download', 16)} Exporter</button>
        <label class="btn small">${icon('upload', 16)} Restaurer<input type="file" accept="application/json,.json" data-import hidden></label>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>À propos</h2></div>
      <p class="small muted">Cuisine familiale v${VERSION} · Données nutritionnelles : base intégrée indicative et <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> (licence ODbL). Aucun coût, aucun compte tiers : tout reste dans votre Google Drive.</p>
      <div class="btn-row"><a class="btn ghost small" href="#/historique">${icon('history', 16)} Historique</a></div>
    </section>`;
}

export default {
  nav: 'reglages',
  title: 'Réglages',
  back: '#/accueil',
  live: false,
  render(el) {
    draw(el);
    const rebind = () => {
      el.querySelector('[data-conn]').onsubmit = async e => {
        e.preventDefault();
        const f = e.target;
        const btn = f.querySelector('[type=submit]');
        setBusy(btn, true);
        const api = f.api.value.trim(), token = f.token.value.trim();
        try {
          await testConnection(api, token);
          const changed = api !== settings.apiUrl;
          saveSettings({ apiUrl: api, token });
          await sync({ full: changed });
          toast('Connexion réussie ✓');
          draw(el); rebind();
        } catch (err) {
          toast(err.message, { type: 'error', duration: 7000 });
          setBusy(btn, false);
        }
      };
      el.querySelector('[data-prefs]').onchange = () => {
        const d = formData(el.querySelector('[data-prefs]'));
        saveSettings({
          portionsDefaut: num(d.portionsDefaut) || 2, valeurProduit: num(d.valeurProduit) ?? 0,
          theme: d.theme, deviceName: d.deviceName, deduireStock: d.deduireStock, savePhotos: d.savePhotos
        });
        toast('Préférences enregistrées');
      };
      const imp = el.querySelector('[data-import]');
      imp.onchange = async () => {
        const file = imp.files[0];
        if (!file) return;
        try {
          const json = JSON.parse(await file.text());
          if (json.app !== 'cuisine-familiale' || !json.data) throw new Error('Fichier non reconnu');
          const n = Object.values(json.data).reduce((s, a) => s + a.length, 0);
          if (!(await confirmBox(`Restaurer ${n} éléments ? Les éléments existants portant le même identifiant seront remplacés.`, { ok: 'Restaurer' }))) return;
          for (const [t, rows] of Object.entries(json.data)) {
            if (!TABLES[t]) continue;
            for (const r of rows) await store.put(t, r);
          }
          toast('Sauvegarde restaurée ✓');
        } catch (err) { toast('Restauration impossible : ' + err.message, { type: 'error' }); }
        imp.value = '';
      };
    };
    rebind();

    el.onclick = async e => {
      const a = e.target.closest('[data-action]');
      if (!a) return;
      switch (a.dataset.action) {
        case 'sync':
          setBusy(a, true);
          await sync();
          setBusy(a, false);
          toast(status.state === 'error' ? status.error : 'Synchronisé ✓', status.state === 'error' ? { type: 'error' } : {});
          draw(el); rebind();
          break;
        case 'full':
          if (!(await confirmBox('Recharger toutes les données depuis Google Sheets ? (Les modifications en attente sont conservées.)', { ok: 'Recharger' }))) return;
          await sync({ full: true });
          toast(status.state === 'error' ? status.error : 'Données rechargées ✓');
          draw(el); rebind();
          break;
        case 'share-link':
          if (navigator.share) navigator.share({ title: 'Cuisine familiale', text: 'Installe notre appli de cuisine : ouvre ce lien puis ajoute-la à l\'écran d\'accueil.', url: setupLink() }).catch(() => { });
          else { await navigator.clipboard.writeText(setupLink()); toast('Lien copié'); }
          break;
        case 'copy-link':
          await navigator.clipboard.writeText(setupLink());
          toast('Lien copié dans le presse-papiers');
          break;
        case 'profile': {
          const s = openSheet({ title: 'Qui utilise cet appareil ?', body: '' });
          const form = profileForm(() => { s.close(); draw(el); rebind(); toast('Profil mis à jour'); });
          s.el.querySelector('.sheet-body').innerHTML = form.html;
          form.bind(s.el);
          break;
        }
        case 'rename': {
          const me = store.get('utilisateurs', settings.userId);
          openSheet({
            title: 'Renommer',
            body: `<label class="field"><span>Prénom</span><input name="nom" value="${esc(me.nom)}"></label>`,
            footer: '<button class="btn ghost" data-close>Annuler</button><button class="btn primary" data-ok>OK</button>',
            onMount: ({ el: s, close }) => {
              s.querySelector('[data-ok]').onclick = async () => {
                await store.put('utilisateurs', { ...me, nom: s.querySelector('[name=nom]').value.trim() || me.nom });
                close(); draw(el); rebind();
              };
            }
          });
          break;
        }
        case 'export': {
          const blob = new Blob([JSON.stringify(store.exportAll(), null, 1)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `cuisine-familiale-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          break;
        }
      }
    };
    return () => { el.onclick = null; };
  }
};
