// Suggestions intelligentes à partir du stock (objectif : moins de gaspillage)

import { esc, icon } from '../utils.js';
import { photo, emptyState } from '../ui.js';
import { stockSuggestions, expiringSoon } from '../insights.js';

function draw(el) {
  const { recettes, idees } = stockSuggestions();
  const soon = expiringSoon(3);
  el.innerHTML = `
    <p class="muted">D'après ce que vous avez dans le placard, le réfrigérateur et le congélateur${soon.length ? `, en priorité les produits à consommer vite (${soon.slice(0, 4).map(x => esc(x.s.nom)).join(', ')})` : ''}.</p>
    <div class="section"><h2>Dans votre carnet de recettes</h2></div>
    ${recettes.length ? `<div class="list">${recettes.map(s => `
      <a class="list-row" href="#/recette/${encodeURIComponent(s.r.id)}" style="align-items:flex-start">
        ${photo(s.r, '').replace('class="ph ', 'style="width:56px;height:56px;border-radius:12px;flex:none" class="ph ')}
        <span class="grow">
          <b>${esc(s.r.nom)}</b> ${s.urgent ? '<span class="badge warn">Anti-gaspi</span>' : ''}<br>
          <span class="small" style="color:var(--primary)">✓ ${esc(s.matched.join(', '))}</span><br>
          ${s.missing.length ? `<span class="small muted">Il manque : ${esc(s.missing.join(', '))}</span>` : '<span class="small muted">Vous avez tout !</span>'}
        </span>
        <span class="badge ${s.score >= 0.8 ? 'ok' : ''}">${Math.round(s.score * 100)} %</span>
      </a>`).join('')}</div>`
      : emptyState('📖', 'Aucune recette correspondante', 'Ajoutez des produits au stock ou des recettes au carnet.')}

    <div class="section"><h2>Idées rapides</h2></div>
    ${idees.length ? `<div class="list">${idees.map(i => `
      <div class="list-row">
        <span style="font-size:1.6rem">💡</span>
        <span class="grow"><b>${esc(i.nom)}</b> ${i.urgent ? '<span class="badge warn">Anti-gaspi</span>' : ''}<br><span class="small muted">Avec : ${esc(i.avec.join(', '))}</span></span>
        <a class="btn small" target="_blank" rel="noopener" href="https://www.marmiton.org/recettes/recherche.aspx?aqt=${encodeURIComponent(i.nom)}">${icon('search', 16)} Recettes</a>
      </div>`).join('')}</div>
      <p class="tiny muted" style="margin-top:8px">Trouvé une recette qui vous plaît ? Copiez son adresse et importez-la dans votre carnet.</p>`
      : '<p class="muted small">Pas d\'idée pour le moment : le stock est peut-être un peu vide.</p>'}`;
}

export default {
  nav: 'stock',
  back: '#/stock',
  title: 'Que cuisiner ?',
  live: true,
  render: draw,
  update: draw
};
