// Suivi des billetteries : pour chaque séance de la semaine, quelles sources ont été regardées.
import { LINES } from './venue.js';
import { SOURCES, sum } from './seance.js';

export const JOURS = 7;
export const BILLETTERIES = ['fnac', 'ticketmaster', 'billetreduc', 'ticketac', 'theatreonline', 'ticketnet', 'site'];
export const ETATS_BILLET = { averifier: 'À vérifier', verifie: 'Vérifiée', aucune: 'Aucune vente', indispo: 'Indisponible' };
export const ficheBillet = (seance) => `billetterie-${seance}`;
const plusJours = (iso, n) => { const d = new Date(`${iso}T12:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const dansLaSemaine = (date, jour) => date >= jour && date < plusJours(jour, JOURS);
export const semaine = (docs, jour) => docs.filter((d) => dansLaSemaine(d.date, jour)).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));

export function suivi(doc, fiches) {
  const f = fiches[ficheBillet(doc.id)], data = f && !f.supprimee ? f.data : {};
  return BILLETTERIES.map((source) => {
    const gs = doc.groups.filter((g) => g.source === source), noms = gs.filter((g) => !g.contingent), d = data[source] || {}, cats = {};
    for (const g of gs) for (const c in g.n) if (g.n[c]) cats[LINES[c].cat] = (cats[LINES[c].cat] || 0) + g.n[c];
    const etat = ETATS_BILLET[d.etat] ? d.etat : 'averifier', places = gs.reduce((t, g) => t + sum(g.n), 0);
    return { source, label: SOURCES[source].label, etat: etat === 'aucune' && places ? 'averifier' : etat, le: d.le || null, par: d.par || '', imports: d.imports || [], places, reservations: noms.length, sansNom: gs.filter((g) => g.contingent).reduce((t, g) => t + sum(g.n), 0), cats,
      montant: gs.some((g) => g.montant !== null && g.montant !== undefined) ? Math.round(gs.reduce((t, g) => t + (+g.montant || 0), 0) * 100) / 100 : null };
  });
}
// Opération qui note l'état d'une source ; un import s'ajoute à son historique (les 8 derniers)
export function noter(fiches, seance, source, etat, { par = '', le = new Date().toISOString(), lu = null } = {}) {
  const id = ficheBillet(seance), f = fiches[id], avant = (f && !f.supprimee && f.data[source]) || {};
  return { op: 'poser', id, type: 'reglages', patch: { [source]: { etat, le, par, imports: lu ? [{ le, par, ...lu }, ...(avant.imports || [])].slice(0, 8) : avant.imports || [] } } };
}
