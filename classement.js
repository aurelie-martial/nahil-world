/* Nahil World : classement des cousins, en ligne (site GitHub seulement).
   Ce qui part en ligne : le prénom choisi dans le menu, le nom du jeu, le meilleur score et la date.
   Dans la base, le prénom est rangé dans le champ « surnom » (nom attendu par les règles de la base).
   Actif seulement si l'appareil a ouvert le lien « famille » (…/#famille=CODE). Le code n'est écrit nulle part dans ce site.
   Base : Firestore, par son adresse web (REST), sans compte ni cookie. */
(function(){
  const PROJET = 'douchylympiades';        // identifiant du projet Firebase
  const HOTE = 'https://firestore.googleapis.com';
  const JEUX = {                           // jeu : [nom affiché, unité]
    blocs: ['Blocs des étoiles', 'pts'], bracelets: ['Les bracelets de pouvoir', 'Grognons'], saute: ['Saute-Nuages', 'm'],
    zinzins: ['La Tour des Zinzins', 'étoiles'], basezinzins: ['La Base des Zinzins', '💰/s'], burger: ['Nahil Burger', '🍔'],
    jardin: ['Le Jardin Magique', '🪙'], defense: ['Défense de la Planète', 'vagues'], toupies: ['Toupies Tourbillon', 'victoires'],
    vie: ['La vie du monde', 'rêves'], labyrinthe: ['Le Labyrinthe des Grognons', 'niveaux'], fusee: ['La Fusée des Étoiles', 'km'],
    bolides: ['Les Bolides Turbo', '🏆'], hotel: ['Nahil Hôtel', '🛎️'], dojo: ['Le Dojo des Cristaux', '💪']
  };
  const lire = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
  const m = /^#famille=([A-Za-z0-9]{16,40})$/.exec(location.hash);
  if (m){ ecrire('nwf-famille', m[1]); try { history.replaceState(null, '', location.pathname + location.search); } catch(e){} }
  const CODE = m ? m[1] : lire('nwf-famille');
  if (!PROJET || !CODE || !/^[A-Za-z0-9]{16,40}$/.test(CODE)) return;

  const BASE = HOTE + '/v1/projects/' + PROJET + '/databases/(default)/documents/familles/' + CODE;
  const cle = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const propre = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').replace(/[^\p{L}0-9\-' ]/gu, '').replace(/ +/g, ' ').trim().slice(0, 16).trim();
  const moi = () => (window.NWF && NWF.player) || lire('nwf-joueur') || '';
  const prenom = () => { const v = propre(moi()); return cle(v).length < 2 ? '' : v; };
  const texte = (jeu, n) => Number(n).toLocaleString('fr-FR') + ' ' + JEUX[jeu][1];

  /* ---------- base en ligne ---------- */
  async function charger(jeu){
    const q = {structuredQuery: {from: [{collectionId: 'scores'}], limit: 500}};
    if (jeu) q.structuredQuery.where = {fieldFilter: {field: {fieldPath: 'jeu'}, op: 'EQUAL', value: {stringValue: jeu}}};
    const r = await fetch(BASE + ':runQuery', {method: 'POST', body: JSON.stringify(q)});
    if (!r.ok) throw new Error('lecture ' + r.status);
    return (await r.json()).map(x => x.document && x.document.fields).filter(Boolean)
      .map(f => ({jeu: f.jeu && f.jeu.stringValue, surnom: propre(f.surnom && f.surnom.stringValue), score: Number(f.score && f.score.integerValue)}))
      .filter(x => JEUX[x.jeu] && x.surnom && isFinite(x.score)).sort((a, b) => b.score - a.score);
  }
  // Les règles de la base refusent un score plus petit que l'ancien : un refus (403) est donc normal.
  function envoyer(jeu, nom, score){
    return fetch(BASE + '/scores/' + jeu + '__' + cle(nom), {method: 'PATCH', keepalive: true,
      body: JSON.stringify({fields: {jeu: {stringValue: jeu}, surnom: {stringValue: nom}, score: {integerValue: String(score)}, date: {integerValue: String(Date.now())}}})});
  }
  function remplir(ol, rows, jeu){
    ol.textContent = '';
    const s = cle(prenom());
    if (!rows.length){ const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Pas encore de score. À toi de jouer !'; ol.append(li); }
    rows.slice(0, 10).forEach((r, i) => { const li = document.createElement('li'), sp = document.createElement('span');
      li.textContent = (i === 0 ? '👑 ' : '') + r.surnom; sp.textContent = texte(jeu, r.score); li.append(sp); if (s && cle(r.surnom) === s) li.className = 'me'; ol.append(li); });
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
    h.textContent = '🌍 Classement des cousins'; p.className = 'small';
    document.getElementById('nwf-box').append(h, ol, p);
    document.getElementById('nwf-pill').addEventListener('click', async () => {
      const s = prenom();
      p.textContent = s ? 'Tes cousins te voient sous le prénom : ' + s : 'Pour y être, mets ton prénom dans le menu Nahil World.';
      ol.textContent = ''; const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Je regarde…'; ol.append(li);
      try { await vider(); remplir(ol, await charger(jeu), jeu); } catch(e){ li.textContent = 'Classement pas joignable pour l\'instant.'; }
    });
  }

  /* ---------- dans le menu ---------- */
  function menuPret(){
    const st = document.createElement('style');
    st.textContent = `.cl{border:0;border-radius:28px;padding:22px;width:min(440px,calc(100vw - 32px));max-height:88vh;overflow:auto;margin:max(16px,6vh) auto auto;background:var(--card);color:var(--cink);font:17px/1.4 "Baloo 2",system-ui,sans-serif;box-shadow:0 12px 40px #0006}
.cl::backdrop{background:#1d1140cc}.cl h2{margin:0 0 6px;font-size:28px;line-height:1.1}.cl h3{margin:16px 0 4px;font-size:19px}.cl p{margin:6px 0}
.cl .small{color:var(--soft);font-size:15px}
.cl button{border:0;cursor:pointer;border-radius:16px;padding:6px 18px;min-height:46px;margin:4px 4px 0 0;font:800 18px "Baloo 2",sans-serif;background:#ece9ff;color:#2b1d6b}.cl button.or{background:var(--gold);color:#5a3b00}
.cl button:focus-visible{outline:3px solid var(--cink);outline-offset:2px}.cl ol{margin:0;padding-left:26px}.cl li span{float:right;font-weight:800}.cl li.me{font-weight:800;text-decoration:underline}.cl li.none{list-style:none;margin-left:-26px}`;
    document.head.append(st);
    const dc = document.createElement('dialog'); dc.className = 'cl'; dc.id = 'clC'; dc.setAttribute('aria-labelledby', 'clCt');
    dc.innerHTML = `<h2 id="clCt">🌍 Classement des cousins</h2><p class="small" id="clMoi"></p><button type="button" class="or" id="clX">Fermer</button><div id="clL"></div>`;
    document.body.append(dc);
    const $ = i => document.getElementById(i);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'who'; b.id = 'clB'; b.textContent = '🌍 Classement des cousins';
    document.querySelector('.hero h1').after(b);
    const voir = async () => {
      const s = prenom(), L = $('clL'); $('clMoi').textContent = s ? 'Tes cousins te voient sous le prénom : ' + s : 'Mets ton prénom dans le menu pour être dans le classement.';
      L.textContent = 'Je regarde…'; dc.showModal();
      try {
        const all = await charger(); L.textContent = all.length ? '' : 'Pas encore de score. À vous de jouer !';
        Object.keys(JEUX).forEach(j => { const r = all.filter(x => x.jeu === j); if (!r.length) return; const h = document.createElement('h3'), ol = document.createElement('ol'); h.textContent = JEUX[j][0]; remplir(ol, r, j); L.append(h, ol); });
      } catch(e){ L.textContent = 'Classement pas joignable pour l\'instant.'; }
    };
    b.onclick = voir; $('clX').onclick = () => dc.close();
    // prévient, dans la fenêtre du prénom, que les cousins le verront
    const info = document.createElement('p'); info.textContent = '🌍 Tes cousins verront ton prénom et tes meilleurs scores dans le classement.';
    info.style.marginTop = '16px'; document.getElementById('nom').append(info);
  }
  const go = () => document.getElementById('nom') ? menuPret() : jeuPret();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
