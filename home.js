// Accueil : repas du jour, avancement des courses, produits à consommer, suggestions, tableau de bord

import { store, settings } from '../db.js';
import { REPAS, ZONES } from '../schema.js';
import { esc, icon, isoDate, formatLongDate, capitalize, formatEuro } from '../utils.js';
import { photo, emptyState } from '../ui.js';
import { expiringSoon, stockSuggestions, dashboardStats } from '../insights.js';
import { donutSVG } from '../nutrition.js';

function draw(el) {
  const user = store.get('utilisateurs', settings.userId);
  const today = isoDate();
  const meals = REPAS.map(r => ({ r, m: store.find('menus', m => m.date === today && m.repas === r.id) }));
  const courses = store.all('courses');
  const done = courses.filter(c => c.coche).length;
  const pct = courses.length ? Math.round(done / courses.length * 100) : 0;
  const soon = expiringSoon(3).slice(0, 6);
  const sugg = stockSuggestions();
  const st = dashboardStats();

  const mealTile = ({ r, m }) => {
    const rec = m && m.recetteId ? store.get('recettes', m.recetteId) : null;
    if (rec) return `<a class="meal-tile" href="#/recette/${encodeURIComponent(rec.id)}">${photo(rec)}<div class="t"><small>${r.label}</small><b>${esc(rec.nom)}</b></div></a>`;
    if (m && m.libelle) return `<a class="meal-tile" href="#/menu"><div class="ph"><div class="ph-emoji">🍽️</div></div><div class="t"><small>${r.label}</small><b>${esc(m.libelle)}</b></div></a>`;
    return `<a class="meal-tile" href="#/menu"><div class="ph"><div class="ph-emoji">➕</div></div><div class="t"><small>${r.label}</small><b class="muted">Rien de prévu</b></div></a>`;
  };

  const dlcBadge = d => d < 0 ? `<span class="badge danger">Périmé</span>` : d === 0 ? `<span class="badge danger">Aujourd'hui</span>` : `<span class="badge warn">J-${d}</span>`;
  const zoneEmoji = z => (ZONES.find(x => x.id === z) || {}).emoji || '📦';

  const rank = (items, fmt) => items.length ? `<ul class="rank">${items.map(fmt).join('')}</ul>` : '<p class="muted small">Pas encore assez de données.</p>';

  el.innerHTML = `
    <div class="hello">
      <p class="muted small">${capitalize(formatLongDate(new Date()))}</p>
      <h2>Bonjour${user ? ' ' + esc(user.nom) : ''} ${user?.emoji || '👋'}</h2>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-head"><h2>Au menu aujourd'hui</h2><a href="#/menu" class="small">Semaine ${icon('right', 16)}</a></div>
        <div class="today-meals">${meals.map(mealTile).join('')}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Liste de courses</h2><a href="#/courses" class="small">Ouvrir ${icon('right', 16)}</a></div>
        ${courses.length ? `
          <div class="shop-progress"><span class="pct">${pct} %</span>
            <div class="grow"><div class="progress"><div style="width:${pct}%"></div></div>
            <p class="small muted" style="margin:6px 0 0">${courses.length - done} article${courses.length - done > 1 ? 's' : ''} restant${courses.length - done > 1 ? 's' : ''} sur ${courses.length}</p></div>
          </div>` : `<p class="muted">La liste est vide.</p><a class="btn soft small" href="#/menu">${icon('sparkle', 18)} Générer depuis le menu</a>`}
      </section>
    </div>

    ${soon.length ? `
    <section class="card" style="margin-top:14px">
      <div class="card-head"><h2>À consommer rapidement</h2><a href="#/stock" class="small">Stock ${icon('right', 16)}</a></div>
      <ul class="rank">${soon.map(x => `<li><span>${zoneEmoji(x.s.zone)} ${esc(x.s.nom)}</span>${dlcBadge(x.days)}</li>`).join('')}</ul>
    </section>` : ''}

    ${(sugg.recettes.length || sugg.idees.length) ? `
    <section class="card" style="margin-top:14px">
      <div class="card-head"><h2>${icon('sparkle', 20)} Que cuisiner avec mon stock ?</h2><a href="#/suggestions" class="small">Tout voir ${icon('right', 16)}</a></div>
      ${sugg.recettes.slice(0, 3).map(s => `
        <a class="suggest" href="#/recette/${encodeURIComponent(s.r.id)}">${photo(s.r)}
          <span class="grow"><b>${esc(s.r.nom)}</b><span>${s.matched.length}/${s.matched.length + s.missing.length} ingrédients en stock${s.urgent ? ' · utilise un produit à consommer vite' : ''}</span></span>
          ${s.urgent ? '<span class="badge warn">Anti-gaspi</span>' : ''}</a>`).join('')}
      ${sugg.idees.slice(0, 3).map(i => `
        <a class="suggest" href="#/suggestions"><div class="ph"><div class="ph-emoji">💡</div></div>
          <span class="grow"><b>${esc(i.nom)}</b><span>Idée · avec ${esc(i.avec.slice(0, 4).join(', '))}</span></span></a>`).join('')}
    </section>` : ''}

    <div class="section"><h2>Tableau de bord familial</h2></div>
    <div class="stats">
      <div class="stat"><div class="v">${st.nbRecettes}</div><div class="l">recettes</div></div>
      <div class="stat"><div class="v">${st.nbFavoris}</div><div class="l">favorites</div></div>
      <div class="stat"><div class="v">${st.kcalMoy ?? '–'}</div><div class="l">kcal moyennes / repas</div></div>
      <div class="stat"><div class="v">${st.sauves}</div><div class="l">produits sauvés</div></div>
    </div>

    <div class="grid-3" style="margin-top:14px">
      <section class="card">
        <div class="card-head"><h3>Recettes les plus cuisinées</h3></div>
        ${rank(st.plusUtilisees, u => `<li><a href="#/recette/${encodeURIComponent(u.r.id)}">${esc(u.r.nom)}</a><span>${u.count}×</span></li>`)}
      </section>
      <section class="card">
        <div class="card-head"><h3>Recettes favorites</h3><a href="#/recettes?f=fav" class="small">Voir</a></div>
        ${rank(st.favoris, r => `<li><a href="#/recette/${encodeURIComponent(r.id)}">${esc(r.nom)}</a><span>${'★'.repeat(r.note || 0)}</span></li>`)}
      </section>
      <section class="card">
        <div class="card-head"><h3>Produits les plus achetés</h3></div>
        ${rank(st.plusAchetes, b => `<li><span>${esc(b.nom)}</span><span>${b.count}×</span></li>`)}
      </section>
    </div>

    <div class="grid-2" style="margin-top:14px">
      <section class="card">
        <div class="card-head"><h3>Nutrition moyenne (30 derniers jours)</h3></div>
        ${st.macroMoy ? `
          <div class="nutri-wrap">${donutSVG(st.macroMoy, 110)}
            <div class="legend">
              <div class="p"><i></i>Protéines ${st.macroMoy.p} %</div>
              <div class="g"><i></i>Glucides ${st.macroMoy.g} %</div>
              <div class="l"><i></i>Lipides ${st.macroMoy.l} %</div>
              <div class="small muted">${st.kcalMoy} kcal par portion · ${st.nbRepasAnalyses} repas analysés</div>
            </div>
          </div>` : '<p class="muted small">Planifiez des repas dans le menu : leur répartition nutritionnelle apparaîtra ici.</p>'}
      </section>
      <section class="card">
        <div class="card-head"><h3>Anti-gaspillage</h3></div>
        <div class="stats" style="grid-template-columns:repeat(2,1fr)">
          <div><div class="stat-v" style="font-size:1.4rem;font-weight:800">${st.sauves}</div><div class="small muted">consommés avant péremption</div></div>
          <div><div style="font-size:1.4rem;font-weight:800">${st.jetes}</div><div class="small muted">jetés</div></div>
          <div><div style="font-size:1.4rem;font-weight:800;color:var(--primary)">${formatEuro(st.economies)}</div><div class="small muted">économies estimées</div></div>
          <div><div style="font-size:1.4rem;font-weight:800">${st.tauxAntiGaspi ?? '–'}${st.tauxAntiGaspi !== null ? ' %' : ''}</div><div class="small muted">produits sauvés</div></div>
        </div>
        <p class="tiny muted" style="margin-top:10px">Estimation : prix saisi sur le produit, sinon ${formatEuro(settings.valeurProduit)} par produit (modifiable dans Réglages).</p>
      </section>
    </div>
    ${!st.nbRecettes ? emptyState('📖', 'Commencez par ajouter une recette', 'Importez-la depuis Marmiton, 750g… ou collez son texte.', '<a class="btn primary" href="#/importer">Importer une recette</a>') : ''}
  `;
}

export default {
  nav: 'accueil',
  title: 'Accueil',
  live: true,
  render: draw,
  update: draw
};
