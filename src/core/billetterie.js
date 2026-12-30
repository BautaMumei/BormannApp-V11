// Suivi des billetteries : pour chaque séance de la semaine, quelles sources ont été regardées.
import { LINES } from './venue.js';
import { SOURCES, sum } from './seance.js';
import { actifs } from './raccourcis.js';

export const JOURS = 7;
export const BILLETTERIES = ['fnac', 'ticketmaster', 'billetreduc', 'ticketac', 'theatreonline', 'ticketnet', 'site'];
export const ETATS_BILLET = { attente: 'En attente d’importation', reussi: 'Importation réussie', averifier: 'Importation à vérifier', erreur: 'Erreur d’importation', aucune: 'Aucune vente, confirmé', indispo: 'Non disponible' };
// Une source est traitée quand elle est importée sans réserve, ou quand quelqu'un a confirmé l'absence de ventes
export const traitee = (x) => x.etat === 'reussi' || x.etat === 'aucune';
// Site officiel : payable sur place, places garanties jusqu'au début du spectacle (voir SOURCES.site et lateFree dans l'accueil).
// Aucune connexion n'existe encore. Le jour venu, une synchronisation passera par rapprocher() puis importer(), comme un document.
export const SITE_OFFICIEL = { synchro: null, motif: 'Réservations du site pas encore accessibles. Elles se règlent sur place et sont gardées jusqu’au début du spectacle.' };
export const ficheBillet = (seance) => `billetterie-${seance}`;
const plusJours = (iso, n) => { const d = new Date(`${iso}T12:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const dansLaSemaine = (date, jour) => date >= jour && date < plusJours(jour, JOURS);
export const semaine = (docs, jour) => docs.filter((d) => dansLaSemaine(d.date, jour)).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));

export function suivi(doc, fiches) {
  const f = fiches[ficheBillet(doc.id)], data = f && !f.supprimee ? f.data : {}, liens = actifs(fiches);
  return BILLETTERIES.map((source) => {
    const gs = doc.groups.filter((g) => g.source === source), noms = gs.filter((g) => !g.contingent), d = data[source] || {}, cats = {}, imports = d.imports || [];
    for (const g of gs) for (const c in g.n) if (g.n[c]) cats[LINES[c].cat] = (cats[LINES[c].cat] || 0) + g.n[c];
    const places = gs.reduce((t, g) => t + sum(g.n), 0), lien = liens.find((r) => r.source === source) || null, pro = lien?.cat === 'billetterie';
    let etat = d.etat === 'verifie' ? 'reussi' : ETATS_BILLET[d.etat] ? d.etat : 'attente', motifs = d.motifs || [];
    const revoir = (m) => { etat = 'averifier'; motifs = [m]; };
    // Ne jamais conclure à une absence de ventes : sans place ni confirmation, il reste quelque chose à faire
    if (etat === 'averifier' && !motifs.length) etat = 'attente';
    if (etat === 'reussi' && !places) revoir(imports.some((i) => i.places) ? 'Les places importées ne sont plus dans la séance.' : 'Aucune place importée, et l’absence de ventes n’est pas confirmée.');
    if ((etat === 'aucune' || etat === 'indispo') && places) revoir('Des places de cette billetterie sont dans la séance.');
    if (etat === 'attente' && !pro && !places && !imports.length) { etat = 'indispo'; motifs = [source === 'site' ? SITE_OFFICIEL.motif : 'Aucun accès configuré. Un document peut quand même être importé.']; }
    if (etat === 'attente' && places) motifs = ['Places saisies à la main, aucun document importé.'];
    return { source, label: SOURCES[source].label, etat, motifs, lien, configure: pro, le: d.le || null, par: d.par || '', imports, places, reservations: noms.length, sansNom: gs.filter((g) => g.contingent).reduce((t, g) => t + sum(g.n), 0), cats,
      montant: gs.some((g) => g.montant !== null && g.montant !== undefined) ? Math.round(gs.reduce((t, g) => t + (+g.montant || 0), 0) * 100) / 100 : null };
  }).sort((a, b) => b.configure - a.configure || (a.configure ? a.lien.ordre - b.lien.ordre : 0));
}
export const compteSuivi = (s) => ({ faites: s.filter(traitee).length, attendues: s.filter((x) => x.etat !== 'indispo').length, verifier: s.filter((x) => x.etat === 'averifier' || x.etat === 'erreur').length });
// Opération qui note l'état d'une source ; un import s'ajoute à son historique (les 8 derniers). motifs : ce qui reste à vérifier, jamais de nom.
export function noter(fiches, seance, source, etat, { par = '', le = new Date().toISOString(), lu = null, motifs = [] } = {}) {
  const id = ficheBillet(seance), f = fiches[id], avant = (f && !f.supprimee && f.data[source]) || {};
  return { op: 'poser', id, type: 'reglages', patch: { [source]: { etat, le, par, motifs, imports: lu ? [{ le, par, ...lu }, ...(avant.imports || [])].slice(0, 8) : avant.imports || [] } } };
}
