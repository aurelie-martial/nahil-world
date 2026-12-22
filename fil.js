/* Nahil World : fil d'actualité « (prénom) a joué à (jeu), il y a (N) min ».
   Ce qui part en ligne : le prénom choisi dans le menu, le nom du jeu et l'heure. Une seule ligne par prénom : son dernier jeu.
   Ouvert à toute personne qui a l'adresse du site (choix de la famille).
   Base : Firestore, par son adresse web (REST), sans compte ni cookie. */
(function(){
  const HOTE = 'https://firestore.googleapis.com';
  const DOCS = 'projects/douchylympiades/databases/(default)/documents';
  const JEUX = {
    'echecs-cristaux': 'Échecs des cristaux', 'palet-nuages': 'Palet dans les nuages', 'blocs-etoiles': 'Blocs des étoiles',
    'foot-grosse-tete': 'Foot Grosse Tête', 'bracelets-pouvoir': 'Les bracelets de pouvoir', 'saute-nuages': 'Saute-Nuages',
    'tour-zinzins': 'La Tour des Zinzins', 'base-zinzins': 'La Base des Zinzins', 'resto-burger': 'Nahil Burger',
    'jardin-magique': 'Le Jardin Magique', 'defense-planete': 'Défense de la Planète', 'toupies': 'Toupies Tourbillon',
    'la-vie-du-monde': 'La vie du monde', 'labyrinthe': 'Le Labyrinthe des Grognons', 'fusee-etoiles': 'La Fusée des Étoiles',
    'bolides-turbo': 'Les Bolides Turbo', 'nahil-hotel': 'Nahil Hôtel', 'dojo-cristaux': 'Le Dojo des Cristaux'
  };
  const JOURS = 7, LIGNES = 5;             // on montre les 5 dernières lignes, de moins de 7 jours
  const joueur = () => { let v = window.NWF && NWF.player; if (!v) try { v = localStorage.getItem('nwf-joueur'); } catch(e){} return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 20).trim(); };
  const cle = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    || 'p-' + [...s].slice(0, 6).map(c => c.codePointAt(0).toString(16)).join('-');
  const appel = (action, corps) => fetch(HOTE + '/v1/' + DOCS + action, {method: 'POST', body: JSON.stringify(corps)}).then(r => { if (!r.ok) throw new Error('fil ' + r.status); return r.json(); });

  /* ---------- dans un jeu : après 20 secondes de jeu, une ligne ---------- */
  const jeu = (/\/jeux\/([a-z-]+)\.html$/.exec(location.pathname) || [])[1];
  if (jeu){
    if (!JEUX[jeu]) return;
    let vu = 0;
    const t = setInterval(() => {
      if (document.hidden || ++vu < 20) return;
      const nom = joueur(); if (!nom) return;
      clearInterval(t);
      appel(':commit', {writes: [{
        update: {name: DOCS + '/nahilworld-fil/' + cle(nom), fields: {prenom: {stringValue: nom}, jeu: {stringValue: jeu}}},
        updateTransforms: [{fieldPath: 'date', setToServerValue: 'REQUEST_TIME'}]   // l'heure est celle de la base, pas de l'appareil
      }]}).catch(() => {});
    }, 1000);
    return;
  }

  /* ---------- dans le menu : le fil ---------- */
  function menu(){
    const jeux = document.getElementById('games'); if (!jeux) return;
    const st = document.createElement('style');
    st.textContent = `.fil{max-width:640px;margin:0 auto 22px;padding:14px 20px;border-radius:24px;background:var(--card);color:var(--cink);box-shadow:0 8px 24px #0003;font-size:17px;line-height:1.35}
.fil h2{margin:0 0 4px;font-size:21px}.fil ul{list-style:none;margin:0;padding:0}.fil li{padding:5px 0;overflow-wrap:anywhere}.fil li+li{border-top:1px solid color-mix(in srgb,var(--soft) 30%,transparent)}.fil small{color:var(--soft);font-size:15px;white-space:nowrap}`;
    document.head.append(st);
    const box = document.createElement('section'), h = document.createElement('h2'), ul = document.createElement('ul');
    box.className = 'fil'; box.id = 'fil'; box.hidden = true; box.setAttribute('aria-labelledby', 'filT'); h.id = 'filT'; h.textContent = '📰 Fil d\'actualité'; box.append(h, ul); jeux.before(box);
    const info = document.createElement('p'); info.className = 'small'; info.style.marginTop = '16px'; info.textContent = '📰 Les autres joueurs verront ton prénom, ton dernier jeu et tes meilleurs scores.';
    const nom = document.getElementById('nom'); if (nom) nom.append(info);
    const depuis = ms => { const m = Math.max(0, Math.floor(ms / 6e4)); if (m < 1) return 'à l\'instant'; if (m < 60) return 'il y a ' + m + ' min'; const hh = Math.floor(m / 60); if (hh < 24) return 'il y a ' + hh + ' h'; const j = Math.floor(hh / 24); return 'il y a ' + j + (j > 1 ? ' jours' : ' jour'); };
    let lignes = [], lu = 0;
    const montrer = () => {
      const rows = lignes.filter(l => Date.now() - l.date < JOURS * 864e5).slice(0, LIGNES);
      ul.textContent = ''; box.hidden = !rows.length;
      rows.forEach(l => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('small'); b.textContent = l.prenom; s.textContent = depuis(Date.now() - l.date); li.append(b, ' a joué à ' + JEUX[l.jeu] + ', ', s); ul.append(li); });
    };
    const lire = () => {
      if (document.hidden || Date.now() - lu < 6e4) return; lu = Date.now();
      appel(':runQuery', {structuredQuery: {from: [{collectionId: 'nahilworld-fil'}], orderBy: [{field: {fieldPath: 'date'}, direction: 'DESCENDING'}], limit: 10}}).then(r => {
        lignes = r.map(x => x.document && x.document.fields).filter(Boolean).map(f => ({prenom: String(f.prenom && f.prenom.stringValue || '').slice(0, 20), jeu: f.jeu && f.jeu.stringValue, date: Date.parse(f.date && f.date.timestampValue)})).filter(l => l.prenom && JEUX[l.jeu] && l.date);
        montrer();
      }).catch(() => {});                  // pas de réseau : le menu marche sans le fil
    };
    lire(); setInterval(() => { montrer(); if (Date.now() - lu > 18e4) lire(); }, 3e4);
    document.addEventListener('visibilitychange', lire); addEventListener('pageshow', lire);
    // jeu ouvert dans le menu (#partie) : on relit le fil quand le jeu se referme
    const partie = document.getElementById('partie');
    if (partie) new MutationObserver(() => { if (partie.hidden){ if (Date.now() - lu > 1e4) lu = 0; setTimeout(lire, 1000); } }).observe(partie, {attributes: true, attributeFilter: ['hidden']});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', menu); else menu();
})();
