import { confirmer } from '../ui/dialogue.jsx';
import { Jauge } from '../ui/Salle.jsx';
import { FileUp, MoreHorizontal, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATS, CAT_KEYS, LINES } from '../core/venue.js';
import { ETATS, FAMILLES, PAY, SOURCES, dateLabel, describeN, editReservation, expected, ligneVers, linesOf, missing, moveTo, optimize, placeElsewhere, placeMissing, plural, publicTexte, release, removeReservation, restore, seatsOf, setHere, setPay, setSeated, sum, toggleBlocked, today, toggleSeat, whereText } from '../core/seance.js';
import { reglagesSpectacle } from '../core/programme.js';
import { prefs } from '../core/local.js';
import { dansLaSemaine, suivi, traitee } from '../core/billetterie.js';
import { ClientSansNom, VentesSansNom } from '../ui/SansNom.jsx';
import { estimer, lireTarifs, montantDe, placesOffertes } from '../core/finances.js';
import { euro } from '../core/types.js';
import { ClientForm, PasteForm, ReservationForm } from '../ui/forms.jsx';
import ImportPdf from './ImportPdf.jsx';
import PlanSalle from '../ui/PlanSalle.jsx';
import Sheet from '../ui/Sheet.jsx';
import { Fig } from '../ui/Fig.jsx';

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const STATUTS = {
  attendus: ['Attendus', (g) => expected(g) > 0],
  arrives: ['Arrivés', (g) => g.here > 0],
  regler: ['À régler', (g) => g.pay === 'non'],
  sans: ['Sans place', (g, doc, venue) => missing(doc, venue, g).length > 0],
  absents: ['Places libérées', (g) => g.absent > 0],
  sansnom: ['Ventes sans nom', (g) => !!g.contingent],
};
// Ce que montrent les couleurs, dans la liste comme sur le plan
const ARRIVEE = { attendu: ['Attendus', '#ff8c42'], partiel: ['En partie', '#ffd21f'], arrive: ['Arrivés', '#4cc9f0'], installe: ['Installés', '#7ae582'] };
const arrivee = (g) => (g.seated ? 'installe' : g.here ? (expected(g) ? 'partiel' : 'arrive') : 'attendu');
// Un groupe, une couleur, pour se repérer et se parler ; elles évitent le vert, le jaune et le rose des autres origines
const COULEURS_GROUPES = ['#4cc9f0', '#ff8c42', '#b48cff', '#ff5d73', '#5b7cff', '#d9a066', '#1fc2ae', '#e6e8f5'];
const ARC = `conic-gradient(${COULEURS_GROUPES.slice(0, 5).map((c, i) => `${c} ${i * 20}% ${(i + 1) * 20}%`).join(', ')})`;
const COULEURS = {
  groupe: ['Groupes', (g, rang) => (familleDe(g) === 'groupe' ? COULEURS_GROUPES[rang % COULEURS_GROUPES.length] : FAMILLES[familleDe(g)].color), () => [['Groupes, une couleur chacun', ARC], ...Object.entries(FAMILLES).filter(([k]) => k !== 'groupe').map(([, x]) => [x.label, x.color])]],
  origine: ['Origine', (g) => FAMILLES[familleDe(g)].color, () => Object.values(FAMILLES).map((x) => [x.label, x.color])],
  arrivee: ['Arrivée', (g) => ARRIVEE[arrivee(g)][1], () => Object.values(ARRIVEE)],
  paiement: ['Paiement', (g) => PAY[g.pay].color, () => Object.values(PAY).map((p) => [p.label, p.color])],
};
const TRIS = { nom: ['Par nom', (a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })], numero: ['Par numéro', (a, b) => a.num - b.num], attendus: ['Attendus d’abord', (a, b) => (a.here > 0) - (b.here > 0) || a.name.localeCompare(b.name, 'fr', { numeric: true })] };
const SANS_FILTRE = { famille: '', source: '', cat: '', statut: '' };
const familleDe = (g) => SOURCES[g.source].famille;
// « Fnac / France Billet » devient « Fnac », « Groupe (bureau) » devient « Groupe »
const court = (k) => SOURCES[k].label.split(/ [/(]/)[0];

function usePetit() {
  const mq = useMemo(() => matchMedia('(max-width: 820px)'), []);
  const [petit, setPetit] = useState(mq.matches);
  useEffect(() => { const f = () => setPetit(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, [mq]);
  return petit;
}

export default function Accueil({ app }) {
  const { doc, venue, stats: s, change, say } = app;
  const [q, setQ] = useState('');
  const [f, setF] = useState(SANS_FILTRE);
  const [sheet, setSheet] = useState(app.target === 'importer' ? 'import' : null); // 'client' | 'add' | 'import' | 'outils' | 'seance' | {edit} | {arrive} | {sansnom}
  const [importer, setImporter] = useState('pdf'); // 'pdf' | 'liste' | 'sansnom'
  const [mode, setMode] = useState(null); // outil du plan : 'move' | 'seats' | 'block'
  const [ligne, setLigne] = useState(null); // catégorie en cours de déplacement
  const [partie, setPartie] = useState(null); // seulement quelques places : { ligne, ids, ou }
  const [etendue, setEtendue] = useState('place');
  const [peinture, setPeinture] = useState(() => (COULEURS[prefs.get('reperes')] ? prefs.get('reperes') : 'groupe'));
  const [tri, setTri] = useState(() => (TRIS[prefs.get('tri')] ? prefs.get('tri') : 'nom'));
  const spectacle = reglagesSpectacle(app.etat);
  const [sel, setSel] = useState(app.target);
  const [onglet, setOnglet] = useState('liste'); // sur téléphone : 'liste' ou 'plan'
  const [vue, setVue] = useState(null);
  const petit = usePetit(), colonne = useRef(null);

  const garde = (g, x, texte = q) => (!texte.trim() || plain(`${g.name} ${g.ref} ${g.num}`).includes(plain(texte.trim())))
    && (!x.famille || familleDe(g) === x.famille) && (!x.source || g.source === x.source) && (!x.cat || linesOf(g).some((c) => LINES[c].cat === x.cat)) && (!x.statut || STATUTS[x.statut][1](g, doc, venue));
  const filtre = q.trim() !== '' || Object.values(f).some(Boolean);
  const list = doc.groups.filter((g) => garde(g, f)).sort(TRIS[tri][1]);
  const vifs = useMemo(() => (filtre ? new Set(list.map((g) => g.id)) : null), [doc, q, f]);
  const colors = useMemo(() => {
    // La couleur vient du numéro du groupe : elle ne change pas quand on en ajoute ou en retire un autre
    const pris = new Set(), N = COULEURS_GROUPES.length;
    return Object.fromEntries(doc.groups.map((g) => {
      let rang = (g.num - 1) % N;
      if (familleDe(g) === 'groupe') { for (let i = 0; i < N && pris.size < N && pris.has(rang); i++) rang = (rang + 1) % N; pris.add(rang); }
      return [g.id, COULEURS[peinture][1](g, rang)];
    }));
  }, [doc.groups, peinture]);
  // Une réservation masquée par le filtre n'est plus sélectionnée
  const choisie = list.find((g) => g.id === sel) || null;
  const filtrer = (x) => setF({ ...f, ...x });

  useEffect(() => { if (choisie) colonne.current?.querySelector('.rv.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [choisie?.id, onglet]);
  useEffect(() => {
    const touche = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (modeRef.current) setMode(null); else setSel(null); } };
    addEventListener('keydown', touche);
    return () => removeEventListener('keydown', touche);
  }, []);
  const modeRef = useRef(null);
  modeRef.current = mode;
  // Un outil n'a de sens que pour la réservation choisie
  useEffect(() => { if (mode && mode !== 'block' && !choisie) setMode(null); }, [mode, choisie?.id]);
  const places = (g, d = doc) => seatsOf(d, venue, g.id);
  // Depuis la liste : le plan se remet en entier pour que les places allumées soient toujours visibles
  const choisir = (g) => { const id = choisie?.id === g.id ? null : g.id; setSel(id); setMode(null); setVue({ k: Date.now() }); };
  const surPlan = (g, d) => { setSel(g.id); setOnglet('plan'); setVue({ seats: places(g, d), marge: 80, k: Date.now() }); };
  const appliquer = (r, msg) => { if (r.error) { say(r.error); return false; } change(r.doc, msg); return true; };
  const deplacer = (g) => { setSel(g.id); setLigne(null); setPartie(null); setMode('move'); setOnglet('plan'); setVue({ k: Date.now() }); };
  const parPlace = (g) => { setSel(g.id); setMode('seats'); setOnglet('plan'); setVue({ seats: places(g), marge: 60, k: Date.now() }); };
  const ailleurs = (g, de, vers, k) => { const r = placeElsewhere(doc, venue, g, de, vers, k); change(r.doc, `${plural(r.seats.length, 'personne')} de ${g.name} en ${CATS[vers].label}.`); };
  const reoptimiser = async () => {
    setSheet(null);
    if (doc.etat === 'en_cours' && !await confirmer('Le spectacle est commencé. Réoptimiser peut changer les places de ceux qui ne sont pas encore arrivés.', 'Réoptimiser')) return;
    const r = optimize(doc, venue);
    if (!r.moved) { say('Rien à réorganiser : tout le monde est arrivé ou verrouillé.'); return; }
    change(r.doc, `${plural(r.moved, 'réservation')} réorganisée${r.moved > 1 ? 's' : ''}${r.kept ? `, ${r.kept} non touchée${r.kept > 1 ? 's' : ''}` : ''}.`);
    setVue({ k: Date.now() });
  };
  const peindre = (k) => { setPeinture(k); prefs.set('reperes', k); };
  // La partie déplacée suit la place touchée : toucher un balcon déplace ses balcons, jamais ses places de face
  const deplacerVers = async (place) => {
    const g = choisie, ici = doc.seats[place.id];
    if (ici?.startsWith(`${g.id}:`)) {
      const c = ici.split(':')[1], ids = seatsOf(doc, venue, g.id, c).filter((s) => s.sector === place.sector).map((s) => s.id);
      // On peut réunir plusieurs balcons ou loges de la même catégorie, et en retirer un en le touchant à nouveau
      const deja = partie?.ligne === c ? partie : { ids: [], ou: [] }, retire = deja.ids.includes(place.id), hors = new Set(ids);
      const reste = { ligne: c, ids: [...deja.ids.filter((x) => !hors.has(x)), ...(retire ? [] : ids)], ou: [...deja.ou.filter((x) => x !== place.sector.label), ...(retire ? [] : [place.sector.label])] };
      setLigne(reste.ids.length ? c : null); setPartie(reste.ids.length ? reste : null);
      return;
    }
    if (ici || doc.blocked.includes(place.id)) { say(ici ? 'Place déjà prise : touchez une place libre.' : 'Place condamnée : touchez une place libre.'); return; }
    const c = partie?.ligne || ligneVers(doc, venue, g, place.cat, ligne) || ligne || (linesOf(g).length === 1 ? linesOf(g)[0] : null);
    if (!c) { say(`${g.name} n’a pas de places en ${CATS[place.cat].label}. Choisissez d’abord la partie à déplacer.`); return; }
    const k = partie ? partie.ids.length : g.absent ? seatsOf(doc, venue, g.id, c).length : g.n[c], gradin = (x) => x === 'face' || x === 'cote', de = LINES[c].cat;
    if (de !== place.cat && !(gradin(de) && gradin(place.cat)) && !await confirmer(`Installer ${plural(k, 'place')} ${LINES[c].label} de ${g.name} en ${CATS[place.cat].label} ?`, 'Installer')) return;
    if (appliquer(moveTo(doc, venue, g, c, place, partie?.ids), `${g.name} : ${plural(k, 'place')} (${LINES[c].label}) déplacée${k > 1 ? 's' : ''}, les anciennes sont libérées.`)) { setMode(null); setPartie(null); setVue({ k: Date.now() }); }
  };
  const toucher = (place) => {
    if (mode === 'block') { const r = toggleBlocked(doc, place, etendue); appliquer(r, r.error ? '' : `${plural(r.nombre, 'place')} ${r.rouvrir ? 'rouverte' : 'condamnée'}${r.nombre > 1 ? 's' : ''}.`); return; }
    if (mode === 'seats' && choisie) { appliquer(toggleSeat(doc, venue, choisie, place)); return; }
    if (mode === 'move' && choisie) {
      deplacerVers(place);
      return;
    }
    const id = doc.seats[place.id]?.split(':')[0];
    if (!id) { setSel(null); say(`Place ${place.code} (${place.sector.label}, rang ${place.rang}, n° ${place.no}) : ${doc.blocked.includes(place.id) ? 'condamnée' : 'libre'}.`); return; }
    const g = doc.groups.find((x) => x.id === id);
    if (g && !garde(g, f)) { setF(SANS_FILTRE); setQ(''); }
    setSel(id === choisie?.id ? null : id);
  };
  const ajouter = (l, place) => {
    const r = app.addTo(l, place);
    setSheet(null); setMode(null); setQ(''); setF(SANS_FILTRE);
    if (r.groups.length !== 1) { setSel(null); return; }
    const g = r.groups[0];
    if (petit && g.source === 'caisse') surPlan(g, r.doc); else { setSel(g.id); setVue({ k: Date.now() }); }
  };

  const late = doc.groups.filter((g) => expected(g) > 0);
  const lateFree = late.filter((g) => g.pay === 'non' && g.source === 'site'), latePaid = late.filter((g) => g.pay !== 'non');
  const people = (gs) => gs.reduce((t, g) => t + expected(g), 0);
  const free1 = (g) => { const r = release(doc, venue, g); if (r.error) say(r.error); else change(r.doc, `${g.name} : ${plural(r.freed, 'place')} libérée${r.freed > 1 ? 's' : ''}.`); };
  const freeAll = async () => {
    if (!await confirmer(`Libérer les places de ${plural(people(lateFree), 'personne')} du site officiel, non arrivées et non réglées ?`, 'Libérer')) return;
    change(lateFree.reduce((d, g) => release(d, venue, g).doc, doc), `Places libérées pour ${plural(lateFree.length, 'réservation')}.`);
  };
  const aVerifier = doc.etat === 'preparation' && dansLaSemaine(doc.date, today()) ? suivi(doc, app.etat.fiches).filter((x) => x.etat !== 'indispo' && !traitee(x)).length : 0;
  const estimation = estimer(doc, app.docs);
  const active = (id) => doc.groups.find((g) => g.id === id);
  const arriver = (g) => change(setHere(doc, g, g.here + expected(g)), `${g.name} : arrivé${sum(g.n) > 1 ? 's' : ''}.`);
  const compte = Object.fromEntries(Object.keys(FAMILLES).map((k) => [k, doc.groups.filter((g) => familleDe(g) === k).length]));
  const vendeurs = [...new Set(doc.groups.filter((g) => familleDe(g) === 'revendeur').map((g) => g.source))];

  const actions = (g, bref) => {
    const n = sum(g.n), wait = expected(g);
    return (
      <div className="card-act">
        {g.contingent && <button className="btn sm gold" onClick={() => setSheet({ sansnom: g.id })}>Un client arrive</button>}
        {wait > 0 && !g.contingent && <button className="btn sm gold" onClick={() => arriver(g)}>{g.here ? `Les ${wait} autres` : n > 1 ? `Arrivés (${n})` : 'Arrivé'}</button>}
        {g.pay === 'non' && <button className="btn sm" onClick={() => change(setPay(doc, g, 'place'), `${g.name} : réglé sur place.`)}>Encaissé</button>}
        {g.here > 0 && <button className="btn sm" onClick={() => change(setSeated(doc, g, !g.seated))}>{g.seated ? 'Pas encore installés' : 'Installés'}</button>}
        {!bref && !g.contingent && (n > 1 || g.here > 0) && <button className="btn sm" onClick={() => setSheet({ arrive: g.id })}>{g.here ? 'Corriger' : 'En partie'}</button>}
        {doc.etat === 'en_cours' && wait > 0 && <button className="btn sm" onClick={() => free1(g)}>Libérer</button>}
        {g.absent > 0 && <button className="btn sm" onClick={() => change(restore(doc, venue, g), `${g.name} : de nouveau attendus.`)}>Rétablir</button>}
        {bref ? <><button className="btn sm" onClick={() => deplacer(g)}>Déplacer</button><button className="btn sm" onClick={() => setOnglet('liste')}>Plus</button></> : <button className="btn sm" onClick={() => { if (g.contingent) { setImporter('sansnom'); setSheet({ quantites: g.source }); } else setSheet({ edit: g.id }); }}>{g.contingent ? 'Quantités' : 'Modifier'}</button>}
      </div>
    );
  };
  const outilsPlaces = (g) => (
    <div className="card-act rv-places" role="group" aria-label="Places">
      <button className="btn sm" onClick={() => deplacer(g)}>Déplacer</button>
      <button className="btn sm" onClick={() => parPlace(g)}>Place par place</button>
      <button className="btn sm" aria-pressed={g.locked} onClick={() => change(editReservation(doc, venue, g, { locked: !g.locked }), g.locked ? `${g.name} : places déverrouillées.` : `${g.name} : ces places ne bougeront plus.`)}>{g.locked ? 'Déverrouiller' : 'Verrouiller'}</button>
    </div>
  );
  // Outil en cours, en bas du plan
  const dock = mode === 'block' ? (
    <div className="dock">
      <p><b>Condamner des places.</b> Touchez le plan pour fermer ou rouvrir. {plural(doc.blocked.length, 'place')} fermée{doc.blocked.length > 1 ? 's' : ''}.</p>
      <div className="seg">{[['place', 'Une place'], ['rang', 'Un rang'], ['zone', 'Toute la zone']].map(([k, t]) => <button key={k} className={etendue === k ? 'on' : ''} onClick={() => setEtendue(k)}>{t}</button>)}</div>
      <div className="row">
        <button className="btn" onClick={async () => { if (await confirmer(`Condamner ces ${doc.blocked.length} places par défaut dans toutes les séances ${spectacle.titre} ? Les séances où vous avez déjà changé les condamnations ne bougent pas, et une place occupée reste ouverte.`, 'Condamner')) app.poser('reglages', 'spectacle', { blocked: doc.blocked }, `Réglage gardé pour ${spectacle.titre}.`); }}>Garder pour toutes les séances {spectacle.titre}</button>
        <button className="btn gold" onClick={() => setMode(null)}>Terminé</button>
      </div>
    </div>
  ) : choisie && (mode || petit) ? (
    <div className="dock" style={{ '--g': colors[choisie.id] }}>
      <div className="dock-h"><span className="num">{choisie.num}</span><b>{choisie.name}</b><button className="x" onClick={() => { if (mode) setMode(null); else setSel(null); }} aria-label="Fermer"><X size={22} aria-hidden="true" /></button></div>
      {mode === 'move' ? <>
        {linesOf(choisie).length > 1 && <div className="seg">{linesOf(choisie).map((c) => <button key={c} className={c === ligne ? 'on' : ''} aria-pressed={c === ligne} onClick={() => { setLigne(c === ligne ? null : c); setPartie(null); }}>{choisie.n[c]} {LINES[c].label}</button>)}</div>}
        <p>{partie ? <><b>{plural(partie.ids.length, 'place')}, {partie.ou.join(', ')}.</b> Touchez une place libre pour les y installer.</> : ligne ? <><b>{choisie.absent ? seatsOf(doc, venue, choisie.id, ligne).length : choisie.n[ligne]} {LINES[ligne].label}.</b> Touchez une place libre pour les y installer.</> : linesOf(choisie).length > 1 ? 'Touchez une place libre : la catégorie déplacée est celle de la place touchée.' : 'Touchez une place libre : toute la réservation s’y installe.'} {!partie && 'Pour n’en déplacer qu’une partie, touchez d’abord ses places actuelles.'}</p>
        <div className="row"><button className="btn" onClick={() => setMode(null)}>Abandonner</button></div>
      </> : mode === 'seats' ? <>
        <p>Touchez une place pour l’ajouter ou la retirer.{missing(doc, venue, choisie).length ? ` Encore ${missing(doc, venue, choisie).reduce((t, [, k]) => t + k, 0)} à replacer.` : ''}</p>
        <div className="row"><button className="btn gold" onClick={() => setMode(null)}>Terminé</button></div>
      </> : <>
        <p>{court(choisie.source)}, {describeN(choisie.n)}<br />{whereText(places(choisie), venue)}</p>
        {actions(choisie, true)}
      </>}
    </div>
  ) : null;
  const bloc = choisie ? new Set(partie ? partie.ids : ligne ? seatsOf(doc, venue, choisie.id, ligne).map((x) => x.id) : []) : null;
  const tarifs = lireTarifs(app.etat.fiches);
  const legende = COULEURS[peinture][2]();

  return (
    <div className="guichet">
      <section className="g-col" ref={colonne} aria-label="Réservations">
        <div className="g-tete">
          <div className="h-row"><h1>{s.here} arrivé{s.here > 1 ? 's' : ''} sur {s.reserved}</h1><span className={`etat ${doc.etat}`}>{ETATS[doc.etat]}</span></div>
          <Jauge parts={[[s.here, 'arrivés', 'var(--ok)'], [s.expected, 'attendus', 'var(--gold)'], [s.free, 'places libres', 'var(--line2)']]} />
          <div className="g-act">
            <button className="btn" onClick={() => setSheet('add')}><Plus size={19} aria-hidden="true" />Ajouter</button>
            <button className="btn" onClick={() => setSheet('import')}><FileUp size={19} aria-hidden="true" />Importer</button>
            <button className="btn" onClick={() => setSheet('seance')}><MoreHorizontal size={19} aria-hidden="true" />Séance</button>
          </div>
          {(s.non > 0 || s.missing > 0 || aVerifier > 0) && <div className="g-alertes">
            {s.non > 0 && <button aria-pressed={f.statut === 'regler'} onClick={() => filtrer({ statut: f.statut === 'regler' ? '' : 'regler' })}>{plural(s.non, 'place')} à régler</button>}
            {aVerifier > 0 && <button className="neutre" onClick={() => app.go('billetteries')}>{plural(aVerifier, 'billetterie')} à traiter</button>}
            {s.missing > 0 && <button aria-pressed={f.statut === 'sans'} onClick={() => filtrer({ statut: f.statut === 'sans' ? '' : 'sans' })}>{plural(s.missing, 'personne')} sans place</button>}
            {s.missing > 0 && <button onClick={() => change(placeMissing(doc, venue), 'Places attribuées.')}>Les placer</button>}
          </div>}
        </div>

        {doc.etat === 'en_cours' && late.length > 0 && (
          <div className="block late">
            <h2>{plural(people(late), 'personne')} non arrivée{people(late) > 1 ? 's' : ''}</h2>
            <p>{people(lateFree)} du site officiel non réglées, {people(latePaid)} déjà réglées, {people(late) - people(lateFree) - people(latePaid)} autres. Rien n’est libéré automatiquement.</p>
            {lateFree.length > 0 && <button className="btn" onClick={freeAll}>Libérer les {people(lateFree)} places du site officiel</button>}
          </div>
        )}

        <div className="g-filtres">
            <div className="g-haut"><label className="g-cherche"><Search size={18} aria-hidden="true" /><input type="search" placeholder="Nom ou numéro" aria-label="Chercher une réservation" value={q} onChange={(e) => setQ(e.target.value)} /></label><button className="btn gold" onClick={() => setSheet('client')}>Client à la caisse</button></div>
            {doc.groups.length > 0 && <div className="puces" role="group" aria-label="Origine">
              <button aria-pressed={!f.famille} className={f.famille ? '' : 'on'} onClick={() => filtrer({ famille: '', source: '' })}>Toutes<b>{doc.groups.length}</b></button>
              {Object.entries(FAMILLES).map(([k, x]) => compte[k] > 0 && <button key={k} aria-pressed={f.famille === k} className={f.famille === k ? 'on' : ''} onClick={() => filtrer({ famille: f.famille === k ? '' : k, source: '' })}><i style={{ background: k === 'groupe' && peinture === 'groupe' ? ARC : x.color }} />{x.label}<b>{compte[k]}</b></button>)}
            </div>}
          </div>
          {doc.groups.length > 0 && <div className="g-choix">
            {f.famille === 'revendeur' && vendeurs.length > 1 && <select aria-label="Revendeur" value={f.source} onChange={(e) => filtrer({ source: e.target.value })}><option value="">Tous les revendeurs</option>{vendeurs.map((k) => <option key={k} value={k}>{SOURCES[k].label}</option>)}</select>}
            <select aria-label="Statut" value={f.statut} onChange={(e) => filtrer({ statut: e.target.value })}><option value="">Tous les statuts</option>{Object.entries(STATUTS).map(([k, [t, test]]) => { const n = doc.groups.filter((g) => test(g, doc, venue)).length; return (n > 0 || f.statut === k) && <option key={k} value={k}>{t} ({n})</option>; })}</select>
            <select aria-label="Catégorie" value={f.cat} onChange={(e) => filtrer({ cat: e.target.value })}><option value="">Toutes catégories</option>{CAT_KEYS.map((c) => <option key={c} value={c}>{CATS[c].label}</option>)}</select>
            <select aria-label="Ordre" value={tri} onChange={(e) => { setTri(e.target.value); prefs.set('tri', e.target.value); }}>{Object.entries(TRIS).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select>
          </div>}
        {!doc.groups.length && <div className="empty"><b>Aucune réservation pour cette séance</b><p>Importez les listes des revendeurs, collez celle des groupes ou ajoutez une réservation. Chacun est placé aussitôt sur le plan.</p></div>}
        {filtre && <p className="g-bilan"><span>{list.length ? `${plural(list.length, 'réservation')}, ${plural(list.reduce((t, g) => t + sum(g.n), 0), 'personne')}` : 'Aucune réservation ne correspond.'}</span><button onClick={() => { setF(SANS_FILTRE); setQ(''); }}>Tout afficher</button></p>}

        <ul className="g-liste">
          {list.map((g) => {
            const on = choisie?.id === g.id, seats = places(g), n = sum(g.n), wait = expected(g);
            return (
              <li key={g.id} className={`rv ${on ? 'on' : ''} ${wait ? '' : 'done'}`} style={{ '--g': colors[g.id] }}>
                <div className="rv-tete">
                  <button className="rv-main" aria-expanded={on} onClick={() => choisir(g)}>
                    <span className="num">{g.num}</span>
                    <span className="who"><b>{g.name}</b><small><em><i style={{ background: peinture === 'groupe' ? colors[g.id] : FAMILLES[familleDe(g)].color }} />{court(g.source)}</em>{describeN(g.n)}{publicTexte(g) && ` (${publicTexte(g)})`}{g.locked ? ', verrouillé' : ''}</small>
                      {(g.pay === 'non' || g.seated || g.absent > 0 || !seats.length) && <span className="rv-etat">{g.pay === 'non' && <span className="pay non">À régler{g.source === 'site' && ` ${euro(montantDe(g, tarifs))}`}</span>}{g.seated && <span className="pay seated">Installés</span>}{g.absent > 0 && <span className="pay absent">{plural(g.absent, 'absent')}</span>}{!seats.length && !g.absent && <span className="pay absent">Sans place</span>}</span>}
                    </span>
                    <span className="tot">{g.here ? `${g.here}/${n}` : n}</span>
                  </button>
                  {!on && g.contingent && <button className="btn sm" onClick={() => setSheet({ sansnom: g.id })}>Un client</button>}
                  {!on && wait > 0 && !g.here && !g.contingent && <button className="btn sm" aria-label={`${g.name} : arrivé`} onClick={() => arriver(g)}>Arrivé</button>}
                </div>
                {on && <div className="rv-plus">
                  <p className="seats">{seats.length ? whereText(seats, venue) : 'Aucune place attribuée'}</p>
                  {(g.ref || g.pay !== 'non') && <p className="hint">{[g.ref && `N° ${g.ref}`, g.pay !== 'non' && PAY[g.pay].label].filter(Boolean).join(', ')}</p>}
                  {g.source === 'site' && g.pay === 'non' && <p className="hint">{(g.enfants ?? null) === null ? 'Enfants non précisés : l’offre du site (une place enfant offerte pour deux adultes) n’est pas déduite. Touchez « Modifier » pour les indiquer.' : placesOffertes(g) ? `${plural(placesOffertes(g), 'place')} enfant offerte${placesOffertes(g) > 1 ? 's' : ''} par le site, déjà déduite${placesOffertes(g) > 1 ? 's' : ''}.` : 'Aucune place offerte par le site.'}</p>}
                  {g.contingent && <p className="hint">{plural(n, 'place')} encore sans nom, sur {sum(g.contingent)} vendues par {court(g.source)}. À l’arrivée d’un client, ses places sont prises dans ce bloc.</p>}
                  {g.note && <p className="note">{g.note}</p>}
                  {petit && onglet === 'liste' && seats.length > 0 && <button className="g-apercu nuit" onClick={() => surPlan(g)} aria-label="Voir sur le plan"><PlanSalle apercu venue={venue} doc={doc} colors={colors} selected={g.id} lumiere focus={{ seats, marge: 110 }} /><span>Ouvrir le plan</span></button>}
                  {missing(doc, venue, g).map(([c, k]) => <div key={c} className="miss"><b>{k} sans place en {LINES[c].label}.</b>{CAT_KEYS.filter((o) => o !== c && s.cats[o].free > 0).map((o) => <button key={o} className="btn sm" onClick={() => ailleurs(g, c, o, k)}>{Math.min(k, s.cats[o].free)} en {CATS[o].label}</button>)}</div>)}
                  {actions(g)}
                  {outilsPlaces(g)}
                </div>}
              </li>
            );
          })}
        </ul>
      </section>

      {(!petit || onglet === 'plan') && <section className="g-plan nuit" aria-label="Plan de la salle">
        <div className="g-dispo">{CAT_KEYS.map((c) => <span key={c}><i style={{ background: CATS[c].color }} />{CATS[c].label}<b>{s.cats[c].free}</b></span>)}<span>Libres<b>{s.free}</b></span></div>
        <div className="g-outils">
          <div className="seg" role="group" aria-label="Couleurs">{Object.entries(COULEURS).map(([k, [t]]) => <button key={k} className={peinture === k ? 'on' : ''} aria-pressed={peinture === k} onClick={() => peindre(k)}>{t}</button>)}</div>
          <button className="btn sm g-reopt" onClick={reoptimiser} disabled={!doc.groups.length}>Réoptimiser</button>
          <button className="btn sm" onClick={() => setSheet('outils')} aria-label="Outils du plan"><SlidersHorizontal size={18} aria-hidden="true" /><span>Outils</span></button>
        </div>
        {legende.length > 0 && <div className="g-legende">{legende.map(([t, c]) => <span key={t}><i style={{ background: c }} />{t}</span>)}</div>}
        <PlanSalle venue={venue} doc={doc} colors={colors} selected={choisie?.id} vifs={mode ? null : vifs} lumiere={!mode} mode={mode} direct={mode === 'block' && etendue !== 'place'} bloc={mode === 'move' ? bloc : null} focus={vue} onSeat={toucher} onArea={() => { if (!mode) setSel(null); }} />
        {dock}
      </section>}

      <div className="tabs">
        <button className={onglet === 'liste' ? 'on' : ''} onClick={() => setOnglet('liste')}>Liste</button>
        <button className={onglet === 'plan' ? 'on' : ''} onClick={() => { if (choisie) surPlan(choisie); else { setOnglet('plan'); setVue({ k: Date.now() }); } }}>Plan</button>
        <button className="gold" onClick={() => setSheet('client')}>+ Client</button>
      </div>

      {sheet === 'client' && <Sheet title="Client à la caisse" onClose={() => setSheet(null)}><ClientForm stats={s} onSubmit={(g) => ajouter([g])} /></Sheet>}
      {sheet === 'add' && <Sheet title="Ajouter une réservation" onClose={() => setSheet(null)}><ReservationForm source={f.source || { site: 'site', revendeur: 'autre' }[f.famille] || 'groupe'} stats={s} label="Ajouter" onSubmit={(g, place) => ajouter([g], place)} /></Sheet>}
      {sheet === 'import' && <Sheet large title="Importer des réservations" onClose={() => setSheet(null)}>
        <div className="seg">{[['pdf', 'PDF ou image'], ['liste', 'Coller une liste'], ['sansnom', 'Ventes sans nom']].map(([k, t]) => <button key={k} className={importer === k ? 'on' : ''} aria-pressed={importer === k} onClick={() => setImporter(k)}>{t}</button>)}</div>
        {importer === 'pdf' ? <ImportPdf app={app} avecLiens onClose={() => { setSheet(null); setSel(null); setVue({ k: Date.now() }); }} /> : importer === 'liste' ? <PasteForm onSubmit={ajouter} /> : <VentesSansNom app={app} onClose={() => setSheet(null)} />}
      </Sheet>}
      {sheet?.quantites && <Sheet title="Ventes sans nom" onClose={() => setSheet(null)}><VentesSansNom app={app} source={sheet.quantites} onClose={() => setSheet(null)} /></Sheet>}
      {sheet?.sansnom && active(sheet.sansnom) && <ClientSansNom app={app} g={active(sheet.sansnom)} onClose={() => setSheet(null)} onFait={(r) => { setSheet(null); setQ(''); setF(SANS_FILTRE); if (petit) surPlan(r.group, r.doc); else { setSel(r.group.id); setVue({ k: Date.now() }); } }} />}
      {sheet === 'outils' && <Sheet title="Outils du plan" onClose={() => setSheet(null)}>
        <div className="g-menu">
          <button className="btn" onClick={reoptimiser} disabled={!doc.groups.length}>Réoptimiser le placement</button>
          <button className="btn" onClick={() => { setSel(null); setMode('block'); setOnglet('plan'); setSheet(null); }}>Condamner des places</button>
          <button className="btn" onClick={() => { setSheet(null); setOnglet('plan'); setVue({ k: Date.now() }); setSel(null); setF(SANS_FILTRE); setQ(''); setTimeout(() => print(), 300); }}>Imprimer le plan</button>
        </div>
        <p className="hint">Réoptimiser change les places de ceux qui ne sont ni arrivés ni verrouillés.</p>
        <label className="f">Rangs de gradins à garder pour la fin
          <select value={doc.opts.avoidRows} onChange={(e) => change({ ...doc, opts: { ...doc.opts, avoidRows: +e.target.value } }, 'Réglage appliqué aux prochains placements.')}>
            <option value="0">Aucun</option><option value="1">Le 1er rang</option><option value="2">Les 2 premiers rangs</option>
          </select>
        </label>
      </Sheet>}
      {sheet === 'seance' && <Sheet large title="Séance" onClose={() => setSheet(null)}>
        <p>{dateLabel(doc)}{doc.title && `, ${doc.title}`}</p>
        <div className="row">
          {doc.etat === 'preparation' && <button className="btn gold" onClick={() => { change({ ...doc, etat: 'en_cours' }, 'Spectacle commencé. Vous pouvez libérer les places des absents.'); setSheet(null); }}>Début du spectacle</button>}
          {doc.etat === 'en_cours' && <button className="btn gold" onClick={() => { change({ ...doc, etat: 'terminee' }, 'Séance terminée.'); setSheet(null); }}>Terminer la séance</button>}
          {doc.etat !== 'preparation' && <button className="btn" onClick={() => { change({ ...doc, etat: 'preparation' }, `Séance remise « ${ETATS.preparation} ».`); setSheet(null); }}>Revenir à la préparation</button>}
          <button className="btn" onClick={() => { setSheet(null); app.imprimer(dateLabel(doc), <Liste list={list} doc={doc} venue={venue} />); }}>Imprimer la liste{filtre ? ' filtrée' : ''}</button>
        </div>
        {estimation && doc.etat === 'preparation' && <p className="hint">Estimation : environ {estimation.venus} personnes devraient venir, d’après les séances passées. Aucune place n’est libérée sur cette base.</p>}
        <div className="figs">
          <Fig n={s.revendeur} t="par les revendeurs" /><Fig n={s.site} t="sur le site officiel" /><Fig n={s.caisse} t="en caisse" /><Fig n={s.groupe} t="groupes du bureau" />
          <Fig n={s.avance} t="prépayées" /><Fig n={s.place} t="réglées sur place" /><Fig n={s.assigned} t="attribuées sur le plan" /><Fig n={s.seated} t="installés" />
          <Fig n={s.absent} t="absents" /><Fig n={s.blocked} t="condamnées" /><Fig n={`${s.rate} %`} t="de remplissage" />{s.sansNom > 0 && <Fig n={s.sansNom} t="sans nom" />}{s.adultes + s.enfants > 0 && <><Fig n={s.adultes} t={s.adultes > 1 ? 'adultes du site' : 'adulte du site'} /><Fig n={s.enfants} t={s.enfants > 1 ? 'enfants du site' : 'enfant du site'} /></>}{s.nonPrecise > 0 && s.adultes + s.enfants > 0 && <Fig n={s.nonPrecise} t="du site, âge non précisé" />}
        </div>
        <div className="tables">
          <table><thead><tr><th>Origine</th><th>Réservées</th><th>Arrivés</th><th>Attendus</th></tr></thead><tbody>{Object.entries(s.sources).map(([k, x]) => <tr key={k}><td>{SOURCES[k].label}</td><td>{x.reserved}</td><td>{x.here}</td><td>{x.expected}</td></tr>)}</tbody></table>
          <table><thead><tr><th>Catégorie</th><th>Réservées</th><th>Libres</th><th>Capacité</th></tr></thead><tbody>{CAT_KEYS.map((c) => <tr key={c}><td>{CATS[c].label}</td><td>{s.cats[c].reserved}</td><td>{s.cats[c].free}</td><td>{s.cats[c].cap}</td></tr>)}</tbody></table>
        </div>
      </Sheet>}
      {sheet?.edit && active(sheet.edit) && (
        <Sheet title="Modifier la réservation" onClose={() => setSheet(null)}>
          <ReservationForm initial={active(sheet.edit)} stats={s} label="Enregistrer" onSubmit={(p) => { change(editReservation(doc, venue, active(sheet.edit), p)); setSheet(null); }} />
          <button className="btn danger" onClick={() => { const g = active(sheet.edit); change(removeReservation(doc, g), `${g.name} supprimé. « Annuler » pour revenir en arrière.`); setSel(null); setSheet(null); }}>Supprimer et libérer les places</button>
        </Sheet>
      )}
      {sheet?.arrive && active(sheet.arrive) && <Partial g={active(sheet.arrive)} onClose={() => setSheet(null)} onSave={(k) => { const g = active(sheet.arrive); change(setHere(doc, g, k), `${g.name} : ${k} sur ${sum(g.n)}.`); setSheet(null); }} />}

      <table className="print">
        <caption>{dateLabel(doc)} {doc.title}</caption>
        <thead><tr><th>N°</th><th>Nom</th><th>Pers.</th><th>Emplacement</th></tr></thead>
        <tbody>{doc.groups.map((g) => <tr key={g.id}><td>{g.num}</td><td>{g.name}</td><td>{sum(g.n)}</td><td>{whereText(seatsOf(doc, venue, g.id), venue)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Liste({ list, doc, venue }) {
  return (
    <table>
      <thead><tr><th></th><th>Nom</th><th>Origine</th><th>Pers.</th><th>Catégorie</th><th>Paiement</th><th>Places</th></tr></thead>
      <tbody>{list.map((g) => <tr key={g.id}><td>{expected(g) ? '☐' : '☑'}</td><td>{g.name}{g.note && ` (${g.note})`}</td><td>{SOURCES[g.source].label}</td><td>{sum(g.n)}</td><td>{describeN(g.n)}</td><td>{PAY[g.pay].label}</td><td>{whereText(seatsOf(doc, venue, g.id), venue)}</td></tr>)}</tbody>
    </table>
  );
}

function Partial({ g, onClose, onSave }) {
  const max = sum(g.n) - g.absent;
  const [k, setK] = useState(g.here || max);
  const put = (v) => setK(Math.max(0, Math.min(max, v)));
  return (
    <Sheet title={g.name} onClose={onClose}>
      <p>Combien de personnes sont arrivées, sur {max} ?</p>
      <div className="step"><button className="btn" onClick={() => put(k - 1)} aria-label="Moins">−</button><input type="number" inputMode="numeric" aria-label="Personnes arrivées" value={k} onChange={(e) => put(Math.floor(+e.target.value) || 0)} /><button className="btn" onClick={() => put(k + 1)} aria-label="Plus">+</button></div>
      <button className="btn gold big" onClick={() => onSave(k)}>Enregistrer</button>
    </Sheet>
  );
}
