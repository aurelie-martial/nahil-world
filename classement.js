/* Nahil World : classement des cousins, en ligne (site GitHub seulement).
   Ce qui part en ligne : un SURNOM, le nom du jeu, le meilleur score et la date. Jamais le prénom.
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
  const propre = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').replace(/[^\p{L}0-9\- ]/gu, '').replace(/ +/g, ' ').trim().slice(0, 16).trim();
  const moi = () => (window.NWF && NWF.player) || lire('nwf-joueur') || '';
  const table = () => { try { return JSON.parse(lire('nwf-surnoms') || '{}') || {}; } catch(e){ return {}; } };
  const surnom = () => propre(table()['p-' + cle(moi())]);
  const garder = v => { const t = table(); t['p-' + cle(moi())] = v; ecrire('nwf-surnoms', JSON.stringify(t)); };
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
    const s = cle(surnom());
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
      const r = avant.apply(NWF, arguments), nom = surnom(), n = Math.floor(score);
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
      const s = surnom();
      p.textContent = s ? 'Ton surnom en ligne : ' + s : 'Pour y être, choisis ton surnom dans le menu Nahil World.';
      ol.textContent = ''; const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Je regarde…'; ol.append(li);
      try { await vider(); remplir(ol, await charger(jeu), jeu); } catch(e){ li.textContent = 'Classement pas joignable pour l\'instant.'; }
    });
  }

  /* ---------- dans le menu ---------- */
  function menuPret(){
    const st = document.createElement('style');
    st.textContent = `.cl{border:0;border-radius:28px;padding:22px;width:min(440px,calc(100vw - 32px));max-height:88vh;overflow:auto;margin:max(16px,6vh) auto auto;background:var(--card);color:var(--cink);font:17px/1.4 "Baloo 2",system-ui,sans-serif;box-shadow:0 12px 40px #0006}
.cl::backdrop{background:#1d1140cc}.cl h2{margin:0 0 6px;font-size:28px;line-height:1.1}.cl h3{margin:16px 0 4px;font-size:19px}.cl p{margin:6px 0}
.cl input{display:block;width:100%;margin:12px 0;padding:8px 14px;min-height:54px;border:3px solid #a99cff;border-radius:18px;background:#fff;color:#2b1d6b;font:800 22px "Baloo 2",sans-serif;text-align:center}
.cl .err{color:light-dark(#c0262d,#ff9d9d);font-weight:700;min-height:1.4em}.cl .small{color:var(--soft);font-size:15px}
.cl button{border:0;cursor:pointer;border-radius:16px;padding:6px 18px;min-height:46px;margin:4px 4px 0 0;font:800 18px "Baloo 2",sans-serif;background:#ece9ff;color:#2b1d6b}.cl button.or{background:var(--gold);color:#5a3b00}
.cl button:focus-visible{outline:3px solid var(--cink);outline-offset:2px}.cl ol{margin:0;padding-left:26px}.cl li span{float:right;font-weight:800}.cl li.me{font-weight:800;text-decoration:underline}.cl li.none{list-style:none;margin-left:-26px}`;
    document.head.append(st);
    const ds = document.createElement('dialog'); ds.className = 'cl'; ds.id = 'clS'; ds.setAttribute('aria-labelledby', 'clSt');
    ds.innerHTML = `<h2 id="clSt">🌍 Choisis ton surnom</h2><p>C'est lui que tes cousins verront dans le classement en ligne.</p>
      <input id="clIn" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Ex. Tigre Bleu" aria-label="Ton surnom" aria-describedby="clE">
      <p class="err" id="clE" role="alert"></p><button type="button" class="or" id="clOk">C'est moi !</button><button type="button" id="clDe">🎲 Au hasard</button><button type="button" id="clNon">Pas maintenant</button>
      <p class="small">Un surnom rigolo, pas ton vrai prénom. En ligne on garde seulement : surnom, jeu, meilleur score, date.</p>`;
    const dc = document.createElement('dialog'); dc.className = 'cl'; dc.id = 'clC'; dc.setAttribute('aria-labelledby', 'clCt');
    dc.innerHTML = `<h2 id="clCt">🌍 Classement des cousins</h2><p class="small" id="clMoi"></p><button type="button" id="clCh"></button><button type="button" class="or" id="clX">Fermer</button><div id="clL"></div>`;
    document.body.append(ds, dc);
    const $ = i => document.getElementById(i), nomDlg = $('nom');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'who'; b.id = 'clB'; b.textContent = '🌍 Classement des cousins';
    document.querySelector('.hero h1').after(b);
    const hasard = () => { const t = a => a[Math.floor(Math.random() * a.length)]; return t(['Tigre', 'Dragon', 'Panda', 'Robot', 'Lion', 'Renard', 'Requin', 'Ninja']) + ' ' + t(['Turbo', 'Bleu', 'Rouge', 'Cosmique', 'Rapide', 'Magique', 'Doré', 'Zinzin']); };
    const demander = () => { if (!moi() || ds.open) return; if (dc.open) dc.close(); $('clIn').value = surnom(); $('clE').textContent = ''; ds.showModal(); };
    const valider = () => {
      const v = propre($('clIn').value), mots = cle(v).split('-');
      if (cle(v).length < 2){ $('clE').textContent = 'Écris un surnom (2 lettres minimum).'; return; }
      let l = []; try { l = JSON.parse(lire('nwf-joueurs') || '[]'); } catch(e){}
      if ([moi(), ...l].some(p => { const c = cle(p); return c && (c === cle(v) || c.split('-').some(x => x.length > 1 && mots.includes(x))); })){ $('clE').textContent = 'Pas ton vrai prénom : invente un surnom !'; return; }
      garder(v); ds.close();
    };
    $('clOk').onclick = valider; $('clDe').onclick = () => { $('clIn').value = hasard(); };
    $('clIn').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); valider(); } });
    $('clNon').onclick = () => ds.close();
    ds.addEventListener('close', () => { if (!surnom()) garder(''); });
    const voir = async () => {
      const s = surnom(), L = $('clL'); $('clMoi').textContent = s ? 'Ton surnom : ' + s : 'Tu n\'as pas encore de surnom : tes scores ne sont pas en ligne.';
      $('clCh').textContent = s ? 'Changer de surnom' : 'Choisir un surnom'; $('clCh').hidden = !moi(); L.textContent = 'Je regarde…'; dc.showModal();
      try {
        const all = await charger(); L.textContent = all.length ? '' : 'Pas encore de score. À vous de jouer !';
        Object.keys(JEUX).forEach(j => { const r = all.filter(x => x.jeu === j); if (!r.length) return; const h = document.createElement('h3'), ol = document.createElement('ol'); h.textContent = JEUX[j][0]; remplir(ol, r, j); L.append(h, ol); });
      } catch(e){ L.textContent = 'Classement pas joignable pour l\'instant.'; }
    };
    b.onclick = voir; $('clX').onclick = () => dc.close(); $('clCh').onclick = demander;
    // propose le surnom une seule fois par joueur, après le prénom
    const proposer = () => setTimeout(() => { if (moi() && !nomDlg.open && !dc.open && !(('p-' + cle(moi())) in table())) demander(); }, 50);
    nomDlg.addEventListener('close', proposer); proposer();
  }
  const go = () => document.getElementById('nom') ? menuPret() : jeuPret();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
