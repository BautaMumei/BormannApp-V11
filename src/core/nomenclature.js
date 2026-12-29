// Comment chaque vendeur nomme les catégories du cirque. Ce que l'équipe corrige est gardé dans la fiche « categories » et passe devant.
// Règle : une catégorie inconnue ou contradictoire n'est jamais devinée. Le prix ne donne qu'un indice à l'écran.
import { CAT_KEYS } from './venue.js';

// Numéros vérifiés sur les pages de vente du 29 décembre 2026. Ticketnet : aucun document vu, donc rien ici.
const NUMEROS = { 'cat 1': 'loge', 'cat 2': 'face', 'cat 3': 'cote', 'cat 4': 'balcon' };
export const PAR_NUMERO = ['fnac', 'ticketmaster', 'ticketac'];
export const VENDEURS = ['fnac', 'ticketmaster', 'ticketac', 'billetreduc', 'theatreonline', 'ticketnet', 'autre', 'site'];

// Prix à la place relevés ce jour-là, promotions comprises
const PRIX = {
  site: { loge: [45], face: [35], cote: [25], balcon: [15] },
  fnac: { loge: [36.3], face: [26.4], cote: [20], balcon: [9] },
  ticketmaster: { loge: [36.3, 40.15], face: [26.4, 28.6], cote: [20, 20.5], balcon: [9, 12] },
  ticketac: { loge: [33.1, 48.9], face: [24, 37.6], cote: [18, 27], balcon: [7.95, 16.5] },
  theatreonline: { loge: [36.5, 40.5, 50], face: [29.5, 31.5, 39], cote: [20, 20.5, 28.5], balcon: [8, 11, 16.5] },
  billetreduc: { loge: [33, 39.5, 48.5], face: [19, 24, 28, 38], cote: [18, 20, 27], balcon: [10.95, 16.5] },
};

export const plat = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const RANG = { premiere: 1, deuxieme: 2, seconde: 2, troisieme: 3, quatrieme: 4 };
// « 1ère Catégorie », « CAT1 », « CATÉGORIE 1 – Assis » : même écriture partout
export function normaliser(libelle) {
  return plat(libelle).replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\b(premiere|deuxieme|seconde|troisieme|quatrieme) (?:categories?|cat)\b/g, (_, r) => `cat ${RANG[r]}`)
    .replace(/\b([1-9])\s?(?:ere|er|re|eme|e|nde|nd)? (?:categories?|cat)\b/g, 'cat $1')
    .replace(/\b(?:categories?|cat)\s?([1-9])\b/g, 'cat $1')
    .replace(/\b(loge|balcon|tribune|gradin|cote)s\b/g, '$1').replace(/\s+/g, ' ');
}
// { cat, motif } ; motif : retenu (choisi par l'équipe), mot, numero, contradiction, inconnu
export function classer(libelle, source, retenues = {}) {
  const l = normaliser(libelle), table = retenues?.[source] || {};
  if (!l) return { cat: null, motif: 'inconnu' };
  if (CAT_KEYS.includes(table[l])) return { cat: table[l], motif: 'retenu' };
  const mots = [[/\bloge\b/, 'loge'], [/\bbalcon\b/, 'balcon'], [/\bface\b/, 'face'], [/\b(cote|laterale?|lateral)\b/, 'cote']].filter(([re]) => re.test(l)).map(([, c]) => c);
  const num = l.match(/\bcat [1-9]\b/)?.[0];
  const parNum = num ? (CAT_KEYS.includes(table[num]) ? table[num] : PAR_NUMERO.includes(source) ? NUMEROS[num] || null : null) : null;
  const avis = new Set([...mots, ...(parNum ? [parNum] : [])]);
  if (avis.size > 1) return { cat: null, motif: 'contradiction' };
  if (avis.size) return { cat: [...avis][0], motif: mots.length ? 'mot' : 'numero' };
  return { cat: null, motif: 'inconnu' };
}
export function indicePrix(prix, source) {
  if (!(prix > 0) || !PRIX[source]) return null;
  const c = CAT_KEYS.filter((k) => PRIX[source][k].some((p) => Math.abs(p - prix) < 0.06));
  return c.length === 1 ? c[0] : null;
}
export const numeroDe = (source, k, retenues) => retenues?.[source]?.[k] || (PAR_NUMERO.includes(source) ? NUMEROS[k] : '');
