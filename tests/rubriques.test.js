import test from 'node:test';
import assert from 'node:assert/strict';
import { getVenue } from '../src/core/venue.js';
import * as S from '../src/core/seance.js';
import * as K from '../src/core/contingent.js';
import * as B from '../src/core/billetterie.js';
import * as M from '../src/core/mesures.js';
import * as R from '../src/core/raccourcis.js';
import { parseList } from '../src/core/parse.js';
import { cleanSeance } from '../src/core/stockage.js';
import { agenda, aCommander, conflits, grilleMois, lundi } from '../src/core/activites.js';
import { estimer, frequentation, lireTarifs, montantDe, mouvements, semaineDe, totaliser } from '../src/core/finances.js';
import { classer, indicePrix } from '../src/core/nomenclature.js';
import { enLignes, importer, interpreter, masquer, rapprocher } from '../src/core/importpdf.js';
import LZ from 'lz-string';
import { lirePlace, MAX_TRAITEURS, COURSIVES, ABORDS, ANCIEN, aConvertir, lirePlan, LIEU, hallHabituel, cadre, espaceDe, nettoyer, MODELES, capacite, detailZone, echelle, metre, numeroter, objet, planVide, RETIRES, deplierPlan, plierPlan, poserRang, etatDe, reglerTraiteurs, balconsOuverts, ouvrirBalcons, equiperBalcons, surBalcon, choixRapide, etatChoisi, BALCONS_AV, BALCON_DJ, resumeSalle, tableVestiaire, traiteurs } from '../src/core/amenagement.js';
import { CONDAMNEES, dates, materialiser, prevu, programme, reglagesSpectacle } from '../src/core/programme.js';
import * as C from '../src/core/commerce.js';
import * as P from '../src/core/personnel.js';
import * as T from '../src/core/technique.js';
import { demo } from '../src/core/demo.js';
import { appliquer, comparer, composerTout, vide } from '../src/core/moteur.js';

const V = getVenue();
const liste = (o) => (t) => o[t] || [];
const page = (rows, xs) => enLignes(rows.flatMap((r, i) => r.map((t, j) => ({ t, x: xs[j], y: 700 - i * 14, w: t.length * 5 }))).filter((m) => m.t));

test('PDF en tableau : revendeur, date, une ligne par billet, annulation, total ignoré', () => {
  const l = [...page([['FNAC SPECTACLES - Cirque', 'Dimanche 3 janvier 2027 à 15h00']], [40, 300]),
    ...page([['Commande', 'Nom', 'Prénom', 'Catégorie', 'Qté', 'Montant'], ['A100', 'FICTIF', 'Anne', 'Tribune de face', '1', '35,00 €'], ['A100', 'FICTIF', 'Anne', 'Tribune de face', '1', '35,00 €'],
      ['A101', 'INVENTE', 'Paul', 'Loge', '4', '180,00 €'], ['A102', 'TEST', 'Léa', 'Balcon ANNULÉ', '2', '30,00 €'], ['Total', '', '', '', '8', '280,00 €']], [40, 100, 180, 250, 380, 430]).map((x) => x)];
  const r = interpreter(l);
  assert.deepEqual([r.source, r.date, r.heure], ['fnac', '2027-01-03', '15:00']);
  assert.deepEqual(r.rows.map((x) => [x.ref, x.nom, x.n, x.cat, x.montant, x.annule]), [['A100', 'Anne FICTIF', 2, 'face', 70, false], ['A101', 'Paul INVENTE', 4, 'loge', 180, false], ['A102', 'Léa TEST', 2, 'balcon', 30, true]]);
});

test('réimport : pas de doublon, arrivées et places gardées, rien de supprimé', () => {
  const rows = [{ nom: 'A', ref: '1', n: 2, cat: 'face', montant: null, note: '' }, { nom: 'B', ref: '2', n: 4, cat: 'loge', montant: null, note: '' }, { nom: 'C', ref: '3', n: 3, cat: 'cote', montant: null, note: '' }];
  let d = S.newSeance({ date: '2027-01-03' });
  d = importer(d, V, rapprocher(d, rows, 'fnac').lignes, 'fnac').doc;
  assert.equal(d.groups.length, 3);
  d = S.setHere(d, d.groups[0], 2);
  const places = S.whereText(S.seatsOf(d, V, d.groups[0].id), V);
  const r = rapprocher(d, [rows[0], { ...rows[1], n: 5 }, { nom: 'D', ref: '4', n: 1, cat: 'face', montant: null, note: '' }], 'fnac');
  assert.deepEqual(r.lignes.map((x) => x.etat), ['identique', 'modifie', 'nouveau']);
  assert.deepEqual(r.disparues.map((g) => g.name), ['C']);
  d = importer(d, V, r.lignes, 'fnac').doc;
  assert.equal(d.groups.length, 4);
  assert.equal(d.groups[0].here, 2);
  assert.equal(S.whereText(S.seatsOf(d, V, d.groups[0].id), V), places);
  assert.equal(S.sum(d.groups[1].n), 5);
});

test('recettes : non payé jamais compté comme encaissé, commissions et absents', () => {
  let d = S.addReservations(S.newSeance({ date: '2027-01-03' }), V, [{ name: 'A', source: 'fnac', n: { face: 2 } }, { name: 'B', source: 'site', n: { loge: 2 } }, { name: 'C', source: 'caisse', n: { balcon: 1 }, montant: 10 }]).doc;
  d = S.release({ ...S.setHere(d, d.groups[1], 1), etat: 'en_cours' }, V, S.setHere(d, d.groups[1], 1).groups[1]).doc;
  const t = totaliser(mouvements([d], liste({ atelier: [{ date: '2027-01-03', statut: 'Confirmé', tarif: 100, acompte: 30, paiement: 'Acompte versé' }, { date: '2027-01-03', statut: 'Annulé', tarif: 500, paiement: 'Payé' }], vente: [{ date: '2027-01-03', genre: 'Popcorn', tarif: 5 }] }), lireTarifs({ tarifs: { data: { commissions: { fnac: 10 } } } })));
  assert.deepEqual(t, { brut: 70 + 45 + 10 + 100 + 5, rembourse: 0, commission: 7, encaisse: 63 + 10 + 30 + 5, reste: 45 + 70 });
  assert.equal(semaineDe('2027-01-03'), '2026, semaine 53');
});

test('calendrier : conflits de personnes et de matériel, grille', () => {
  const e = agenda(liste({ atelier: [{ id: 'a', titre: 'A', date: '2027-01-04', debut: '10:00', fin: '12:00', personnes: ['Zoé'] }, { id: 'c', titre: 'C', date: '2027-01-04', debut: '12:00', personnes: ['zoe'] }], silvanout: [{ id: 'b', titre: 'B', date: '2027-01-04', debut: '11:00', personnes: ['zoe '], materiel: ['Sono'] }], animal: [{ id: 'x', titre: 'Cheval' }], soin: [{ id: 's', animal: 'x', titre: 'Vaccin', date: '2026-01-04', rappel: '2027-01-04' }] }), []);
  assert.deepEqual(conflits(e).map((c) => [c.a.titre, c.b.titre]), [['A', 'B'], ['B', 'C']]);
  assert.ok(e.some((x) => x.titre === 'Rappel, Cheval : Vaccin'));
  assert.equal(lundi('2027-01-03'), '2026-12-28');
  assert.ok(grilleMois('2027-01-15').includes('2027-01-31'));
  assert.equal(aCommander([{ quantite: 2, seuil: 2 }, { quantite: 3, seuil: 2 }, { quantite: 0 }]).length, 1);
});

test('aménagement : capacités et numérotation', () => {
  assert.equal(capacite(V, planVide()).total, 906 - 2 * 31 - 2 * 5 - 32 * 8, 'arrière, loges 0 et balcons retirés');
  const d = capacite(V, MODELES['Dîner-spectacle'](V));
  assert.ok(d.total > 200 && d.total < 450, String(d.total));
  const g = V.parCode.FDA1.sector, z = (l) => detailZone(g, l, planVide());
  assert.deepEqual(z([1, 3, 5]), { couverts: 12 + 10 + 12, sieges: 0 });
  assert.deepEqual(z([5]), { couverts: 12, sieges: 10 + 12 + 12 + 10 }, 'tables au rang E seulement');
  assert.deepEqual(z([1]), { couverts: 12, sieges: 12 + 10 + 10 + 12 });
  assert.deepEqual(z('sieges'), { couverts: 0, sieges: 66 });
  assert.ok(Math.abs(echelle(333) / metre() - 14) < 0.01 && Math.abs(echelle(333, 3) / metre() - 13) < 0.01, 'balcons, puis coursives, puis toile à 16 m');
  assert.equal(Math.round(echelle(93, 3) / metre() * 10), 65, 'la piste garde ses 13 m');
  // Coursives, rideaux et passages : même chose à gauche et à droite, sous la toile
  assert.deepEqual([espaceDe({ x: -15, y: 0 }, LIEU), espaceDe({ x: -16.2, y: 0 }, LIEU), espaceDe({ x: 0.4, y: 17 }, LIEU)], ['coursives', null, 'sas']);
  const miroir = (l) => l.map((a) => (540 - a) % 360).sort((x, y) => x - y), tri = (l) => [...l].sort((x, y) => x - y);
  for (const l of [COURSIVES.rideaux, COURSIVES.cloisons, COURSIVES.acces.map(([a]) => a)]) assert.deepEqual(miroir(l), tri(l));
  const p = numeroter({ ...planVide(), objets: [objet('ronde', 0, 2), objet('bar', 0, 0), objet('rect', 0, -2)] });
  assert.deepEqual(p.objets.map((o) => o.nom), ['Table 2', '', 'Table 1']);
  assert.equal(new Set(p.objets.map((o) => o.id)).size, 3);
});

test('démonstration : cohérente, estimation seulement avec assez d’historique', () => {
  const docs = composerTout(appliquer(vide(), demo(V)));
  assert.equal(docs.length, 6);
  const f = frequentation(docs, 896);
  assert.equal(f.seances.length, 4);
  assert.ok(f.total.presence > 0.5 && f.total.presence < 1);
  const jour = docs.find((d) => d.date === S.today());
  assert.ok(estimer(jour, docs).venus > 0);
  assert.equal(estimer(jour, [jour]), null);
  assert.deepEqual(comparer(jour, jour), []);
});

test('programme ARBRE : dates du site, règle ensuite, création à la première modification', () => {
  const l = dates(), iso = l.map((x) => x.date);
  assert.equal(new Set(iso).size, iso.length);
  assert.ok(iso.includes('2026-12-30') && !iso.includes('2027-01-20'), 'le site fait foi');
  assert.ok(iso.every((d) => new Date(`${d}T12:00`).getDay() !== 1), 'jamais le lundi');
  assert.ok(prevu('2027-10-26') && !prevu('2027-10-12') && prevu('2027-11-11') && iso.at(-1) <= '2028-07-31' && iso.at(-1) > '2028-07-25');
  const etat = vide(), p = programme(reglagesSpectacle(etat));
  const d = composerTout(etat, p).find((x) => x.date === '2027-01-03');
  assert.equal(S.stats(d, V).cap, 115 + 458 + 192);
  const n = S.addReservations(d, V, [{ name: 'A', source: 'site', n: { loge: 2 } }]).doc;
  const e2 = appliquer(etat, materialiser(etat, comparer(d, n))), tous = composerTout(e2, p);
  assert.equal(tous.length, p.length, 'pas de doublon');
  assert.equal(tous.find((x) => x.id === d.id).groups.length, 1);
  assert.equal(tous.find((x) => x.id === d.id).blocked.length, CONDAMNEES.length);
  assert.deepEqual(e2.fiches[d.id].data, { programme: true }, 'seul le changement est enregistré');
  // Une nouvelle condamnation par défaut ne ferme pas une place occupée
  const pris = Object.keys(n.seats)[0], e3 = appliquer(e2, [{ op: 'poser', id: 'spectacle', type: 'reglages', patch: { blocked: [...CONDAMNEES, pris, 'balcon-2G-1-1'] } }]);
  const b3 = composerTout(e3, programme(reglagesSpectacle(e3))).find((x) => x.id === d.id).blocked;
  assert.ok(!b3.includes(pris) && b3.includes('balcon-2G-1-1'));
  assert.equal(composerTout(appliquer(e2, [{ op: 'poser', id: d.id, type: 'seance', patch: { annulee: true } }]), p).length, p.length - 1);
});

test('condamner une place, un rang ou une zone', () => {
  let d = S.newSeance();
  const s = V.parCode.FDB3;
  d = S.toggleBlocked(d, s, 'rang').doc; assert.equal(d.blocked.length, 12);
  d = S.toggleBlocked(d, s, 'zone').doc; assert.equal(d.blocked.length, 66);
  d = S.toggleBlocked(d, s, 'zone').doc; assert.equal(d.blocked.length, 0);
});

test('une grosse réservation de revendeur se place comme un groupe', () => {
  const d = S.addReservations(S.newSeance(), V, [{ name: 'CE', source: 'fnac', n: { cote: 29 } }, { name: 'B', source: 'fnac', n: { cote: 3 } }]).doc;
  assert.deepEqual(d.groups.map((g) => g.type), ['groupe', 'client']);
});

test('événement : pont, espaces choisis, plan reçu d’un client nettoyé', () => {
  const p = planVide(), base = capacite(V, p).total;
  assert.equal(capacite(V, { ...p, pont: { largeur: 2 } }).total, base - 20, 'loges 6 et 7 retirées');
  const q = { ...p, objets: [objet('ronde', LIEU.hall.x, LIEU.hall.y)] };
  assert.equal(capacite(V, q).objets, 0, 'le hall n’est pas utilisé');
  assert.equal(capacite(V, { ...q, espaces: ['chapiteau', 'hall'] }).objets, 8);
  assert.equal(capacite(V, { ...q, espaces: ['hall'] }).total, 8, 'chapiteau non utilisé');
  assert.ok(cadre(['chapiteau', 'hall', 'terrain2'], LIEU).w > cadre(['chapiteau'], LIEU).w);
  const s = nettoyer({ loge: 1e9, espaces: ['hall', 'cave'], zones: { 'loge-1': 'tables', face_gauche: [1, 9], x: { a: 1 } }, objets: [{ t: 'ronde', x: 'NaN', w: -5, nom: 'a'.repeat(500) }, { t: 'constructor' }, null, 5] });
  assert.deepEqual([s.loge, s.espaces, s.zones, s.objets.length, s.objets[0].x, s.objets[0].nom.length], [12, ['hall'], { 'loge-1': 'tables' }, 1, 0, 60]);
  assert.deepEqual(nettoyer(null).objets, []);
});

test('plan du site : hall meublé, SAS, coursives, rien ne se chevauche', () => {
  const m = hallHabituel(LIEU);
  assert.ok(m.length > 20 && m.every((o) => espaceDe(o, LIEU) === 'hall'));
  const petit = { ...LIEU, hall: { ...LIEU.hall, w: 20, h: 10 } };
  assert.ok(Math.abs(hallHabituel(petit)[0].h - m[0].h * (10 / LIEU.hall.h)) < 0.02, 'le mobilier suit la taille du hall');
  assert.ok(m.find((o) => o.nom === 'Grande roulotte').w < 7, 'une roulotte a une taille plausible');
  // Aucun coin d'un espace ou d'un bâtiment n'entre dans un autre, orientation comprise ; tous sont hors du chapiteau
  const coins = (e) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = ((e.r || 0) * Math.PI) / 180, x = (i * e.w) / 2, y = (j * e.h) / 2; return [e.x + x * Math.cos(q) - y * Math.sin(q), e.y + x * Math.sin(q) + y * Math.cos(q)]; });
  const dans = ([x, y], e) => { const q = (-(e.r || 0) * Math.PI) / 180, dx = x - e.x, dy = y - e.y; return Math.abs(dx * Math.cos(q) - dy * Math.sin(q)) < e.w / 2 - 0.3 && Math.abs(dx * Math.sin(q) + dy * Math.cos(q)) < e.h / 2 - 0.3; };
  const r = ['sas', 'hall', 'annexe', 'terrain1', 'terrain2'].map((k) => LIEU[k]).concat(ABORDS.batiments);
  for (const a of r) { for (const b of r) if (a !== b) assert.ok(coins(a).every((c) => !dans(c, b)), `${a.nom} et ${b.nom}`); assert.ok(coins(a).every(([x, y]) => Math.hypot(x, y) > 15.9), a.nom); }
  // Un point posé près d'un coin de l'annexe est bien reconnu malgré son orientation
  assert.equal(espaceDe({ x: LIEU.annexe.x + 6.5, y: LIEU.annexe.y + 8 }, LIEU), 'annexe');
  assert.equal(espaceDe({ x: LIEU.annexe.x - 4.5, y: LIEU.annexe.y + 9.5 }, LIEU), null);
  assert.equal(nettoyer({ objets: m }).objets.length, m.length);
  assert.equal(capacite(V, { ...planVide(), espaces: ['abords'] }).total, 0);
});

test('anciens plans : convertis aux vraies dimensions, une seule fois, sans perdre d’objet', () => {
  const vieux = { espaces: ['chapiteau', 'hall', 'annexe'], zones: {}, objets: [...hallHabituel(ANCIEN), objet('ronde', 3, 2), objet('ronde', ANCIEN.hall.x, ANCIEN.hall.y, { groupe: 'A' }), objet('buffet', ANCIEN.annexe.x + 9, ANCIEN.annexe.y - 18), objet('traiteur', -19, 0)] };
  assert.ok(aConvertir(nettoyer(vieux), ANCIEN));
  const n = lirePlan(vieux, ANCIEN, LIEU), ou = n.objets.map((o) => espaceDe(o, LIEU));
  assert.equal(n.objets.length, vieux.objets.length);
  assert.deepEqual(ou, [...hallHabituel(ANCIEN).map(() => 'hall'), 'chapiteau', 'hall', 'annexe', 'coursives']);
  const f = n.objets.slice(-4), neuf = hallHabituel(LIEU);
  assert.deepEqual([f[0].x, f[0].y, f[1].w, f[2].w, f[2].r], [3, 2, 1.8, 4, 345.5], 'le chapiteau ne bouge pas, les vraies tailles restent');
  assert.deepEqual(n.objets.slice(0, neuf.length).map((o) => [o.t, o.w, o.h]), neuf.map((o) => [o.t, o.w, o.h]));
  assert.deepEqual(lirePlan(n, ANCIEN, LIEU), n);
  assert.ok(!aConvertir(n, ANCIEN) && planVide().ref === 4);
  // Plan de la version 11.4, coursives autour de la toile : table traiteur et table DJ ramenées dessous
  const v2 = lirePlan({ ref: 2, espaces: ['chapiteau', 'coursives'], zones: {}, objets: [objet('traiteur', -17.75, 0), objet('dj', 15.17, 0), objet('ronde', LIEU.hall.x + 0.5, LIEU.hall.y)] }, ANCIEN, LIEU);
  assert.deepEqual([v2.objets[0].x, espaceDe(v2.objets[1], LIEU), v2.objets[2].x, v2.ref], [-15, 'chapiteau', LIEU.hall.x, 4]);
  // Un lien déjà envoyé à un client garde ses dimensions d'origine
  const l = Object.fromEntries(['hall'].map((k) => [k, { x: 0.5, y: 52, w: 68, h: 34.5 }])), lien = LZ.compressToEncodedURIComponent(JSON.stringify([1, 'Fictif', '', 0, 6, 0, ['chapiteau', 'hall', 'abords'], {}, l, [['ronde', 0.5, 52, 1.8, 1.8, 0, 8, '', '']]])), d = deplierPlan(lien);
  assert.deepEqual([d.lieu.hall.w, d.plan.espaces, capacite(V, d.plan, d.lieu).objets], [68, ['chapiteau', 'hall'], 8]);
});

test('plan technique : mesures, câbles, accrochage, précision honnête', () => {
  const c = [[0, 0], [3, 4], [3, 10]];
  assert.deepEqual([M.longueur(c), M.directe([[0, 0], [9, 9], [3, 4]]), M.aire([[0, 0], [4, 0], [4, 3], [0, 3]]), M.longueur([[0, 0], [4, 0], [4, 3], [0, 3]], true), M.segments(c)], [11, 5, 12, 14, [5, 6]]);
  assert.deepEqual([M.angle([[1, 0], [0, 0], [0, 5]]), Math.round(M.angle([[1, 0.01], [0, 0], [1, -0.01]])), M.angle([[1, 0], [0, 0]])], [90, 1, null]);
  // L'exemple du cahier des charges : 38 m dessinés, 6 m de hauteur, 10 % de marge
  const x = { genre: 'cable', type: 'dmx', points: [[0, 0], [38, 0]], vertical: 6, marge: 10 }, r = M.cable(x);
  assert.deepEqual([r.parcours, Math.round(r.total * 10) / 10, M.aPrevoir(x)], [44, 48.4, 48.4]);
  assert.equal(M.aPrevoir({ ...x, points: [[0, 0], [38.04, 0]], vertical: '', marge: 'abc' }), 38.1, 'toujours arrondi vers le haut');
  assert.deepEqual(M.totaux([x, x, { ...x, type: 'autre', autre: 'HDMI' }, { genre: 'distance', points: c }]).map((q) => [q.nom, q.n, q.total]), [['DMX', 2, 96.8], ['HDMI', 1, 48.4]]);
  assert.deepEqual([M.ecrire(12.3456), M.ecrire(12.3456, 'cm').replace(/\s/g, ' '), M.ecrire(12.3456, 'mm').replace(/\s/g, ' ')], ['12,3 m', '1 230 cm', '12 300 mm']);
  const lieu = lirePlace(null), rep = M.reperes(lieu), coin = M.coins(lieu.annexe)[2];
  assert.deepEqual(M.accrocher([coin[0] + 0.2, coin[1]], rep, 0.5).p, coin);
  assert.match(M.accrocher([15.8, 0.1], rep, 0.5).nom, /Toile/);
  assert.equal(M.accrocher([-22, -25], rep, 0.5), null);
  assert.deepEqual(M.droit([0, 0], [5, 0.3]).map((v) => Math.round(v * 100) / 100), [5.01, 0]);
  assert.deepEqual(M.lireTrace({ genre: 'x', points: [[1, 2], ['a', 1], null, [1e9, 0]] }).points, [[1, 2]]);
  assert.ok(M.pasEchelle(10) * 10 <= 130 && M.pasGrille(10) * 10 >= 13);
});

test('dimensions du site : corrections, statut, même fiche pour les deux éditeurs, hall dans l’axe', () => {
  const p = lirePlace({ hall: { w: 28.1, precision: 'mesure' }, bureau: { h: 9.2, precision: 'confirme' }, ecurie: { precision: 'faux' } }), b = (k) => p.batiments.find((q) => q.cle === k);
  assert.deepEqual([p.hall.w, p.hall.h, p.hall.precision, b('bureau').h, b('bureau').precision, b('ecurie').precision, p.coursives.precision, p.annexe.precision], [28.1, 13.5, 'mesure', 9.2, 'confirme', 'estime', 'inconnu', 'estime']);
  assert.deepEqual([LIEU.sas.x, LIEU.hall.x, COURSIVES.rideaux[1] - 90, 90 - COURSIVES.rideaux[2]], [0, 0, 11, 11], 'le SAS arrive au milieu des deux rideaux');
  const trois = lirePlan({ ref: 3, espaces: ['hall'], zones: {}, objets: [objet('bar', 13, 26), objet('ronde', 2, 1)] }, ANCIEN, LIEU);
  assert.deepEqual(trois.objets.map((o) => o.x), [12.5, 2], 'le mobilier suit le hall recentré');
});

test('commerce : TVA par taux, acompte, solde, avoir, jamais compté deux fois', () => {
  const ent = { id: 'e', titre: 'X', mode: 'Réel' };
  const devis = { id: 'dv', numero: 'D1', client: 'c', entite: 'e', statut: 'Accepté', source: { type: 'evenement', id: 'ev' }, remise: 10, lignes: [{ t: 'a', q: 3, pu: 33.33, tva: 20, r: 0 }, { t: 'b', q: 80, pu: 45.5, tva: 10, r: 5 }, { t: 'c', q: 1, pu: 0.05, tva: 5.5 }] };
  const c = C.calcul(devis);
  assert.equal(c.ttc, C.r2(c.ht + c.tva)); assert.equal(c.taux.length, 3);
  const ac = { ...C.factureAcompte(devis, 30), id: 'f1', numero: 'F2027-0001', emise: '2027-01-02', echeance: '2027-01-01' };
  assert.ok(Math.abs(C.calcul(ac).ttc - c.ttc * 0.3) < 0.03);
  const fin = { ...C.factureFinale(devis, [ac]), id: 'f2', numero: 'F2027-0002', emise: '2027-02-02', echeance: '2099-01-01' };
  assert.ok(Math.abs(C.calcul(ac).ttc + C.calcul(fin).ttc - c.ttc) < 0.03, 'acompte + solde = devis');
  const regl = [{ id: 'r', facture: 'f1', date: '2027-01-05', montant: 500 }];
  const L = (x) => liste({ entite: [ent], devis: [devis], facture: x, reglement: regl, evenement: [{ id: 'ev', date: '2027-02-01', statut: 'Confirmé', tarif: 9999, acompte: 1000, paiement: 'Acompte versé' }] });
  const m = totaliser(mouvements([], L([ac, fin]), lireTarifs({})));
  assert.ok(Math.abs(m.brut - c.ttc) < 0.03, 'le tarif de la fiche n’est pas ajouté'); assert.equal(m.encaisse, 500);
  assert.ok(Math.abs(totaliser(mouvements([], L([]), lireTarifs({}))).brut - c.ttc) < 0.01, 'devis accepté, rien de facturé');
  const y = C.synthese(L([ac, fin]), () => true);
  assert.ok(Math.abs(y.factureTTC - c.ttc) < 0.03 && y.prevision < 0.03 && Math.abs(y.reste - (c.ttc - 500)) < 0.03);
  const av = { ...C.avoirDe(fin), id: 'f3', numero: 'F2027-0003', emise: '2027-02-03' };
  assert.equal(C.soldeDe(fin, [ac, fin, av], regl).statut, 'Annulée');
  assert.equal(C.soldeDe(ac, [ac, fin, av], regl).statut, S.today() > '2027-01-01' ? 'En retard' : 'En partie');
  assert.ok(Math.abs(C.synthese(L([ac, fin, av]), () => true).factureTTC - C.calcul(ac).ttc) < 0.01);
  const essai = { ...fin, id: 'f9', numero: 'ESSAI-F2027-0001' };
  assert.equal(C.synthese(L([ac, essai]), () => true).factureTTC, C.calcul(ac).ttc, 'essais hors des totaux');
});

test('personnel et matériel : absences, heures, entretiens', () => {
  const e = { id: 'x', date: '2027-03-03', debut: '14:00', fin: '16:30', titre: 'A', personnes: ['Léa Test'] };
  assert.equal(P.heures([e, { ...e, montage: '12:00' }]), 7);
  const i = { personne: 'lea test', date: '2027-03-01', jusquau: '2027-03-05' };
  assert.equal(P.absences([e], [i]).length, 1);
  assert.equal(P.absences([e], [{ ...i, debut: '17:00', fin: '18:00' }]).length, 0);
  assert.deepEqual(P.libres([{ titre: 'Léa Test' }, { titre: 'Bob' }], [e], [], { ...e, id: 'y', debut: '15:00' }).map((p) => p.titre), ['Bob']);
  assert.deepEqual(P.changements([{ ...e, fin: '17:00' }], P.trace([e])).modifie, ['x']);
  const q = { id: 'q', titre: 'Groupe', tousLes: 6, dernier: '2026-08-31' };
  assert.equal(T.prochain(q, []), '2027-02-28');
  assert.equal(T.prochain(q, [{ equipement: 'q', genre: 'Entretien', statut: 'Terminée', date: '2027-01-10' }]), '2027-07-10');
  assert.ok(agenda(liste({ equipement: [q] }), []).some((x) => x.type === 'entretien'));
});

test('catégories des revendeurs : écritures variées, rien de deviné, choix de l’équipe d’abord', () => {
  const c = (l, s, t) => classer(l, s, t).cat;
  for (const l of ['CAT1', 'CAT 1', 'CATÉGORIE 1', 'Categorie 1 - Assis', '1ère Catégorie', '1ere categorie', 'Première catégorie', 'Loge', 'LOGES']) assert.equal(c(l, 'fnac'), 'loge', l);
  assert.deepEqual(['Catégorie 2 - Gradin', 'Catégorie 3 - Gradin', 'Catégorie 4 - Balcon'].map((l) => c(l, 'fnac')), ['face', 'cote', 'balcon']);
  assert.deepEqual(['Tribunes Face', 'Tribunes Côté', 'Gradin de Côté', 'Tribunes de face'].map((l) => c(l, 'theatreonline')), ['face', 'cote', 'cote', 'face']);
  assert.equal(c('CAT1', 'ticketnet'), null);
  assert.equal(c('CAT 1', 'ticketnet', { ticketnet: { 'cat 1': 'loge' } }), 'loge');
  assert.equal(c('Catégorie 1 - Balcon', 'fnac'), null, 'contradiction');
  assert.equal(c('Carré Or', 'fnac'), null);
  assert.equal(indicePrix(36.3, 'fnac'), 'loge');
});

// Même mise en page que la liste BilletRéduc reçue le 29 décembre 2026 (positions réelles), noms et numéros inventés
const BR = () => {
  const m = (y, ...c) => c.map(([x, w, t]) => ({ x, w, t, y })), F = 'Gradin De Face', C = 'Gradin De Côté', O = 'Réduction 1 place achetée 1 place offerte';
  const L = [['Balcon', '10€', 3, '30€'], ['Loge', '30€50', 2, '61€'], [F, '22€', 3, '66€'], [C, '16€50', 3, '49€50'], [F, '22€', 1, '22€'], [F, '17€50', 2, '35€', O], ['Balcon', '7€', 6, '42€'], [F, '17€50', 6, '105€', O], [F, '17€50', 4, '70€', O], [F, '17€50', 2, '35€', O], ['Balcon', '7€', 4, '28€'], [C, '16€50', 3, '49€50'], [F, '22€', 3, '66€']];
  return enLignes([
    ...m(776, [402, 166, 'Séance du Mardi 29/12/2026 à 15h00']), ...m(761, [500, 69, 'Liste Définitive']),
    ...m(730, [28, 364, 'Réservations payées en ligne pour le Mardi 29/12/2026 à 15h00 - 42 places'], [395, 166, '· classement par ordre alphabétique']), ...m(716, [493, 55, 'Payé en ligne :'], [550, 18, '659€']),
    ...m(698, [520, 21, 'N° de']), ...m(687, [363, 16, 'Prix'], [479, 32, 'Montant'], [520, 44, 'commande']),
    ...m(679, [33, 29, 'Identité'], [162, 63, 'Catégorie · Tarif'], [350, 28, 'par place'], [397, 42, 'Prix public'], [452, 11, 'Nb'], [480, 31, 'règlement'], [520, 13, 'date']),
    ...L.flatMap(([c, prix, n, total, offre], i) => { const y = 658 - i * 24.75; return [...m(y + 5, [161, 40, c], [497, 15, total], [518, 34, `9000000${i}`]), ...m(y, [31, 80, i === 4 || i === 5 ? 'FICTIF Anne' : `INVENTE${i} Test`], [365, 15, prix], [426, 15, '35€'], [459, 5, `${n}`]), ...m(y - 6, [161, 36, offre || 'Réduction'], [470, 42, '+ frais de résa'], [518, 35, '25/12/2026'])]; }),
    ...m(327, [33, 20, 'Bilan'], [473, 26, 'Places'], [511, 53, 'Payé en ligne']), ...m(310, [31, 30, 'Balcon'], [490, 10, '13'], [545, 20, '100€']), ...m(294, [42, 40, 'Réduction'], [90, 120, '· 10€ la place (prix public 15€)'], [495, 5, '3'], [550, 15, '30€']),
    ...m(260, [31, 65, C], [495, 5, '6'], [550, 15, '99€']), ...m(227, [31, 66, F], [490, 10, '21'], [545, 20, '399€']), ...m(177, [31, 21, 'Loge'], [495, 5, '2'], [550, 15, '61€']), ...m(145, [31, 21, 'Total'], [490, 10, '42'], [545, 20, '659€']),
    ...m(122, [28, 128, 'Liste Générée le 30/12/2026 13:45:53']), ...m(87, [31, 534, 'BilletReduc.com - SASU au capital de 35 000 euros']),
  ]);
};
test('BilletRéduc : réservations sur trois lignes, bilan non compté, deux commandes du même client, totaux vérifiés', () => {
  const r = interpreter(BR());
  assert.deepEqual([r.source, r.genre, r.date, r.heure, r.sansNom], ['billetreduc', 'liste', '2026-12-29', '15:00', 0]);
  assert.equal(r.rows.length, 13);
  assert.deepEqual([r.rows[1].ref, r.rows[1].n, r.rows[1].cat, r.rows[1].montant], ['90000001', 2, 'loge', 61]);
  assert.deepEqual(r.controles.map((c) => [c.quoi, c.lu, c.ok]), [['places', 42, true], ['montant', 659, true], ['balcon', 13, true], ['cote', 6, true], ['face', 21, true], ['loge', 2, true]]);
  assert.equal(r.rows.filter((x) => x.nom === 'FICTIF Anne').length, 2);
  const d = importer(S.newSeance({ date: '2026-12-29' }), V, rapprocher(S.newSeance({}), r.rows, 'billetreduc').lignes, 'billetreduc').doc;
  assert.equal(d.groups.length, 13);
  assert.equal(Object.keys(d.seats).length, 42);
  assert.ok(rapprocher(d, r.rows, 'billetreduc').lignes.every((x) => x.etat === 'identique'), 'deuxième import du même fichier');
  assert.ok(!/FICTIF|INVENTE|9000|Anne/.test(masquer(BR())) && /Gradin De Face/.test(masquer(BR())));
});

test('Théâtre Online : récapitulatif lu, cumul vérifié, date de la représentation', () => {
  const r = interpreter([...page([['TheatreOnline', 'Paris, le 28 décembre 2026 à 13:10'], ['Ventes pour la représentation du 29/12/2026 15:00:00', '']], [40, 400]),
    ...page([['Date & Heure', 'Nom & Prénom', 'N° résa', 'Nb pl.', 'Catégorie', 'Prix / pl.', 'Total'], ['29/12/26 15:00', 'FICTIF ANNE', '1000001', '2', 'Balcon', '10,00 €', '20,00 €'], ['29/12/26 15:00', 'INVENTE Paul', '1000002', '3', 'Loge', '33,00 €', '99,00 €'], ['', 'Cumul', '', '5', 'places', 'TOTAL TTC', '119,00 €']], [40, 140, 260, 330, 380, 480, 560])]);
  assert.deepEqual([r.source, r.date, r.heure], ['theatreonline', '2026-12-29', '15:00']);
  assert.deepEqual(r.rows.map((x) => [x.ref, x.n, x.cat, x.montant]), [['1000001', 2, 'balcon', 20], ['1000002', 3, 'loge', 99]]);
  assert.deepEqual(r.controles.map((c) => [c.quoi, c.annonce, c.ok]), [['places', 5, true], ['montant', 119, true]]);
});

test('documents à ne pas importer : page de vente, état des ventes, justificatif de période', () => {
  const g = (t) => { const r = interpreter(page(t.map((x) => [x]), [40])); return [r.genre, r.rows.length]; };
  assert.deepEqual(g(['ticketac.com', 'Nombre de billets 2', 'Choisissez votre catégorie', '1ère Catégorie Dès 33,10€', '2ème Catégorie Dès 24€']), ['publique', 0]);
  assert.deepEqual(g(['Séance du 29/12/2026 15:00', 'CAT2 13 343,20 €', 'CAT3 8 160,00 €', 'CAT4 10 90,00 €', 'Total 31 480,40 €']), ['illisible', 0]);
  assert.deepEqual(g(['France Billet', 'Séance : 16/09/2020 au 31/10/2020', 'Total 62 1 197,00 €']), ['justificatif', 0]);
});

test('liste : quantité vide à compléter, catégorie inconnue sans valeur, même nom signalé sans fusion', () => {
  const r = interpreter(page([['TICKETNET', '', '', ''], ['Commande', 'Nom', 'Catégorie', 'Qté'], ['A1', 'FICTIF', 'CAT 1', '2'], ['A22', 'TEST', 'Balcon', '']], [40, 120, 260, 380]));
  assert.deepEqual(r.rows.map((x) => [x.cat, x.n, x.libelle]), [[null, 2, 'CAT 1'], ['balcon', 0, 'Balcon']]);
  const d = S.addReservations(S.newSeance({}), V, [{ name: 'Fictif', source: 'site', n: { face: 2 } }]).doc;
  const [x] = rapprocher(d, r.rows, 'ticketnet').lignes;
  assert.equal(x.etat, 'nouveau'); assert.equal(x.semblable.name, 'Fictif');
});

test('nouveaux revendeurs : lisibles par les V8 à V10, retrouvés en V11', () => {
  const d = S.addReservations(S.newSeance({ id: 's', date: '2026-12-29' }), V, [{ name: 'A', source: 'theatreonline', n: { loge: 2 } }]).doc;
  const e = appliquer(vide(), comparer(null, d)), f = Object.values(e.fiches).find((x) => x.type === 'reservation');
  assert.deepEqual([f.data.source, f.data.reseau], ['autre', 'theatreonline']);
  const [lu] = composerTout(e);
  assert.equal(lu.groups[0].source, 'theatreonline');
  const e2 = appliquer(e, comparer(lu, { ...lu, groups: [{ ...lu.groups[0], source: 'autre' }] }));
  assert.equal(composerTout(e2)[0].groups[0].source, 'autre');
});

const etatVentes = () => {
  const m = (y, ...c) => c.map(([x, w, t]) => ({ x, w, t, y }));
  return enLignes([...m(700, [148, 90, 'Libellé seance'], [327, 25, 'Date'], [401, 30, 'Vendu'], [451, 38, 'Réservé']), ...m(680, [34, 40, '1234567'], [85, 160, 'CIRQUE BORMANN MORENO ARBRE'], [293, 100, '29/12/2026 15:00:00'], [425, 10, '31'], [490, 5, '0']),
    ...m(650, [44, 50, 'Categorie'], [112, 28, 'Jauge'], [159, 28, 'Libre'], [205, 90, 'Nature de clientèle'], [317, 50, 'Prix billet'], [386, 30, 'Vendu'], [436, 40, 'Réservé'], [560, 15, 'CA']),
    ...[['CAT2', '13', '284,40', [['CE', '19,80', '8', '158,40'], ['REDUIT', '24,00', '2', '48,00'], ['TN', '26,00', '3', '78,00']]], ['CAT3', '8', '120,00', [['CE', '15,00', '8', '120,00']]], ['CAT4', '10', '76,00', [['CE', '8,00', '3', '24,00'], ['REDUIT', '7,00', '6', '42,00'], ['TN', '10,00', 'l', '10,00']]]]
      .flatMap(([c, n, ca, det]) => [[[40, 29, c], [411, 10, n], [475, 5, '0'], [554, 31, ca]], ...det.map(([t, p, q, r]) => [[200, 20, t], [347, 24, p], [416, 5, q], [475, 5, '0'], [559, 26, r]])]).flatMap((l, i) => m(630 - i * 20, ...l))]);
};
test('état des ventes : sous-totaux par catégorie, détails non additionnés, revendeur jamais supposé', () => {
  const r = interpreter(etatVentes());
  assert.deepEqual([r.genre, r.source, r.date, r.heure, r.rows.length], ['etat', null, '2026-12-29', '15:00', 0]);
  assert.deepEqual(r.etat.cats.map((c) => [c.libelle, c.n]), [['CAT2', 13], ['CAT3', 8], ['CAT4', 10]]);
  assert.deepEqual([r.etat.total, r.etat.somme, r.etat.montant, r.etat.ressemble], [31, 31, 480.4, 'ticketmaster']);
});

test('ventes sans nom : un bloc par revendeur, noms retirés du bloc, client détaché', () => {
  const vendu = { loge: 0, face: 13, cote: 8, balcon: 10 };
  let d = K.poserContingent(S.newSeance({ date: '2026-12-29', blocked: CONDAMNEES }), V, 'ticketmaster', vendu, { total: 480.4 });
  let g = K.contingentDe(d, 'ticketmaster');
  assert.deepEqual([g.name, g.n, Object.keys(d.seats).length, g.pay], ['Ticketmaster, sans nom', { face: 13, cote: 8, balcon: 10 }, 31, 'avance']);
  // Même état importé de nouveau, puis actualisé
  assert.equal(K.poserContingent(d, V, 'ticketmaster', vendu, { total: 480.4 }).groups.length, 1);
  assert.equal(S.sum(K.contingentDe(K.poserContingent(d, V, 'ticketmaster', { ...vendu, face: 15 }), 'ticketmaster').n), 33);
  // Un client se présente : places d'un seul tenant, prises dans le bloc
  const r = K.detacher(d, V, g, 'face', 4, { name: 'Fictif' });
  assert.equal(new Set(r.seats.map((s) => `${s.sector.id}${s.row}`)).size, 1);
  assert.ok(r.seats.every((s) => d.seats[s.id] === `${g.id}:face`));
  assert.deepEqual([r.group.here, r.group.source, S.sum(K.contingentDe(r.doc, 'ticketmaster').n), Object.keys(r.doc.seats).length], [4, 'ticketmaster', 27, 31]);
  assert.ok(K.detacher(d, V, g, 'face', 14).error);
  // L'état revient identique : les 4 déjà accueillis ne sont pas recomptés
  assert.equal(S.sum(K.contingentDe(K.poserContingent(r.doc, V, 'ticketmaster', vendu), 'ticketmaster').n), 27);
  // Une liste avec des noms du même revendeur remplace une partie du bloc, celle d'un autre non
  const noms = [{ nom: 'A', ref: '1', n: 5, cat: 'face', montant: null, note: '' }], ajoute = (s) => importer(d, V, rapprocher(d, noms, s).lignes, s).doc;
  assert.equal(S.stats(ajoute('ticketmaster'), V).reserved, 31);
  assert.equal(S.stats(ajoute('fnac'), V).reserved, 36);
  // Tout est nominatif : le bloc disparaît. Réoptimiser garde tout le monde assis.
  assert.equal(K.contingentDe(K.poserContingent(ajoute('ticketmaster'), V, 'ticketmaster', { face: 5 }), 'ticketmaster'), null);
  assert.equal(S.stats(S.optimize(ajoute('fnac'), V).doc, V).missing, 0);
  // Passage par la base et par une sauvegarde
  const lu = composerTout(appliquer(vide(), comparer(null, d)))[0];
  assert.deepEqual(lu.groups[0].contingent, vendu);
  assert.deepEqual(cleanSeance(d).groups[0].contingent, vendu);
});

test('suivi des billetteries : sept jours, états et historique', () => {
  let d = K.poserContingent(S.newSeance({ id: 's', date: '2026-12-31' }), V, 'ticketmaster', { face: 3 });
  assert.deepEqual(B.semaine([d, { ...d, date: '2027-01-05' }, { ...d, date: '2026-12-29' }, { ...d, date: '2027-01-04' }], '2026-12-29').map((x) => x.date), ['2026-12-29', '2026-12-31', '2027-01-04']);
  let e = appliquer(vide(), [B.noter({}, 's', 'ticketmaster', 'reussi', { par: 'Caisse', lu: { nom: 'etat.jpg', places: 3 } })]);
  e = appliquer(e, [B.noter(e.fiches, 's', 'ticketac', 'indispo'), B.noter(e.fiches, 's', 'ticketnet', 'aucune')]);
  e = appliquer(e, [B.noter(e.fiches, 's', 'billetreduc', 'erreur', { motifs: ['Illisible.'] })]);
  const lire = (doc, f = e.fiches) => Object.fromEntries(B.suivi(doc, f).map((x) => [x.source, x])), s = lire(d);
  assert.deepEqual([s.ticketmaster.etat, s.ticketmaster.sansNom, s.ticketmaster.imports.length, s.ticketac.etat, s.ticketnet.etat, s.billetreduc.etat, s.theatreonline.etat], ['reussi', 3, 1, 'indispo', 'aucune', 'erreur', 'attente']);
  assert.deepEqual([s.fnac.etat, s.fnac.configure, s.site.etat, s.site.configure], ['indispo', false, 'indispo', false], 'pas encore d’accès');
  assert.deepEqual(B.compteSuivi(B.suivi(d, e.fiches)), { faites: 2, attendues: 4, verifier: 1 });
  // Une absence de document ou de places n'est jamais une absence de ventes
  assert.equal(lire({ ...d, groups: [] }).ticketmaster.etat, 'averifier');
  assert.equal(lire(d, appliquer(e, [B.noter(e.fiches, 's', 'ticketmaster', 'aucune')]).fiches).ticketmaster.etat, 'averifier');
  // Anciennes notes : « vérifiée » sans aucune place ne vaut pas confirmation
  const vieux = { [B.ficheBillet('s')]: { data: { ticketac: { etat: 'verifie', le: 'x' }, ticketmaster: { etat: 'verifie', le: 'x' }, theatreonline: { etat: 'averifier' } } } };
  assert.deepEqual([lire(d, vieux).ticketac.etat, lire(d, vieux).ticketmaster.etat, lire(d, vieux).theatreonline.etat], ['averifier', 'reussi', 'attente']);
  // Un lien Fnac ajouté dans les réglages suffit à la suivre
  const avec = appliquer(e, [{ op: 'poser', id: R.FICHE, type: 'reglages', patch: R.patch({ id: 'f', nom: 'Fnac', url: 'https://pro.exemple.fr/', cat: 'billetterie', source: 'fnac', groupe: true }) }]).fiches;
  assert.equal(lire(d, avec).fnac.etat, 'attente');
});

test('réimporter le même état des ventes ne déplace rien et n’ajoute rien', () => {
  const vendu = { loge: 2, face: 14, balcon: 11 }, d = K.poserContingent(S.newSeance({ date: '2026-12-30' }), V, 'ticketmaster', vendu, { total: 447.6 }), g = K.contingentDe(d, 'ticketmaster');
  const but = V.ring.balcon.find((s) => s.seats.every((x) => !d.seats[x.id])).seats[0], bouge = S.moveTo(d, V, g, 'balcon', but).doc, encore = K.poserContingent(bouge, V, 'ticketmaster', vendu, { total: 447.6 });
  assert.deepEqual(encore.seats, bouge.seats);
  assert.equal(encore.groups.length, 1);
});

test('raccourcis : liens de départ, changements, ordre et adresses refusées', () => {
  const l = R.raccourcisDe({}), noms = (x) => x.map((r) => r.id);
  assert.deepEqual(noms(l), ['ticketac', 'billetreduc', 'trium', 'theatreonline', 'cirquebormann', 'alenvers', 'solarcreation']);
  assert.deepEqual(noms(l.filter((r) => r.groupe)), ['ticketac', 'billetreduc', 'trium', 'theatreonline']);
  let e = vide();
  const poser = (p) => { e = appliquer(e, [{ op: 'poser', id: R.FICHE, type: 'reglages', patch: p }]); };
  poser(R.monter(l, 'trium', -1));
  assert.deepEqual(noms(R.raccourcisDe(e.fiches)).slice(0, 4), ['ticketac', 'trium', 'billetreduc', 'theatreonline']);
  assert.equal(R.monter(R.raccourcisDe(e.fiches), 'ticketac', -1), null);
  poser(R.patch({ id: 'ticketac', supprime: true })); poser(R.patch({ ...R.raccourcisDe(e.fiches).find((r) => r.id === 'trium'), actif: false }));
  assert.deepEqual([noms(R.actifs(e.fiches)).includes('ticketac'), noms(R.raccourcisDe(e.fiches)).includes('trium'), noms(R.actifs(e.fiches)).includes('trium'), R.retires(e.fiches)], [false, true, false, ['ticketac']]);
  poser({ ticketac: null });
  assert.ok(noms(R.actifs(e.fiches)).includes('ticketac'));
  for (const r of l) assert.equal(R.adresse(r.url).erreur, undefined, r.url);
  assert.equal(R.adresse('pro.exemple.fr/a').url, 'https://pro.exemple.fr/a');
  for (const u of ['javascript:alert(1)', 'data:text/html,x', 'https://moi:secret@exemple.fr/', 'https://exemple.fr/?password=x', 'https://exemple.fr/?access_token=x', 'rien', '']) assert.ok(R.adresse(u).erreur, u);
});

test('ouverture groupée : un onglet par site, réutilisé ensuite, blocages signalés', () => {
  const l = R.raccourcisDe({}).filter((r) => r.groupe), vus = [];
  let permis = 1;
  const w = { open: (url) => { if (permis-- <= 0) return null; const o = { url, closed: false, opener: 'app', focus() { this.vu = (this.vu || 0) + 1; } }; vus.push(o); return o; } };
  let r = R.ouvrirTous(l, w);
  assert.deepEqual([r.ouvert.length, r.bloque.map((x) => x.id), vus[0].opener], [1, ['billetreduc', 'trium', 'theatreonline'], null]);
  permis = 9; r = R.ouvrirTous(l, w);
  assert.deepEqual([r.deja.map((x) => x.id), r.ouvert.length, r.bloque.length, vus.length, vus[0].vu], [['ticketac'], 3, 0, 4, 1]);
  vus[1].closed = true;
  assert.equal(R.ouvrirTous(l, w).ouvert[0].id, 'billetreduc');
});

test('état des ventes : une virgule perdue par la lecture se corrige avec le détail, sinon le montant est à vérifier', () => {
  const m = (y, ...c) => c.map(([x, w, t]) => ({ x, w, t, y }));
  const doc = (prix, detail) => enLignes([...m(400, [33, 48, 'Categorie'], [102, 28, 'Jauge'], [197, 95, 'Nature de clientèle'], [311, 50, 'Prix billet'], [381, 32, 'Vendu'], [559, 17, 'CA']),
    ...m(380, [29, 28, 'CAT1'], [124, 11, '60'], [412, 5, '2'], [558, 25, prix]), ...m(360, [192, 14, 'CE'], [341, 25, '27,90'], [412, 5, '2'], [558, 25, detail]), ...m(340, [29, 28, 'CAT4'], [124, 11, '20'], [412, 5, '3'], [558, 25, '24,00'])]);
  const lu = (a, b) => { const { etat } = interpreter(doc(a, b)); return [etat.somme, etat.montant, !!etat.montantDouteux]; };
  assert.deepEqual(lu('55,80', '55,80'), [5, 79.8, false]);
  assert.deepEqual(lu('5580', '55,80'), [5, 79.8, false]);
  assert.deepEqual(lu('5580', '5580'), [5, null, true]);
  assert.deepEqual(lu('85,80', '55,80'), [5, null, true]);
});

test('adultes et enfants du site officiel', () => {
  const { groups, errors } = parseList('Fictif : 2 adultes, 1 enfant en face\nTest 3 adultes et 2 enfants en loge\nAutre 4 balcon\nClasse : 20 enfants en côté');
  assert.deepEqual([groups.map((g) => [g.n, g.enfants]), errors], [[[{ face: 3 }, 1], [{ loge: 5 }, 2], [{ balcon: 4 }, undefined], [{ cote: 20 }, 20]], []]);
  const d = S.addReservations(S.newSeance({}), V, groups.map((g) => ({ ...g, source: 'site' }))).doc;
  assert.equal(S.publicTexte(d.groups[0]), '2 adultes, 1 enfant');
  const s = S.stats(d, V);
  assert.deepEqual([s.adultes, s.enfants, s.nonPrecise], [5, 23, 4]);
});

test('ventes sans nom de côté : en face côté quand les groupes occupent les côtés, même après réoptimisation', () => {
  let d = S.addReservations(S.newSeance({ date: '2026-12-29', blocked: CONDAMNEES }), V, [60, 73].map((n, i) => ({ name: `g${i}`, source: 'groupe', n: { cote: n } }))).doc;
  d = K.poserContingent(d, V, 'ticketmaster', { face: 13, cote: 8, balcon: 10 });
  const cotes = (x) => S.seatsOf(x, V, K.contingentDe(x, 'ticketmaster').id, 'cote');
  const bon = (x) => cotes(x).length === 8 && cotes(x).every((s) => s.sector.id.startsWith('face_cote') && s.row > 1);
  assert.ok(bon(d), S.whereText(cotes(d), V));
  assert.ok(bon(S.optimize(d, V).doc));
  // Bloc enregistré comme « groupe » par la première V11 : relu comme des clients, corrigé par Réoptimiser
  const vieux = composerTout(appliquer(vide(), comparer(null, { ...d, groups: d.groups.map((g) => (g.contingent ? { ...g, type: 'groupe' } : g)) })))[0];
  assert.equal(K.contingentDe(vieux, 'ticketmaster').type, 'client');
  assert.ok(bon(S.optimize(vieux, V).doc));
  // Sans groupes, il reste de côté
  assert.ok(cotes(K.poserContingent(S.newSeance({}), V, 'ticketmaster', { cote: 8 })).every((s) => s.cat === 'cote'));
});

test('offre du site : un enfant offert pour deux adultes, sur le site seulement', () => {
  const t = lireTarifs({}), m = (n, enfants, source = 'site', x = {}) => montantDe({ n, enfants, source, montant: null, ...x }, t);
  assert.deepEqual([m({ face: 3 }, 1), m({ face: 6 }, 2), m({ face: 4 }, 3), m({ face: 5 }, 3)], [70, 140, 140, 140]);
  assert.equal(m({ face: 3 }, undefined), 105, 'enfants non précisés : rien de déduit');
  assert.deepEqual([m({ face: 3 }, 1, 'caisse'), m({ face: 3 }, 1, 'fnac')], [105, 105]);
  assert.equal(m({ loge: 2, balcon: 1 }, 1), 90);
  assert.equal(m({ face: 3 }, 1, 'site', { montant: 50 }), 50);
});

test('plan : les modèles ne règlent que la salle, arrière et loges 0 retirés partout', () => {
  for (const [nom, f] of Object.entries(MODELES)) { const p = f(V); assert.deepEqual(p.objets, [], nom); for (const z of RETIRES) assert.equal(p.zones[z], 'retire', nom); assert.deepEqual(nettoyer(p).zones, p.zones, nom); }
});

const SANS = (v) => { const p = MODELES['Dîner-spectacle'](v); return { ...p, zones: Object.fromEntries(Object.entries(p.zones).map(([k, z]) => [k, Array.isArray(z) ? { t: [1, 3, 5], b: [2, 4, 6] } : z])) }; };
test('plan : tables gardées, chaises remplacées par des barres, rang par rang', () => {
  const g = V.parCode.FDA1.sector, z = (l) => detailZone(g, l, planVide());
  assert.deepEqual(z({ t: [1, 3, 5], b: [2, 4, 6] }), { couverts: 0, sieges: 0 });
  assert.deepEqual(z({ t: [1], b: [3, 4, 5, 6] }), { couverts: 12, sieges: 0 }, 'une seule rangée de convives');
  assert.deepEqual(z({ t: [], b: [1] }), { couverts: 0, sieges: 56 });
  let e = 'sieges';
  for (const [r, q] of [[1, 'table'], [4, 'barres'], [2, 'barres'], [4, 'chaises']]) e = poserRang(e, r, q);
  assert.deepEqual(e, { t: [1], b: [2] });
  assert.equal(etatDe(e), 'barres');
  assert.deepEqual(poserRang(e, 2, 'chaises'), [1]);
  assert.equal(poserRang([1], 1, 'chaises'), 'sieges');
  assert.deepEqual(nettoyer({ zones: { a: { t: [1], b: [2] }, b: { t: [2], b: [] }, c: { t: [1] }, d: { t: [1], b: [9] } } }).zones, { a: { t: [1], b: [2] } });
  assert.ok(resumeSalle(V, SANS(V), 'ABCDEF').some((x) => x.type === 'Gradins' && x.quoi === 'tables aux rangs A, C, E, barres à la place des chaises aux rangs B, D, F'));
});

test('coursives : nombre de tables traiteurs, celles déplacées restent, une table au vestiaire', () => {
  let p = reglerTraiteurs({ ...planVide(), espaces: ['chapiteau', 'coursives'] }, LIEU, 9);
  assert.equal(MAX_TRAITEURS, 8);
  const t = traiteurs(p, LIEU);
  assert.equal(t.length, 8);
  assert.ok(t.every((o) => t.every((q) => o === q || Math.hypot(o.x - q.x, o.y - q.y) > 2.1)), 'aucune ne se chevauche');
  p = reglerTraiteurs(p, LIEU, 2); p.objets[0].y += 1; const ici = { ...p.objets[0] };
  p = reglerTraiteurs(p, LIEU, 5);
  assert.deepEqual([traiteurs(p, LIEU).length, p.objets[0]], [5, ici]);
  assert.equal(reglerTraiteurs(p, LIEU, 0).objets.length, 0);
  const v = tableVestiaire(LIEU);
  assert.ok(v.x > 0 && espaceDe(v, LIEU) === 'coursives');
});

test('lien client : plan entier dans le lien, sans noms de groupes, résiste aux liens abîmés', () => {
  const plan = { ...SANS(V), espaces: ['chapiteau', 'hall'], objets: [...hallHabituel(LIEU), objet('ronde', 1, 2, { nom: 'Table 1', groupe: 'Famille Secrète' })] };
  const x = { plan, lieu: LIEU, titre: 'Gala fictif', date: '2027-01-08', pax: 120 }, texte = plierPlan(x), d = deplierPlan(texte);
  assert.deepEqual([d.titre, d.date, d.pax, d.plan.zones, d.plan.objets.length], ['Gala fictif', '2027-01-08', 120, plan.zones, plan.objets.length]);
  assert.deepEqual(capacite(V, d.plan, d.lieu), capacite(V, plan, LIEU));
  assert.ok(d.plan.objets.every((o) => !o.groupe));
  assert.equal(deplierPlan(plierPlan({ ...x, groupes: true })).plan.objets.at(-1).groupe, 'Famille Secrète');
  assert.ok(texte.length < 4000, String(texte.length));
  for (const t of ['', 'abc', texte.slice(0, 200)]) assert.equal(deplierPlan(t), null);
});

test('plan : balcons fermés au public, ouverture, DJ et audiovisuel', () => {
  let p = planVide();
  assert.deepEqual([balconsOuverts(p), capacite(V, p).cats], [false, { loge: 120, face: 280, cote: 178, balcon: 0 }]);
  p = equiperBalcons(V, p, 'av', BALCONS_AV, true, 'Audiovisuel');
  p = equiperBalcons(V, p, 'dj', BALCON_DJ, true);
  assert.deepEqual([surBalcon(p, 'av').length, surBalcon(p, 'dj').length, p.objets.filter((o) => o.nom).length], [3, 1, 1]);
  assert.ok(surBalcon(p, 'dj')[0].x < 0 && surBalcon(p, 'av').every((o) => o.x > 0 && o.y > 0), 'de part et d’autre de la régie');
  p = ouvrirBalcons(p, true);
  assert.equal(capacite(V, p).cats.balcon, (26 - 4) * 8, 'ni l’arrière, ni les balcons équipés');
  assert.equal(capacite(V, ouvrirBalcons(p, false)).cats.balcon, 0);
  assert.equal(equiperBalcons(V, p, 'av', BALCONS_AV, false).objets.length, 1);
  assert.equal(nettoyer(p).objets.length, 4);
});

test('gradins : barres uniquement, choix rapide reconnu', () => {
  const g = V.parCode.FDA1.sector, b = etatChoisi(g, 'barres');
  assert.deepEqual(detailZone(g, b, planVide()), { couverts: 0, sieges: 0 });
  assert.deepEqual([b, [1, 3, 5], 'sieges', 'retire', [1], { t: [1], b: [2] }].map((e) => choixRapide(g, e)), ['barres', 'tables', 'sieges', 'retire', null, null]);
});

test('déplacer un bloc à plusieurs catégories : la partie suit la place touchée, rien n’est dupliqué', () => {
  const vendu = { loge: 2, face: 14, balcon: 11 };
  const d = K.poserContingent(S.newSeance({ date: '2026-12-30', blocked: CONDAMNEES }), V, 'ticketmaster', vendu), g = K.contingentDe(d, 'ticketmaster');
  const par = (x) => { const t = {}; for (const s of S.seatsOf(x, V, g.id)) t[s.cat] = (t[s.cat] || 0) + 1; return t; };
  const lieu = (x) => new Set(S.seatsOf(x, V, g.id, 'balcon').map((s) => s.sector.id));
  const avant = lieu(d), but = V.ring.balcon.find((s) => s.id === (avant.has('balcon-8D') ? 'balcon-8G' : 'balcon-8D')).seats[0];
  assert.equal(S.ligneVers(d, V, g, 'balcon'), 'balcon');
  assert.equal(S.ligneVers(d, V, g, 'balcon', 'face'), 'balcon', 'même si « Face » était choisi');
  assert.equal(S.ligneVers(d, V, { ...g, n: { face: 14 } }, 'balcon'), null);
  const r = S.moveTo(d, V, g, 'balcon', but);
  assert.deepEqual(par(r.doc), { loge: 2, face: 14, balcon: 11 });
  assert.equal(Object.keys(r.doc.seats).length, 27);
  assert.ok(lieu(r.doc).has(but.sector.id) && [...avant].every((b) => !lieu(r.doc).has(b)), 'anciens balcons libérés');
  assert.deepEqual(S.seatsOf(r.doc, V, g.id, 'face').map((s) => s.id), S.seatsOf(d, V, g.id, 'face').map((s) => s.id));
  // Même résultat après passage par la base partagée
  const e = appliquer(appliquer(vide(), comparer(null, d)), comparer(d, r.doc));
  assert.deepEqual(par(composerTout(e)[0]), { loge: 2, face: 14, balcon: 11 });
  // « Place par place » n'ajoute pas de personnes à une vente
  assert.match(S.toggleSeat(d, V, g, but).error, /déjà posées/);
  // Un seul balcon du bloc
  const un = [...avant][0], ids = S.seatsOf(d, V, g.id, 'balcon').filter((s) => s.sector.id === un).map((s) => s.id), q = S.moveTo(d, V, g, 'balcon', but, ids);
  assert.deepEqual(par(q.doc), { loge: 2, face: 14, balcon: 11 });
  assert.ok(ids.every((id) => !q.doc.seats[id]) && [...avant].slice(1).every((b) => lieu(q.doc).has(b)));
  assert.equal(S.seatsOf(q.doc, V, g.id, 'balcon').filter((s) => s.sector === but.sector).length, ids.length);
});

test('Ticketac : nom sur deux lignes, spectacle répété, un billet par ligne, total vérifié', () => {
  const m = (y, ...c) => c.map(([x, w, t]) => ({ x, w, t, y })), billet = (y) => [...m(y, [262, 61, 'Fictif Durand Anne'], [486, 31, '4ème cat/']), ...m(y - 4, [43, 96, 'CIRQUE BORMANN : ARBRE'], [146, 56, '30/12/2026 15:00'], [208, 36, '20/12/2026'], [350, 32, '10000001'], [402, 4, '1'], [420, 50, '4ème Catégorie'], [533, 19, '7,00€']), ...m(y - 8, [280, 27, 'Ticketac'], [489, 25, 'Balcons'])];
  const r = interpreter(enLignes([...m(767, [166, 265, 'Liste définitive des spectateurs (généré le 30/12/2026 à 13:53)']), ...m(738, [218, 16, 'Date'], [399, 10, 'Nb']), ...m(734, [60, 62, 'Nom du spectacle'], [147, 53, 'Représentation'], [274, 38, 'Spectateur'], [348, 36, 'Référence'], [429, 34, 'Catégorie'], [490, 23, 'Libellé'], [534, 16, 'Tarif']), ...m(729, [213, 25, 'd’achat'], [393, 23, 'places']),
    ...billet(719), ...billet(701), ...m(663, [39, 147, 'TOTAL CIRQUE BORMANN : ARBRE']), ...m(647, [41, 28, 'Nombre']), ...m(638, [51, 9, 'de'], [93, 34, 'Catégorie'], [175, 23, 'Libellé'], [233, 16, 'Tarif'], [294, 17, 'Total']), ...m(630, [44, 23, 'places']), ...m(620, [53, 4, '2'], [85, 50, '4ème Catégorie'], [174, 25, 'Balcons'], [232, 19, '7,00€'], [291, 23, '14,00€']), ...m(609, [182, 24, 'TOTAL']), ...m(599, [53, 4, '2'], [291, 23, '14,00€'])]));
  assert.deepEqual([r.source, r.date, r.heure, r.sansNom], ['ticketac', '2026-12-30', '15:00', 0]);
  assert.deepEqual(r.rows.map((x) => [x.nom, x.ref, x.n, x.cat, x.montant]), [['Fictif Durand Anne', '10000001', 2, 'balcon', 14]]);
  assert.deepEqual(r.controles.map((c) => [c.quoi, c.annonce, c.ok]), [['places', 2, true], ['montant', 14, true], ['balcon', 2, true]]);
});
