// Ventes sans nom : un revendeur annonce des quantités par catégorie, sans dire qui vient.
// On garde une seule fiche par revendeur et par séance. « contingent » mémorise ce qu'il a déclaré ;
// « n » est ce qui reste sans nom, une fois retirées ses réservations nominatives. Rien n'est donc compté deux fois.
import { CATS, CAT_KEYS, LINES } from './venue.js';
import { SOURCES, addReservations, editReservation, plural, removeReservation, seatsOf, sum, uid } from './seance.js';

export const VENDEURS_SANS_NOM = Object.keys(SOURCES).filter((k) => SOURCES[k].famille === 'revendeur' && k !== 'autre');
export const court = (k) => SOURCES[k].label.split(/ [/(]/)[0];
export const contingentDe = (doc, source) => doc.groups.find((g) => g.contingent && g.source === source) || null;
const vide = () => Object.fromEntries(CAT_KEYS.map((c) => [c, 0]));
export function nominatives(doc, source) {
  const t = vide();
  for (const g of doc.groups) if (g.source === source && !g.contingent) for (const c in g.n) if (g.n[c]) t[LINES[c].cat] += g.n[c];
  return t;
}
export const resteSansNom = (vendu, nommes) => Object.fromEntries(CAT_KEYS.map((c) => [c, Math.max(0, (vendu[c] || 0) - (nommes[c] || 0))]).filter(([, n]) => n));

// total : montant déclaré par le revendeur, noms compris. aVenir : places nominatives sur le point d'être ajoutées.
export function poserContingent(doc, venue, source, vendu, { total, aVenir = {} } = {}) {
  const g = contingentDe(doc, source), nommes = nominatives(doc, source);
  for (const c in aVenir) nommes[c] += aVenir[c];
  const n = resteSansNom(vendu, nommes), tout = sum(vendu), declare = total === undefined ? g?.declare ?? null : total;
  // type client : ce sont des réservations classiques dont on ignore le nom, pas un groupe
  const suite = { type: 'client', n, contingent: vendu, declare, montant: declare === null || !tout ? null : Math.round((declare * sum(n) * 100) / tout) / 100 };
  if (!sum(n)) return g ? removeReservation(doc, g) : doc;
  if (g) return editReservation(doc, venue, g, suite);
  return addReservations(doc, venue, [{ name: `${court(source)}, sans nom`, type: 'client', source, ...suite }]).doc;
}

// Choisit k places d'un bloc sans le mettre en miettes : la plus petite suite qui suffit, sinon les plus proches entre elles
function morceau(seats, k) {
  if (seats.length <= k) return seats;
  const paquets = (cle) => Object.values(seats.reduce((o, s) => { (o[cle(s)] ||= []).push(s); return o; }, {}));
  const suites = paquets((s) => `${s.sector.id}|${s.row}`).flatMap((l) => {
    const out = [];
    for (const s of l.sort((a, b) => a.no - b.no)) { const d = out.at(-1); if (d && d.at(-1).no === s.no - 1) d.push(s); else out.push([s]); }
    return out;
  }).filter((l) => l.length >= k).sort((a, b) => a.length - b.length);
  if (suites.length) return suites[0].slice(0, k);
  const loin = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), secteurs = paquets((s) => s.sector.id).filter((l) => l.length >= k), pool = secteurs.length ? secteurs : [seats];
  let mieux = null, cout = Infinity;
  for (const l of pool) for (const a of l) {
    const p = [...l].sort((x, y) => loin(a, x) - loin(a, y)).slice(0, k), c = p.reduce((t, x) => t + loin(a, x), 0);
    if (c < cout - 1e-6) { cout = c; mieux = p; }
  }
  return mieux;
}
// Un client de ce revendeur se présente : k places du bloc deviennent sa réservation, déjà payée
export function detacher(doc, venue, g, cat, k, { name = '', ref = '', here = true } = {}) {
  const dispo = g.n[cat] || 0;
  if (!(k > 0) || k > dispo) return { error: `Il ne reste que ${plural(dispo, 'place')} sans nom en ${CATS[cat].label} chez ${court(g.source)}.` };
  const id = uid(), num = Math.max(0, ...doc.groups.map((x) => x.num)) + 1, part = g.montant === null || g.montant === undefined ? null : Math.round((g.montant * k * 100) / sum(g.n)) / 100;
  const neuf = { id, num, name: name.trim() || `Client ${court(g.source)} ${num}`, type: 'client', n: { [cat]: k }, source: g.source, pay: SOURCES[g.source].pay, ref: ref.trim(), note: '', here: here ? k : 0, seated: false, absent: 0, locked: false, montant: part, rembourse: null, importe: false };
  const seats = { ...doc.seats }, pris = morceau(seatsOf(doc, venue, g.id, cat), k);
  for (const s of pris) seats[s.id] = `${id}:${cat}`;
  const n = { ...g.n, [cat]: dispo - k };
  if (!n[cat]) delete n[cat];
  const groups = doc.groups.flatMap((x) => (x.id !== g.id ? [x] : sum(n) ? [{ ...x, n, montant: part === null ? null : Math.round((g.montant - part) * 100) / 100 }] : [])).concat(neuf);
  return { doc: { ...doc, groups, seats }, group: neuf, seats: pris };
}
