// Premier lancement : connexion à Google Sheets puis choix du profil (qui utilise cet appareil)

import { store, settings, saveSettings } from '../db.js';
import { testConnection, sync } from '../sync.js';
import { esc, icon, toast, uid } from '../utils.js';
import { setBusy } from '../ui.js';

export const EMOJIS = ['👩', '👨', '👩‍🍳', '👨‍🍳', '🧑', '👧', '👦', '🦊', '🐻', '🌻', '🍓', '🥑'];
const COLORS = ['#2D7A5A', '#E2643A', '#4F86C6', '#B05FBF', '#C98A10', '#3AA6A0'];

export function guessDeviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'PC Windows';
  if (/Mac/.test(ua)) return 'Mac';
  return 'Appareil';
}

export function profileForm(onDone) {
  const users = store.all('utilisateurs');
  return {
    html: `
      ${users.length ? `<p class="field-label">C'est vous ?</p>
        <div class="avatars" data-users>${users.map(u => `<button class="avatar-btn ${u.id === settings.userId ? 'active' : ''}" data-uid="${esc(u.id)}"><span class="e">${esc(u.emoji || '🙂')}</span>${esc(u.nom)}</button>`).join('')}</div>
        <div class="divider"></div><p class="field-label">Ou ajoutez une personne</p>` : ''}
      <form data-new class="stack">
        <label class="field"><span>Prénom</span><input name="nom" required placeholder="ex. Camille" autocomplete="given-name"></label>
        <div class="emoji-pick">${EMOJIS.map((e, i) => `<label><input type="radio" name="emoji" value="${e}" ${i === 0 ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div>
        <button class="btn primary block" type="submit">${users.length ? 'Ajouter et continuer' : 'Continuer'}</button>
      </form>`,
    bind(root) {
      const box = root.querySelector('[data-users]');
      if (box) box.onclick = e => {
        const b = e.target.closest('[data-uid]');
        if (!b) return;
        saveSettings({ userId: b.dataset.uid });
        onDone();
      };
      root.querySelector('[data-new]').onsubmit = async e => {
        e.preventDefault();
        const f = e.target;
        const nom = f.nom.value.trim();
        if (!nom) return;
        const emoji = (f.querySelector('[name=emoji]:checked') || {}).value || '🙂';
        const id = uid();
        saveSettings({ userId: id });
        await store.put('utilisateurs', { id, nom, emoji, couleur: COLORS[store.all('utilisateurs').length % COLORS.length] });
        onDone();
      };
    }
  };
}

export default {
  nav: '',
  title: 'Bienvenue',
  live: false,
  render(el, { query }) {
    const api = query.api || settings.apiUrl || '';
    const token = query.token || settings.token || '';
    if (!settings.deviceName) saveSettings({ deviceName: guessDeviceName() });

    const stepConnect = () => {
      el.innerHTML = `
        <div class="welcome">
          <img class="logo" src="./icons/icon-192.png" alt="">
          <h2>Cuisine familiale</h2>
          <p class="center muted">Recettes, menus, stock et courses, partagés en famille.</p>
          <section class="card" style="margin-top:22px">
            <div class="card-head"><h3>${icon('cloud', 20)} Connexion à votre Google Sheets</h3></div>
            ${query.api ? '<p class="small" style="color:var(--primary)">✓ Configuration reçue par lien. Il ne reste qu\'à se connecter.</p>' : '<p class="small muted">Collez l\'adresse de l\'application Web Apps Script et le jeton (voir le guide d\'installation).</p>'}
            <form data-connect>
              <label class="field"><span>URL de l'application Web</span><input name="api" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(api)}" required autocomplete="off" autocapitalize="off" spellcheck="false"><span class="hint">Vous pouvez aussi coller ici le lien de configuration reçu : il remplit tout seul les deux champs.</span></label>
              <label class="field"><span>Jeton</span><input name="token" value="${esc(token)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
              <button class="btn primary block" type="submit">Se connecter</button>
            </form>
          </section>
          <p class="center" style="margin-top:16px"><button class="link" data-skip>Essayer sans connexion (données sur cet appareil uniquement)</button></p>
        </div>`;
      el.querySelector('[data-connect]').onsubmit = async e => {
        e.preventDefault();
        const f = e.target;
        const btn = f.querySelector('button');
        // Lien de configuration collé en entier dans le champ URL (pratique sur iPhone)
        const pasted = f.api.value.match(/[?&]api=([^&]+)&token=([^&\s]+)/);
        if (pasted) { f.api.value = decodeURIComponent(pasted[1]); f.token.value = decodeURIComponent(pasted[2]); }
        if (!f.token.value.trim()) { toast('Indiquez le jeton', { type: 'error' }); return; }
        setBusy(btn, true);
        try {
          await testConnection(f.api.value.trim(), f.token.value.trim());
          saveSettings({ apiUrl: f.api.value.trim(), token: f.token.value.trim() });
          await sync({ full: true });
          toast('Connecté à Google Sheets ✓');
          stepProfile();
        } catch (err) {
          toast(err.message, { type: 'error', duration: 7000 });
        }
        setBusy(btn, false);
      };
      el.querySelector('[data-skip]').onclick = stepProfile;
      if (query.api && query.token) setTimeout(() => el.querySelector('[data-connect]').requestSubmit(), 300);
    };

    const stepProfile = () => {
      const form = profileForm(() => { location.hash = '#/accueil'; });
      el.innerHTML = `
        <div class="welcome">
          <h2>Qui utilise cet appareil ?</h2>
          <p class="center muted">Pour savoir qui a modifié quoi. Pas de mot de passe : c'est tout.</p>
          <section class="card" style="margin-top:18px">${form.html}</section>
        </div>`;
      form.bind(el);
    };

    stepConnect();
  }
};
