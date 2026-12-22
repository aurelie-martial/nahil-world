/* Nahil World : classement de la famille, en ligne (site GitHub seulement).
   Ce qui part en ligne : le prénom choisi dans le menu, le jeu, le meilleur score et la date.
   Ouvert à toute personne qui a l'adresse du site (choix de la famille).
   Base : Firestore, par son adresse web (REST), sans compte ni cookie. Une case par jeu : nahilworld-scores/<jeu>/joueurs/<prénom>. */
(function(){
  const HOTE = 'https://firestore.googleapis.com';
  const DOCS = 'projects/douchylympiades/databases/(default)/documents';
  const JEUX = {                           // jeu : [nom affiché, unité]
    blocs: ['Blocs des étoiles', 'pts'], bracelets: ['Les bracelets de pouvoir', 'Grognons'], saute: ['Saute-Nuages', 'm'],
    zinzins: ['La Tour des Zinzins', 'étoiles'], basezinzins: ['La Base des Zinzins', '💰/s'], burger: ['Nahil Burger', '🍔'],
    jardin: ['Le Jardin Magique', '🪙'], defense: ['Défense de la Planète', 'vagues'], toupies: ['Toupies Tourbillon', 'victoires'],
    vie: ['La vie du monde', 'rêves'], labyrinthe: ['Le Labyrinthe des Grognons', 'niveaux'], fusee: ['La Fusée des Étoiles', 'km'],
    bolides: ['Les Bolides Turbo', '🏆'], hotel: ['Nahil Hôtel', '🛎️'], dojo: ['Le Dojo des Cristaux', '💪']
  };
  const lire = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
  const prenom = () => String((window.NWF && NWF.player) || lire('nwf-joueur') || '').replace(/\s+/g, ' ').trim().slice(0, 20).trim();
  const cle = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    || 'p-' + [...s].slice(0, 6).map(c => c.codePointAt(0).toString(16)).join('-');
  const texte = (jeu, n) => Number(n).toLocaleString('fr-FR') + ' ' + JEUX[jeu][1];

  /* ---------- base en ligne ---------- */
  const appel = (chemin, corps, plus) => fetch(HOTE + '/v1/' + DOCS + chemin, {method: 'POST', body: JSON.stringify(corps), ...plus});
  async function charger(jeu, combien){
    const r = await appel('/nahilworld-scores/' + jeu + ':runQuery', {structuredQuery: {from: [{collectionId: 'joueurs'}], orderBy: [{field: {fieldPath: 'score'}, direction: 'DESCENDING'}], limit: combien}});
    if (!r.ok) throw new Error('lecture ' + r.status);
    return (await r.json()).map(x => x.document && x.document.fields).filter(Boolean)
      .map(f => ({prenom: String(f.prenom && f.prenom.stringValue || '').slice(0, 20), score: Number(f.score && f.score.integerValue)})).filter(x => x.prenom && isFinite(x.score));
  }
  // Les règles de la base refusent un score plus petit que l'ancien : un refus (403) est donc normal.
  function envoyer(jeu, nom, score){
    return appel(':commit', {writes: [{
      update: {name: DOCS + '/nahilworld-scores/' + jeu + '/joueurs/' + cle(nom), fields: {prenom: {stringValue: nom}, jeu: {stringValue: jeu}, score: {integerValue: String(score)}}},
      updateTransforms: [{fieldPath: 'date', setToServerValue: 'REQUEST_TIME'}]
    }]}, {keepalive: true});
  }
  function remplir(ol, rows, jeu){
    ol.textContent = '';
    const s = prenom() && cle(prenom());
    if (!rows.length){ const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Pas encore de score. À toi de jouer !'; ol.append(li); }
    rows.slice(0, 10).forEach((r, i) => { const li = document.createElement('li'), sp = document.createElement('span');
      li.textContent = (i === 0 ? '👑 ' : '') + r.prenom; sp.textContent = texte(jeu, r.score); li.append(sp); if (s && cle(r.prenom) === s) li.className = 'me'; ol.append(li); });
  }

  /* ---------- dans un jeu ---------- */
  function jeuPret(){
    const jeu = (window.NWF_CFG || {}).game; if (!JEUX[jeu] || !window.NWF) return;
    const faits = {}; let attente = null, minuteur = null;
    const vider = () => { clearTimeout(minuteur); minuteur = null; if (!attente) return Promise.resolve(); const a = attente; attente = null; faits[a.nom] = a.score; return envoyer(jeu, a.nom, a.score).catch(() => { if (faits[a.nom] === a.score) delete faits[a.nom]; }); };
    const avant = NWF.submit;
    NWF.submit = function(score, tableau){
      const r = avant.apply(NWF, arguments), nom = prenom(), n = Math.floor(score);
      if (nom && Number.isFinite(n) && n > 0 && n <= 1e12 && !(faits[nom] >= n)){
        if (attente && attente.nom !== nom) vider();
        if (!attente || n > attente.score) attente = {nom, score: n};
        if (!minuteur) minuteur = setTimeout(vider, 4000);   // plusieurs scores de suite : un seul envoi
      }
      return r;
    };
    addEventListener('pagehide', vider);
    const h = document.createElement('h3'), ol = document.createElement('ol'), p = document.createElement('p');
    h.textContent = '🌍 Classement de la famille'; p.className = 'small';
    // un seul classement, celui de tout le monde : on cache celui de l'appareil
    const local = document.getElementById('nwf-list'), puces = document.getElementById('nwf-boards');
    [local, puces, puces && puces.previousElementSibling].forEach(e => { if (e) e.style.display = 'none'; });
    document.getElementById('nwf-box').append(h, ol, p);
    document.getElementById('nwf-pill').addEventListener('click', async () => {
      const s = prenom();
      p.textContent = s ? 'Ta famille te voit sous le prénom : ' + s : 'Pour y être, mets ton prénom dans le menu Nahil World.';
      ol.textContent = ''; const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Je regarde…'; ol.append(li);
      try { await vider(); remplir(ol, await charger(jeu, 10), jeu); } catch(e){ li.textContent = 'Classement pas joignable pour l\'instant.'; }
    });
  }

  /* ---------- dans le menu ---------- */
  function menuPret(){
    const st = document.createElement('style');
    st.textContent = `#clB{display:flex;align-items:center;gap:14px;margin:12px auto 18px;padding:8px 24px 8px 16px;border:3px solid #fff;border-radius:22px;background:linear-gradient(#e0306f,#b81d58);color:#fff;font:800 21px/1.1 "Baloo 2",system-ui,sans-serif;text-align:left;cursor:pointer;box-shadow:0 6px 0 #7a1140,0 12px 22px #0004;transition:transform .1s,box-shadow .1s}
#clB svg{flex:none}#clB:hover{filter:brightness(1.07)}#clB:active{transform:translateY(5px);box-shadow:0 1px 0 #7a1140}#clB:focus-visible{outline:4px solid var(--gold);outline-offset:4px}
.cl{border:0;border-radius:28px;padding:22px;width:min(440px,calc(100vw - 32px));max-height:88vh;overflow:auto;margin:max(16px,6vh) auto auto;background:var(--card);color:var(--cink);font:17px/1.4 "Baloo 2",system-ui,sans-serif;box-shadow:0 12px 40px #0006}
.cl::backdrop{background:#1d1140cc}.cl h2{margin:0 0 6px;font-size:28px;line-height:1.1}.cl h3{margin:16px 0 4px;font-size:19px}.cl p{margin:6px 0}
.cl .small{color:var(--soft);font-size:15px}
#clX{position:sticky;top:0;z-index:1;float:right;display:grid;place-items:center;width:46px;height:46px;margin:-6px -6px 0 10px;padding:0;border:0;border-radius:50%;background:#ece9ff;color:#2b1d6b;cursor:pointer;box-shadow:0 2px 8px #0003}#clX:hover{background:#d9d3ff}
.cl button:focus-visible{outline:3px solid var(--cink);outline-offset:2px}.cl ol{margin:0;padding-left:26px}.cl li span{float:right;font-weight:800}.cl li.me{font-weight:800;text-decoration:underline}.cl li.none{list-style:none;margin-left:-26px}`;
    document.head.append(st);
    const dc = document.createElement('dialog'); dc.className = 'cl'; dc.id = 'clC'; dc.setAttribute('aria-labelledby', 'clCt');
    dc.innerHTML = `<button type="button" id="clX" aria-label="Fermer"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg></button><h2 id="clCt">🌍 Classement de la famille</h2><p class="small" id="clMoi"></p><div id="clL"></div>`;
    document.body.append(dc);
    const $ = i => document.getElementById(i);
    const b = document.createElement('button'); b.type = 'button'; b.id = 'clB';
    // podium dessiné : argent, or avec une étoile, bronze
    b.innerHTML = `<svg viewBox="0 0 64 52" width="58" height="47" aria-hidden="true"><path d="M32 1l3.6 7.3 8 1.2-5.8 5.6 1.4 8L32 19.3l-7.2 3.8 1.4-8L20.4 9.5l8-1.200z" fill="#ffd43b" stroke="#7a1140" stroke-width="2" stroke-linejoin="round"/><g stroke="#7a1140" stroke-width="2" stroke-linejoin="round"><path d="M3 35h19v16H3z" fill="#dfe6f5"/><path d="M42 40h19v11H42z" fill="#f0a35e"/><path d="M22 27h20v24H22z" fill="#ffd43b"/></g><g fill="#7a1140" font-family="Baloo 2,sans-serif" font-weight="800" text-anchor="middle"><text x="32" y="44" font-size="16">1</text><text x="12.5" y="48" font-size="13">2</text><text x="51.5" y="50" font-size="11">3</text></g></svg><span>Classement<br>de la famille</span>`;
    document.querySelector('.hero h1').after(b);
    const voir = async () => {
      const s = prenom(), L = $('clL'); $('clMoi').textContent = s ? 'Ta famille te voit sous le prénom : ' + s : 'Mets ton prénom dans le menu pour être dans le classement.';
      L.textContent = 'Je regarde…'; dc.showModal();
      try {
        const tout = await Promise.all(Object.keys(JEUX).map(j => charger(j, 5).then(r => [j, r])));
        L.textContent = tout.some(x => x[1].length) ? '' : 'Pas encore de score. À vous de jouer !';
        tout.forEach(([j, r]) => { if (!r.length) return; const h = document.createElement('h3'), ol = document.createElement('ol'); h.textContent = JEUX[j][0]; remplir(ol, r, j); L.append(h, ol); });
      } catch(e){ L.textContent = 'Classement pas joignable pour l\'instant.'; }
    };
    b.onclick = voir; $('clX').onclick = () => dc.close();
    // un clic à côté de la fenêtre la ferme (il faut appuyer et relâcher dehors)
    const dehors = e => { const c = dc.getBoundingClientRect(); return e.target === dc && (e.clientX < c.left || e.clientX > c.right || e.clientY < c.top || e.clientY > c.bottom); };
    let appui = false;
    dc.addEventListener('pointerdown', e => { appui = dehors(e); });
    dc.addEventListener('click', e => { if (appui && dehors(e)) dc.close(); appui = false; });
  }
  const go = () => document.getElementById('nom') ? menuPret() : jeuPret();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
