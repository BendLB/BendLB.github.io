/* Roma · guide du week-end (11–13 décembre 2026). Aucune dépendance hors Leaflet.
   Données : data/lieux.json, data/programme.json, data/trajets.json, data/pratique.json */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const main = $('#contenu');

let LIEUX = {}, LISTE_LIEUX = [], JOURS = [], TRAJETS = {}, PRATIQUE = [];
let ETAPES = [];            // toutes les étapes, dans l'ordre : {jour, i, e, quand}
let PASSAGES = {};          // lieu -> [{jour, i, e, h, label, enChemin}]

/* ---------- heure de Rome (UTC+1 en décembre) ---------- */
const rome = (date, h = '00:00') => new Date(`${date}T${h}:00+01:00`);
const PARAM_T = new URLSearchParams(location.search).get('maintenant');   // test : ?maintenant=2026-12-12T09:50
const DECALAGE = PARAM_T ? rome(PARAM_T.slice(0, 10), PARAM_T.slice(11, 16)) - Date.now() : 0;
const maintenant = () => new Date(Date.now() + DECALAGE);
const DEPART = rome('2026-12-11', '09:10');
const DEBUT = rome('2026-12-11', '00:00');
const FIN = rome('2026-12-13', '20:25');
const phase = () => { const t = maintenant(); return t < DEBUT ? 'avant' : t <= FIN ? 'pendant' : 'apres'; };
const jourDuJour = () => { const t = maintenant(); return JOURS.find(j => !j.prologue && t >= rome(j.date) && t < new Date(+rome(j.date) + 864e5)); };

/* ---------- formats ---------- */
const fDist = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const fDuree = (min, mode) => {
  const t = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
  return {pied: `${t} à pied`, taxi: `≈ ${t} en taxi`, train: `${t} de train`, metro: `${t} de métro`}[mode] || t;
};
const fDans = ms => { const m = Math.round(ms / 60000); return m <= 0 ? 'maintenant' : m < 60 ? `dans ${m} min` : `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const MODES = {pied: 'À pied', taxi: 'Taxi', train: 'Train', metro: 'Métro'};
const TYPES = {vol: 'Vol', visite: 'Visite', repas: 'À table', pause: 'Pause', info: 'Note', trajet: 'Trajet'};
const CATS = {monument: 'Monument', musee: 'Musée', chemin: 'En chemin', quartier: 'Quartier', resto: 'Table', adresse: 'Adresse', hotel: 'Hôtel', transport: 'Transport'};
const sousTitre = l => l.genre || CATS[l.cat];
const COULEUR_JOUR = {jeudi: '#7d8a96', vendredi: '#c0392b', samedi: '#2f6f9f', dimanche: '#7a4fa0'};

/* ---------- liens vers Plans ---------- */
const plansLieu = l => `https://maps.apple.com/?q=${encodeURIComponent(l.nom)}&ll=${l.lat},${l.lon}`;
const plansTrajet = t => { const d = LIEUX[t.de], a = LIEUX[t.a]; return `https://maps.apple.com/?saddr=${d.lat},${d.lon}&daddr=${a.lat},${a.lon}&dirflg=${{pied: 'w', taxi: 'd'}[t.mode] || 'r'}`; };
const ICO = {
  plans: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  itin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c4 0 3-7 7-7s3-7 7-7"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/></svg>',
  carte: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/></svg>',
  lien: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
};
const btnItin = t => `<a class="btn plein" href="${plansTrajet(t)}" target="_blank" rel="noopener">${ICO.itin}${t.mode === 'pied' ? 'Itinéraire à pied' : 'Itinéraire dans Plans'}</a>`;

/* =====================================================================
   Historique : chaque page a son adresse (#/…), le geste retour d'iOS marche.
   history.state.n = profondeur dans le site ; 0 = arrivée directe.
   ===================================================================== */
const etat = () => history.state || {n: 0};
function aller(href, remplacer = false) {
  if (href === location.hash && !remplacer) return;
  history.replaceState({...etat(), y: scrollY}, '');
  if (remplacer) history.replaceState({n: etat().n}, '', href);
  else history.pushState({n: etat().n + 1}, '', href);
  rendre(); scrollTo(0, 0);
}
function retour() {
  if (!$('#modale').hidden) return history.back();
  if (etat().n > 0) history.back(); else aller('#/', true);
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); aller(a.getAttribute('href'));
});
addEventListener('popstate', e => {
  if (!$('#modale').hidden && !(e.state && e.state.modale)) { fermerModale(false); return; }
  if (rendu === location.hash) return;
  rendre(); requestAnimationFrame(() => scrollTo(0, (e.state && e.state.y) || 0));
});
addEventListener('hashchange', () => { if (rendu !== location.hash) rendre(); });
$('#retour').addEventListener('click', retour);

/* =====================================================================
   Cartes (Leaflet), fond OpenStreetMap ; en mode sombre, un filtre CSS l'assombrit.
   ===================================================================== */
const sombre = matchMedia('(prefers-color-scheme: dark)');
/* Tuiles OpenStreetMap (politique d'usage : attribution visible, pas de préchargement ; seules les tuiles vues sont gardées). */
const ATTRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">les contributeurs d’OpenStreetMap</a>';
const tuiles = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: ATTRIB, maxZoom: 19});
const STYLE = {
  pied: {color: '#b94d23', weight: 5, opacity: .9},
  taxi: {color: '#2f5f8a', weight: 5, opacity: .85, dashArray: '2 9', lineCap: 'round'},
  train: {color: '#5b3f8a', weight: 4, opacity: .85, dashArray: '10 6'},
  metro: {color: '#2e7d4f', weight: 4, opacity: .85, dashArray: '10 6'},
};
let CARTES = [];                       // cartes de la page affichée (détruites en changeant de page)
const oublierCartes = () => { CARTES.forEach(m => m.remove()); CARTES = []; };

function dessinerTrajet(map, t, couleur) {
  const style = {...STYLE[t.mode], ...(couleur ? {color: couleur} : {})};
  const ligne = L.polyline(t.coords, style).addTo(map);
  const de = LIEUX[t.de], a = LIEUX[t.a];
  L.circleMarker([de.lat, de.lon], {radius: 6, color: style.color, weight: 3, fillColor: '#fff', fillOpacity: 1}).addTo(map).bindTooltip(de.nom);
  t.via.forEach((v, k) => L.marker([LIEUX[v].lat, LIEUX[v].lon], {icon: L.divIcon({className: 'repere', html: `<span class="num" style="background:#3f6b3a;width:20px;height:20px;font-size:11px">${k + 1}</span>`, iconSize: [20, 20]})}).addTo(map).bindTooltip(LIEUX[v].nom));
  L.circleMarker([a.lat, a.lon], {radius: 8, color: '#fff', weight: 3, fillColor: style.color, fillOpacity: 1}).addTo(map).bindTooltip(a.nom);
  return ligne;
}

/* mini-cartes : créées seulement quand elles approchent de l'écran, sans interaction */
const observateur = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(en => {
  if (!en.isIntersecting) return;
  observateur.unobserve(en.target); creerMini(en.target);
}), {rootMargin: '250px 0px'}) : null;

function miniHTML(opts) {   // opts : {trajet} ou {lieu}
  const t = opts.trajet && TRAJETS[opts.trajet];
  const titre = t ? `Agrandir la carte du trajet ${LIEUX[t.de].nom} → ${LIEUX[t.a].nom}` : `Agrandir la carte : ${LIEUX[opts.lieu].nom}`;
  return `<div class="minicarte${t && t.simplifie ? ' simplifie' : ''}" ${t ? `data-trajet="${t.id}"` : `data-lieu="${opts.lieu}"`}>
    <div class="attente">Carte…</div>
    <button type="button" class="agrandir" aria-label="${esc(titre)}"><span>Toucher pour agrandir</span></button></div>`;
}
function armerMinis(racine) {
  racine.querySelectorAll('.minicarte:not([data-arme])').forEach(el => {
    el.dataset.arme = '1';
    el.querySelector('.agrandir').addEventListener('click', () => ouvrirModale(el.dataset.trajet ? {trajet: el.dataset.trajet} : {lieu: el.dataset.lieu}));
    observateur ? observateur.observe(el) : creerMini(el);
  });
}
function creerMini(el) {
  if (!window.L || !el.isConnected) return;
  const fixe = {dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, zoomControl: false, tap: false, attributionControl: true, zoomSnap: .25};
  const conteneur = document.createElement('div'); conteneur.style.height = '100%';
  el.prepend(conteneur); el.querySelector('.attente')?.remove();
  const map = L.map(conteneur, fixe); tuiles().addTo(map);
  map.attributionControl.setPrefix(false);
  if (el.dataset.trajet) {
    const ligne = dessinerTrajet(map, TRAJETS[el.dataset.trajet]);
    map.fitBounds(ligne.getBounds(), {padding: [22, 22], maxZoom: 17});
  } else {
    const l = LIEUX[el.dataset.lieu];
    map.setView([l.lat, l.lon], l.horsCarte ? 14 : 16);
    L.marker([l.lat, l.lon], {icon: repere(COULEUR_JOUR[premierJour(l.id)] || '#b94d23')}).addTo(map);
  }
  CARTES.push(map);
}
const repere = (couleur, num) => L.divIcon({className: 'repere', iconSize: num ? [26, 26] : [16, 16],
  html: num ? `<span class="num" style="background:${couleur}">${num}</span>` : `<span class="pt-simple" style="display:block;background:${couleur}"></span>`});

/* carte plein écran (« toucher pour agrandir ») */
let carteModale = null;
function ouvrirModale(opts) {
  const m = $('#modale'); m.hidden = false; document.body.style.overflow = 'hidden';
  history.pushState({...etat(), modale: true}, '');
  carteModale && carteModale.remove();
  carteModale = L.map('modale-carte', {zoomSnap: .25}); tuiles().addTo(carteModale);
  carteModale.attributionControl.setPrefix(false);
  if (opts.trajet) {
    const t = TRAJETS[opts.trajet], ligne = dessinerTrajet(carteModale, t);
    $('#modale-titre').textContent = t.nom || `${LIEUX[t.de].nom} → ${LIEUX[t.a].nom}`;
    $('#modale-info').textContent = `${fDist(t.distance)} · ${fDuree(t.duree, t.mode)}${t.simplifie ? ' · tracé simplifié' : ''}`;
    $('#modale-pied').innerHTML = `<div class="boutons">${btnItin(t)}</div>`;
    carteModale.fitBounds(ligne.getBounds(), {padding: [30, 30]});
  } else {
    const l = LIEUX[opts.lieu];
    $('#modale-titre').textContent = l.nom; $('#modale-info').textContent = CATS[l.cat];
    $('#modale-pied').innerHTML = `<div class="boutons"><a class="btn plein" href="${plansLieu(l)}" target="_blank" rel="noopener">${ICO.plans}Ouvrir dans Plans</a></div>`;
    carteModale.setView([l.lat, l.lon], 16);
    L.marker([l.lat, l.lon], {icon: repere('#b94d23')}).addTo(carteModale);
  }
  setTimeout(() => carteModale.invalidateSize(), 50);
  $('#modale-fermer').focus();
}
function fermerModale(viaBouton = true) {
  if (viaBouton) return history.back();          // le popstate referme
  $('#modale').hidden = true; document.body.style.overflow = '';
  carteModale && (carteModale.remove(), carteModale = null);
}
$('#modale-fermer').addEventListener('click', () => fermerModale(true));
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modale').hidden) fermerModale(true); });

/* =====================================================================
   Morceaux communs
   ===================================================================== */
const lieuMini = id => { const l = LIEUX[id]; return `<div class="lieu-mini">
  <a class="nom" href="#/lieu/${id}">${esc(l.nom)}<small>${esc(sousTitre(l))}</small></a>
  <a class="plans" href="${plansLieu(l)}" target="_blank" rel="noopener" aria-label="Ouvrir ${esc(l.nom)} dans Plans">${ICO.plans}Plans</a></div>`; };
const premierJour = id => (PASSAGES[id] || []).find(p => !p.label)?.jour.id || (PASSAGES[id] || [])[0]?.jour.id;
const lienEtape = (j, i) => `#/programme/${j.id}/${i}`;
const heureEtape = (j, e) => e.h ? rome(j.date, e.h) : null;

/* contenu d'une étape pour une variante donnée (0 = prévu) */
function corpsEtape(j, i, v, lienTitre = true) {
  const e = j.etapes[i];
  const x = v ? {type: e.type, qui: e.qui, ...e.variantes[v - 1]} : e;
  const t = x.trajet && TRAJETS[x.trajet];
  const type = t && x.type === 'trajet' ? MODES[t.mode] : TYPES[x.type];
  let h = `<div class="type">${esc(type)}${x.qui ? ` · <span class="qui">${esc(x.qui)}</span>` : ''}</div>
    <h3>${lienTitre ? `<a href="${lienEtape(j, i)}">${esc(x.titre)}</a>` : esc(x.titre)}</h3>`;
  if (x.texte) h += `<p class="texte">${esc(x.texte)}</p>`;
  if (t) {
    h += `<div class="mesure"><span><b>${fDist(t.distance)}</b></span><span>${fDuree(t.duree, t.mode)}</span>${t.mode === 'pied' ? `<span>de ${esc(LIEUX[t.de].nom)} à ${esc(LIEUX[t.a].nom)}</span>` : ''}</div>`;
    if (t.note) h += `<p class="texte petit" style="margin-top:6px">${esc(t.note)}</p>`;
    if (x.enChemin && x.enChemin.length) h += `<ul class="chemin">${x.enChemin.map(c => `<li><time>${c.h}</time><div><span class="ec">En chemin</span><br><a href="#/lieu/${c.lieu}">${esc(LIEUX[c.lieu].nom)} ›</a><p>${esc(c.texte)}</p></div></li>`).join('')}</ul>`;
    h += miniHTML({trajet: t.id});
    h += `<div class="boutons" style="margin-top:10px">${btnItin(t)}</div>`;
  }
  if (x.lieux && x.lieux.length) h += `<div class="lieux-mini">${x.lieux.map(lieuMini).join('')}</div>`;
  if (x.tables && x.tables.length) h += `<h4 class="sous-liste">Autres tables possibles</h4><div class="lieux-mini">${x.tables.map(lieuMini).join('')}</div>`;
  if (x.adresses && x.adresses.length) h += `<h4 class="sous-liste">Adresses sympas à côté</h4><div class="lieux-mini">${x.adresses.map(lieuMini).join('')}</div>`;
  return h;
}
function htmlVariantes(e) {
  if (!e.variantes || !e.variantes.length) return '';
  return `<div class="variantes" role="group" aria-label="Variantes">${['Prévu', ...e.variantes.map(v => v.label)].map((l, k) =>
    `<button type="button" data-v="${k}" aria-pressed="${k === 0}" class="${l === 'Pluie' ? 'pluie' : ''}">${esc(l)}</button>`).join('')}</div>`;
}
function brancherVariantes(racine) {
  racine.addEventListener('click', ev => {
    const b = ev.target.closest('.variantes button'); if (!b) return;
    const bloc = b.closest('[data-etape]'); const [jid, i] = bloc.dataset.etape.split('/');
    const j = JOURS.find(x => x.id === jid);
    bloc.querySelectorAll('.variantes button').forEach(x => x.setAttribute('aria-pressed', x === b));
    const cible = bloc.querySelector('.corps-etape');
    cible.innerHTML = corpsEtape(j, +i, +b.dataset.v, bloc.dataset.lien !== 'non');
    armerMinis(cible);
  });
}

/* =====================================================================
   Pages
   ===================================================================== */
const PAGES = {};
let rendu = null;

function rendre() {
  rendu = location.hash || '#/';
  const p = rendu.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  oublierCartes();
  const nom = p[0] || 'accueil';
  const page = PAGES[nom] || PAGES.accueil;
  const r = page(...p.slice(1)) || {};
  const accueil = page === PAGES.accueil;
  $('#barre').hidden = accueil;
  $('#titre').textContent = r.titre || '';
  $('#ariane').innerHTML = (r.ariane || []).map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`).join('<span aria-hidden="true">›</span>');
  document.title = accueil ? 'Roma · 11–13 décembre' : `${r.titre} · Roma`;
  document.querySelectorAll('.onglets a').forEach(a => a.dataset.onglet === (r.onglet || nom) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  armerMinis(main);
  r.apres && r.apres();
}

/* ---------- Accueil ---------- */
const CIEL = `<svg class="ciel" viewBox="0 0 390 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="g-ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2340"/><stop offset=".45" stop-color="#6b3a5c"/><stop offset=".72" stop-color="#d9673a"/><stop offset=".92" stop-color="#f2b25a"/></linearGradient>
    <radialGradient id="g-sol"><stop offset="0" stop-color="#fff1c9"/><stop offset=".5" stop-color="#ffd27a"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
    <linearGradient id="g-voile" x1="0" y1="0" x2="0" y2="1"><stop offset=".8" stop-color="#1d1220" stop-opacity="0"/><stop offset="1" stop-color="#1d1220"/></linearGradient>
  </defs>
  <rect width="390" height="420" fill="url(#g-ciel)"/>
  <g fill="#fff" opacity=".7"><circle cx="40" cy="60" r="1"/><circle cx="120" cy="34" r="1.2"/><circle cx="300" cy="50" r="1"/><circle cx="350" cy="110" r=".8"/><circle cx="210" cy="90" r=".8"/><circle cx="80" cy="140" r=".7"/><circle cx="175" cy="22" r=".9"/></g>
  <g transform="translate(0,-112)">
    <g class="soleil"><circle cx="250" cy="400" r="110" fill="url(#g-sol)" opacity=".9"/><circle cx="250" cy="400" r="34" fill="#ffe7a8"/></g>
    <g fill="#8a3f4a" opacity=".75"><path d="M0 450 Q60 425 120 440 T240 432 T390 440 V640 H0Z"/><path d="M292 438 V404 h6 v-10 a26 26 0 0 1 52 0 v10 h6 v34Z"/><rect x="321" y="356" width="4" height="12"/><circle cx="323" cy="354" r="3"/></g>
    <g fill="#4a2338"><path d="M0 480 H390 V640 H0Z"/><path d="M18 480 V420 Q90 404 162 420 V480Z"/><path d="M196 480 V446 h4 v-4 a42 30 0 0 1 84 0 v4 h4 v34Z"/><path d="M178 480 v-30 l28 -14 l28 14 v30Z"/><rect x="146" y="380" width="14" height="100"/><path d="M144 380 l9 -14 l9 14Z"/><path d="M330 480 v-26 a18 18 0 0 1 36 0 v26Z"/><rect x="346" y="420" width="4" height="12"/></g>
    <g fill="#e0874b" opacity=".85">${[28,46,64,82,100,118,136].map(x => `<rect x="${x}" y="431" width="9" height="14" rx="4.5"/><rect x="${x}" y="454" width="9" height="16" rx="4.5"/>`).join('')}</g>
    <g fill="#1d1220"><path d="M0 520 Q100 500 200 515 T390 505 V640 H0Z"/><path d="M60 520 q2 -40 -4 -70" stroke="#1d1220" stroke-width="5" fill="none"/><ellipse cx="54" cy="448" rx="52" ry="16"/><ellipse cx="80" cy="440" rx="30" ry="11"/><path d="M300 516 q-2 -50 6 -86" stroke="#1d1220" stroke-width="5" fill="none"/><ellipse cx="312" cy="428" rx="60" ry="17"/><ellipse cx="282" cy="420" rx="30" ry="10"/><path d="M236 520 q-8 -50 0 -96 q8 46 0 96Z"/><path d="M252 520 q-6 -36 0 -70 q6 34 0 70Z"/></g>
  </g>
  <rect width="390" height="420" fill="url(#g-voile)"/></svg>`;

const DATE_LONGUE = j => rome(j.date).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome'});
function prochaineEtape() {
  const t = maintenant();
  return ETAPES.find(x => x.quand && x.quand > t);
}
function etapeEnCours() {
  const t = maintenant(); let c = null;
  for (const x of ETAPES) if (x.quand && x.quand <= t) c = x;
  return c;
}
function carteJours(etatJour) {
  return `<div class="bloc jours">${JOURS.filter(j => !j.prologue).map(j => {
    const n = +j.date.slice(8);
    const cls = etatJour ? etatJour(j) : '';
    const sous = cls === 'passe' ? 'Terminé' : cls === 'ajd' ? 'Aujourd’hui' : '';
    return `<a class="jour ${cls}" href="#/programme/${j.id}"><div class="date"><span>${j.court}</span><b>${n}</b></div>
      <div><h3>${esc(j.resume)}</h3>${sous ? `<p>${esc(sous)}</p>` : ''}</div><span class="fl" aria-hidden="true">›</span></a>`;
  }).join('')}</div>`;
}
function friseJour(j) {
  const cours = etapeEnCours();
  return `<ol class="frise">${j.etapes.map((e, i) => {
    if (!e.h) return '';
    const q = heureEtape(j, e), fait = q < maintenant() && !(cours && cours.jour === j && cours.i === i);
    const cls = e.type === 'trajet' ? 'trajet' : '';
    return `<li class="${cls} ${fait ? 'fait' : ''} ${cours && cours.jour === j && cours.i === i ? 'encours' : ''}"><time>${e.h}</time><i class="pt"></i><a href="${lienEtape(j, i)}"><span>${esc(e.titre)}</span></a></li>`;
  }).join('')}</ol>`;
}
PAGES.accueil = () => {
  const ph = phase(), j = jourDuJour();
  const kmPied = Object.values(JOURS).flatMap(x => x.prologue ? [] : x.etapes).filter(e => e.trajet && TRAJETS[e.trajet].mode === 'pied').reduce((s, e) => s + TRAJETS[e.trajet].distance, 0);
  let h = `<header class="heros ${ph === 'avant' ? '' : 'compact'}">${CIEL}<div class="heros-contenu">`;
  if (ph === 'avant') {
    h += `<div class="sur">Week-end à quatre · 11–13 déc. 2026</div><h1 class="roma">Roma</h1>
      <p class="accroche">Benoît, Astrid, Léonard et Mélissa.</p>
      <div class="rebours" role="timer" aria-label="Temps avant le départ"><div><b id="rj">–</b><span>jours</span></div><div><b id="rh">–</b><span>heures</span></div><div><b id="rm">–</b><span>minutes</span></div></div>
      <a class="cta" href="#/programme/vendredi"><span>Le programme de vendredi<small>Arrivée, Monti, la Doria Pamphilj</small></span><span class="fl" aria-hidden="true">→</span></a>`;
  } else if (ph === 'pendant') {
    const num = JOURS.filter(x => !x.prologue).indexOf(j) + 1;
    h += `<div class="sur">Jour ${num} sur 3 · ${esc(DATE_LONGUE(j))}</div><h1 class="roma">Roma</h1>
      <p class="accroche">${esc({vendredi: 'Arrivée à Fiumicino à 11:15, puis Monti.', samedi: 'Villa Médicis à 15:00, puis le coucher du soleil au Pincio vers 16:40.', dimanche: 'Ostia Antica, puis le vol de 18:05.'}[j.id])}</p>`;
  } else {
    h += `<div class="sur">11–13 décembre 2026</div><h1 class="roma">Grazie, Roma</h1><p class="accroche">Le week-end est fini ; le guide reste là pour les souvenirs.</p>`;
  }
  h += `</div></header><div class="page">`;

  if (ph === 'pendant') {
    const p = prochaineEtape();
    h += `<section class="bloc" aria-labelledby="ajd"><div class="ajd-tete"><h2 id="ajd">Aujourd’hui, ${esc(j.nom.toLowerCase())}</h2><a href="#/programme/${j.id}" class="petit">Toute la journée ›</a></div>`;
    if (p) {
      const e = p.e, t = e.trajet && TRAJETS[e.trajet], l = e.lieux && LIEUX[e.lieux[0]];
      const demain = p.jour !== j ? ` · ${p.jour.nom.toLowerCase()}` : '';
      h += `<div class="prochaine"><div class="sur">Prochaine étape${demain} · ${fDans(p.quand - maintenant())}</div>
        <h3>${esc(e.titre)}</h3><p>${e.h}${t ? ` · ${fDist(t.distance)} · ${fDuree(t.duree, t.mode)}` : l ? ` · ${esc(l.nom)}` : ''}${e.qui ? ` · ${esc(e.qui)}` : ''}</p>
        <div class="boutons">${t ? `<a class="btn large" href="${plansTrajet(t)}" target="_blank" rel="noopener">${ICO.itin}${t.mode === 'pied' ? 'Itinéraire à pied' : 'Itinéraire'}</a>`
          : l ? `<a class="btn large" href="${plansLieu(l)}" target="_blank" rel="noopener">${ICO.plans}Plans</a>` : ''}
          <a class="btn sec large" href="${lienEtape(p.jour, p.i)}">Le détail</a></div></div>`;
    }
    h += friseJour(j) + `</section>`;
    h += `<section><h2 class="section-titre">Les trois jours</h2>${carteJours(x => x.date < j.date ? 'passe' : x === j ? 'ajd' : '')}</section>`;
  } else {
    h += `<section><h2 class="section-titre">Les trois jours</h2>${carteJours()}</section>`;
    if (ph === 'avant') h += `<section><h2 class="section-titre">Les voyageurs</h2><div class="bloc voyageurs">
      <div class="visages" aria-hidden="true"><i style="background:#b94d23">B</i><i style="background:#3f6b3a">A</i><i style="background:#2f5f8a">L</i><i style="background:#8a3f7a">M</i></div>
      <p class="petit"><b>Léonard et Mélissa</b> : du jeudi 10 (<a href="#/programme/jeudi">leur jeudi</a>) au dimanche 13, vol à 10:00.<br><b>Benoît et Astrid</b> : du vendredi 11 à 11:15 au dimanche 13 à 18:05.</p></div></section>`;
  }
  h += `<section><h2 class="section-titre">Repères</h2><div class="reperes">
      <div><b>13° / 4°</b><span>jour / nuit</span></div><div><b>16 h 40</b><span>coucher du soleil</span></div><div><b>≈ ${Math.round(kmPied / 1000)} km</b><span>à pied, ven. et sam.</span></div></div></section>
    <section class="boutons"><a class="btn large" href="#/carte">${ICO.carte}La carte</a><a class="btn large" href="#/pratique">Vols et hôtels</a></section></div>`;
  main.innerHTML = h;

  return {onglet: 'accueil', apres() {
    if (ph !== 'avant') return;
    const maj = () => { const s = Math.max(0, (DEPART - maintenant()) / 1000); const rj = $('#rj'); if (!rj) return;
      rj.textContent = Math.floor(s / 86400); $('#rh').textContent = String(Math.floor(s % 86400 / 3600)).padStart(2, '0'); $('#rm').textContent = String(Math.floor(s % 3600 / 60)).padStart(2, '0'); };
    maj();
  }};
};
setInterval(() => {   // l'accueil se met à jour tout seul (compte à rebours, prochaine étape)
  if ((location.hash || '#/') !== '#/' || !$('#modale').hidden) return;
  if (phase() === 'avant' && $('#rj')) { const s = Math.max(0, (DEPART - maintenant()) / 1000); $('#rj').textContent = Math.floor(s / 86400); $('#rh').textContent = String(Math.floor(s % 86400 / 3600)).padStart(2, '0'); $('#rm').textContent = String(Math.floor(s % 3600 / 60)).padStart(2, '0'); }
  else if (phase() === 'pendant') { const y = scrollY; rendre(); scrollTo(0, y); }
}, 30000);

/* ---------- Programme ---------- */
function selecteurJours(actif) {
  return `<nav class="selecteur" aria-label="Jours">${JOURS.map(j => `<a href="#/programme/${j.id}" ${j === actif ? 'aria-current="page"' : ''}><small>${j.court}</small><b>${+j.date.slice(8)}</b></a>`).join('')}</nav>`;
}
PAGES.programme = (jid, i) => {
  if (!jid) { const j = phase() === 'pendant' ? jourDuJour() : JOURS.find(x => x.id === 'vendredi'); history.replaceState(etat(), '', `#/programme/${j.id}`); rendu = location.hash; jid = j.id; }
  const j = JOURS.find(x => x.id === jid);
  if (!j) return pageIntrouvable();
  if (i !== undefined) return pageEtape(j, +i);
  const cours = etapeEnCours();
  const idx = JOURS.indexOf(j), prec = JOURS[idx - 1], suiv = JOURS[idx + 1];
  main.innerHTML = `<div class="page">${selecteurJours(j)}
    <div class="jour-tete"><h2>${esc(j.titre)}</h2><p>${esc(j.resume)}</p></div>
    <ol class="etapes">${j.etapes.map((e, k) => `<li class="etape ${e.type} ${cours && cours.jour === j && cours.i === k ? 'maintenant' : ''}" id="e${k}">
      <div class="heure">${e.h || ''}</div>
      <div class="carte-etape" data-etape="${j.id}/${k}">${htmlVariantes(e)}<div class="corps-etape">${corpsEtape(j, k, 0)}</div></div></li>`).join('')}</ol>
    <nav class="suite" aria-label="Jour précédent ou suivant">
      ${prec ? `<a href="#/programme/${prec.id}"><small>‹ Jour précédent</small><b>${esc(prec.nom)}</b></a>` : '<span class="vide"></span>'}
      ${suiv ? `<a class="suiv" href="#/programme/${suiv.id}"><small>Jour suivant ›</small><b>${esc(suiv.nom)}</b></a>` : `<a class="suiv" href="#/pratique"><small>Et ensuite ›</small><b>Infos pratiques</b></a>`}
    </nav>
    <a class="btn" href="#/carte/${j.id}">${ICO.carte}Voir ${j.nom.toLowerCase()} sur la carte</a></div>`;
  brancherVariantes(main);
  return {titre: j.titre, ariane: [['Programme', null]], onglet: 'programme'};
};
function pageEtape(j, i) {
  const e = j.etapes[i]; if (!e) return pageIntrouvable();
  const pos = ETAPES.findIndex(x => x.jour === j && x.i === i), prec = ETAPES[pos - 1], suiv = ETAPES[pos + 1];
  const nomEt = x => `${x.e.h ? x.e.h + ' · ' : ''}${x.e.titre}`;
  main.innerHTML = `<div class="page etape-seule">
    <div><div class="heure-grande">${e.h || j.nom}</div><p class="doux">${esc(DATE_LONGUE(j))}</p></div>
    <div class="carte-etape" data-etape="${j.id}/${i}" data-lien="non">${htmlVariantes(e)}<div class="corps-etape">${corpsEtape(j, i, 0, false)}</div></div>
    <nav class="suite" aria-label="Étape précédente ou suivante">
      ${prec ? `<a href="${lienEtape(prec.jour, prec.i)}"><small>‹ Étape précédente${prec.jour !== j ? ` (${prec.jour.nom.toLowerCase()})` : ''}</small><b>${esc(nomEt(prec))}</b></a>` : '<span class="vide"></span>'}
      ${suiv ? `<a class="suiv" href="${lienEtape(suiv.jour, suiv.i)}"><small>Étape suivante${suiv.jour !== j ? ` (${suiv.jour.nom.toLowerCase()})` : ''} ›</small><b>${esc(nomEt(suiv))}</b></a>` : '<span class="vide"></span>'}
    </nav>
    <a class="btn" href="#/programme/${j.id}">Toute la journée de ${j.nom.toLowerCase()}</a></div>`;
  brancherVariantes(main);
  return {titre: e.titre, ariane: [['Programme', '#/programme/' + j.id], [j.nom, '#/programme/' + j.id], [e.h || 'Étape', null]], onglet: 'programme'};
}

/* ---------- Carte générale ---------- */
let carteLieuVise = null;
PAGES.carte = (filtre = 'tout', viser) => {
  const j = JOURS.find(x => x.id === filtre);
  if (!j) filtre = 'tout';
  carteLieuVise = viser || null;
  // lieux affichés et ordre de passage
  let ordre = [];
  if (j) j.etapes.forEach(e => { [...(e.enChemin || []).map(c => c.lieu), ...(e.lieux || [])].forEach(id => { if (!ordre.includes(id)) ordre.push(id); }); });
  const affiches = j ? ordre : LISTE_LIEUX.map(l => l.id);
  const couleur = id => j ? COULEUR_JOUR[j.id] : LIEUX[id].cat === 'hotel' ? '#d99a2b' : COULEUR_JOUR[premierJour(id)] || '#8a7a70';
  const quand = id => (PASSAGES[id] || []).filter(p => !j || p.jour === j).map(p => `${p.jour.court} ${p.h || ''}${p.label ? ` (${p.label})` : ''}`.trim()).join(' · ');
  main.innerHTML = `<div class="page page-carte">
    <div class="filtres" role="group" aria-label="Filtrer par jour">${[['tout', 'Tout'], ...JOURS.map(x => [x.id, x.nom])].map(([id, nom]) =>
      `<button type="button" data-f="${id}" aria-pressed="${id === filtre}">${id !== 'tout' ? `<i style="background:${COULEUR_JOUR[id]}"></i>` : ''}${nom}</button>`).join('')}</div>
    <div id="grande-carte" role="region" aria-label="Carte de Rome"></div>
    <p class="petit doux" style="padding:10px 14px 0;max-width:720px;margin:0 auto">${j ? `Étapes de ${j.nom.toLowerCase()} numérotées dans l’ordre de passage ; les traits montrent les déplacements.` : 'Toutes les adresses. Couleur = jour de passage. Choisir un jour pour voir l’ordre de passage.'}</p>
    <ol class="liste-carte">${affiches.map((id, k) => { const l = LIEUX[id]; return `<li><button type="button" data-id="${id}">
      <span class="num" style="background:${couleur(id)}">${j ? k + 1 : ''}</span><span><b>${esc(l.nom)}</b><small>${esc(CATS[l.cat])}${quand(id) ? ' · ' + esc(quand(id)) : ''}</small></span></button></li>`; }).join('')}</ol></div>`;

  return {titre: j ? `Carte de ${j.nom.toLowerCase()}` : 'La carte', ariane: [['Carte', null]], onglet: 'carte', apres() {
    const map = L.map('grande-carte', {zoomSnap: .25, tap: true}); tuiles().addTo(map); CARTES.push(map);
    map.attributionControl.setPrefix(false);
    const marq = {};
    if (j) j.etapes.forEach(e => { if (e.trajet) dessinerTraitSimple(map, TRAJETS[e.trajet], COULEUR_JOUR[j.id]); });
    affiches.forEach((id, k) => {
      const l = LIEUX[id];
      marq[id] = L.marker([l.lat, l.lon], {icon: repere(couleur(id), j ? k + 1 : null), title: l.nom, zIndexOffset: j ? 1000 - k : 0}).addTo(map)
        .bindPopup(`<b>${esc(l.nom)}</b><br><span class="doux">${esc(CATS[l.cat])}${quand(id) ? ' · ' + esc(quand(id)) : ''}</span><div class="boutons"><a class="btn" href="#/lieu/${id}">La fiche</a><a class="btn plein" href="${plansLieu(l)}" target="_blank" rel="noopener">Plans</a></div>`);
    });
    const cadre = affiches.filter(id => j || !LIEUX[id].horsCarte).map(id => [LIEUX[id].lat, LIEUX[id].lon]);
    map.fitBounds(cadre, {padding: [24, 24], maxZoom: 16});
    if (viser && marq[viser]) { map.setView([LIEUX[viser].lat, LIEUX[viser].lon], 16); marq[viser].openPopup(); }
    main.querySelector('.filtres').addEventListener('click', e => { const b = e.target.closest('button'); if (b) aller(b.dataset.f === 'tout' ? '#/carte' : `#/carte/${b.dataset.f}`, true); });
    main.querySelector('.liste-carte').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      const l = LIEUX[b.dataset.id]; scrollTo({top: 0, behavior: 'smooth'}); map.setView([l.lat, l.lon], Math.max(map.getZoom(), 16)); marq[b.dataset.id].openPopup(); });
  }};
};
function dessinerTraitSimple(map, t, couleur) { L.polyline(t.coords, {...STYLE[t.mode], color: couleur, weight: 4, opacity: .55}).addTo(map); }

/* ---------- Lieux ---------- */
let rechercheLieux = '', catLieux = 'tout';
const sansAccents = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const rangPassage = id => { const p = (PASSAGES[id] || [])[0]; if (!p) return 1e9; return JOURS.indexOf(p.jour) * 1e5 + (p.h ? +p.h.replace(':', '') : 0) + (p.label ? 5e4 : 0); };
PAGES.lieux = () => {
  const cats = [['tout', 'Tout'], ['monument', 'Monuments'], ['musee', 'Musées'], ['chemin', 'En chemin'], ['quartier', 'Quartiers'], ['resto', 'Tables'], ['adresse', 'Adresses'], ['hotel', 'Hôtels'], ['transport', 'Transports']];
  main.innerHTML = `<div class="page page-lieux">
    <div class="recherche"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
      <input type="search" id="q" placeholder="Un lieu, une œuvre, un quartier…" aria-label="Chercher un lieu" value="${esc(rechercheLieux)}" autocomplete="off"></div>
    <div class="filtres" role="group" aria-label="Catégories">${cats.map(([id, n]) => `<button type="button" data-c="${id}" aria-pressed="${id === catLieux}">${n}</button>`).join('')}</div>
    <p class="compte" id="compte" aria-live="polite"></p><div class="cartes-lieux" id="cartes-lieux"></div></div>`;
  const dessiner = () => {
    const q = sansAccents(rechercheLieux.trim());
    const l = LISTE_LIEUX.filter(x => (catLieux === 'tout' || x.cat === catLieux) && (!q || sansAccents([x.nom, x.resume, x.regarder, ...(x.creuser || []), x.pratique].join(' ')).includes(q)))
      .sort((a, b) => rangPassage(a.id) - rangPassage(b.id));
    $('#compte').textContent = `${l.length} lieu${l.length > 1 ? 'x' : ''}`;
    $('#cartes-lieux').innerHTML = l.length ? l.map(x => { const p = (PASSAGES[x.id] || []).map(p => `${p.jour.court} ${p.h || ''}${p.label ? ` (${p.label})` : ''}`.trim());
      return `<a class="carte-lieu" href="#/lieu/${x.id}"><div class="meta">${esc(sousTitre(x))}${p.length ? ' · ' + esc(p.slice(0, 3).join(' · ')) : ''}</div><h3>${esc(x.nom)}</h3><p>${esc(x.resume)}</p></a>`; }).join('')
      : '<p class="vide-msg">Aucun lieu ne correspond.</p>';
  };
  dessiner();
  $('#q').addEventListener('input', e => { rechercheLieux = e.target.value; dessiner(); });
  main.querySelector('.filtres').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; catLieux = b.dataset.c;
    main.querySelectorAll('.filtres button').forEach(x => x.setAttribute('aria-pressed', x === b)); dessiner(); });
  return {titre: 'Les lieux', ariane: [['Lieux', null]], onglet: 'lieux'};
};

PAGES.lieu = id => {
  const l = LIEUX[id]; if (!l) return pageIntrouvable();
  const p = PASSAGES[id] || [];
  main.innerHTML = `<article class="page fiche">
    <div class="fiche-tete"><div class="cat">${esc(sousTitre(l))}</div><h2>${esc(l.nom)}</h2><p>${esc(l.resume)}</p></div>
    <div class="boutons"><a class="btn plein large" href="${plansLieu(l)}" target="_blank" rel="noopener">${ICO.plans}Ouvrir dans Plans</a>${l.horsCarte ? '' : `<a class="btn large" href="#/carte/tout/${id}">${ICO.carte}Sur la carte</a>`}</div>
    ${p.length ? `<section class="passages"><h3>Au programme</h3><ul>${p.map(x => `<li><a href="${lienEtape(x.jour, x.i)}"><b>${x.jour.court} ${x.h || ''}</b><span>${esc(x.titre)} ${x.label ? `<i>· ${esc(x.label)}</i>` : ''}${x.enChemin ? ' <i>· en chemin</i>' : ''}</span></a></li>`).join('')}</ul></section>` : ''}
    ${l.regarder ? `<section class="regarder"><h3>À regarder</h3><p>${esc(l.regarder)}</p></section>` : ''}
    ${l.creuser ? `<section class="creuser"><h3>Pour creuser</h3>${l.creuser.map(x => `<p>${esc(x)}</p>`).join('')}</section>` : ''}
    ${l.pratique || l.url ? `<section class="infos bloc"><h3>Infos pratiques</h3>${l.pratique ? `<p>${esc(l.pratique)}</p>` : ''}${l.url ? `<p style="margin-top:10px"><a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${ICO.lien}${esc(l.urlNom || 'Site officiel')}</a></p>` : ''}</section>` : ''}
    ${miniHTML({lieu: id})}
  </article>`;
  return {titre: l.nom, ariane: [['Lieux', '#/lieux'], [CATS[l.cat], null]], onglet: 'lieux'};
};

/* ---------- Pratique ---------- */
PAGES.pratique = () => {
  main.innerHTML = `<div class="page pratique">${PRATIQUE.map((s, k) => `<details ${s.ouvert ? 'open' : ''} id="p-${k}"><summary>${esc(s.titre)}</summary><div class="corps">${s.html}</div></details>`).join('')}</div>`;
  return {titre: 'Infos pratiques', ariane: [['Pratique', null]], onglet: 'pratique'};
};

function pageIntrouvable() {
  main.innerHTML = `<div class="page"><p class="vide-msg">Cette page n’existe pas.</p><a class="btn" href="#/">Retour à l’accueil</a></div>`;
  return {titre: 'Page introuvable'};
}

/* =====================================================================
   Démarrage
   ===================================================================== */
async function demarrer() {
  const charger = n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); });
  const [lx, pg, tr, pr] = await Promise.all(['lieux', 'programme', 'trajets', 'pratique'].map(charger));
  LISTE_LIEUX = lx; LIEUX = Object.fromEntries(lx.map(l => [l.id, l])); JOURS = pg; TRAJETS = tr; PRATIQUE = pr;
  JOURS.forEach(j => j.etapes.forEach((e, i) => {
    ETAPES.push({jour: j, i, e, quand: heureEtape(j, e)});
    const noter = (id, x, label, enChemin, h) => (PASSAGES[id] = PASSAGES[id] || []).push({jour: j, i, h: h || e.h, titre: x.titre, label, enChemin});
    [e, ...(e.variantes || [])].forEach((x, k) => {
      const label = k ? x.label : null;
      (x.lieux || []).forEach(id => noter(id, x, label));
      (x.tables || []).forEach(id => noter(id, x, label ? label + ', autre table' : 'autre table'));
      (x.adresses || []).forEach(id => noter(id, x, label ? label + ', à côté' : 'à côté'));
      (x.enChemin || []).forEach(c => noter(c.lieu, x, label, true, c.h));
    });
  }));
  if (!history.state) history.replaceState({n: 0}, '');
  rendre();
}
demarrer().catch(err => { main.innerHTML = `<div class="page"><p class="vide-msg">Impossible de charger le guide (${esc(err.message)}). Vérifiez la connexion puis rechargez.</p></div>`; console.error(err); });

/* hors ligne : service worker */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nv = reg.installing;
      nv && nv.addEventListener('statechange', () => {
        if (nv.state === 'installed' && navigator.serviceWorker.controller) {
          const d = document.createElement('div'); d.className = 'maj';
          d.innerHTML = '<span>Le guide a été mis à jour.</span><button type="button">Recharger</button>';
          d.querySelector('button').onclick = () => location.reload(); document.body.append(d);
        }
      });
    });
  }).catch(() => {});
}
