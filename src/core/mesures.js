// Mesures sur le plan du site, en mètres depuis le centre de la piste. Aucun lien avec l'écran : le zoom ne change rien.
import { MATS, TOILE, metre } from './amenagement.js';

export const CABLES = {
  audio: { nom: 'Audio analogique', couleur: '#ffd166' }, numerique: { nom: 'Audio numérique', couleur: '#ff9f43' }, dmx: { nom: 'DMX', couleur: '#c792ff' },
  ethernet: { nom: 'Ethernet', couleur: '#5ad1c0' }, elec: { nom: 'Alimentation électrique', couleur: '#ff7b8a' }, video: { nom: 'Vidéo', couleur: '#7fb8ff' }, autre: { nom: 'Autre', couleur: '#d5d3f3' },
};
export const GENRES = { distance: 'Distance', surface: 'Surface', angle: 'Angle', cable: 'Câble' };
export const UNITES = { m: 'Mètres', cm: 'Centimètres', mm: 'Millimètres' };
const d2 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const segments = (p, ferme = false) => (p.length < 2 ? [] : [...p.slice(1).map((q, i) => d2(p[i], q)), ...(ferme && p.length > 2 ? [d2(p.at(-1), p[0])] : [])]);
export const longueur = (p, ferme) => segments(p, ferme).reduce((t, x) => t + x, 0);
export const directe = (p) => (p.length < 2 ? 0 : d2(p[0], p.at(-1)));
export const aire = (p) => Math.abs(p.reduce((t, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return t + x * b - a * y; }, 0)) / 2;
// Angle au deuxième point, entre 0 et 180 degrés
export function angle([a, b, c]) {
  if (!c || !d2(a, b) || !d2(b, c)) return null;
  const v = Math.abs(((Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(c[1] - b[1], c[0] - b[0])) * 180) / Math.PI);
  return v > 180 ? 360 - v : v;
}
const nb = (v, max = 1e4) => Math.min(max, Math.max(0, Number.isFinite(+v) ? +v : 0));
// Câble à prévoir : le parcours, les montées et descentes, puis la marge
export function cable(t) {
  const horizontal = longueur(t.points), vertical = nb(t.vertical, 500), parcours = horizontal + vertical, marge = nb(t.marge, 200);
  return { direct: directe(t.points), horizontal, vertical, parcours, marge, total: parcours * (1 + marge / 100) };
}
// Une longueur à commander s'arrondit toujours vers le haut
export const aPrevoir = (t) => Math.ceil(cable(t).total * 10 - 1e-6) / 10;
export function totaux(traces) {
  const m = new Map();
  for (const t of traces) { if (t.genre !== 'cable') continue; const k = nomCable(t), x = m.get(k) || { nom: k, type: t.type, n: 0, total: 0 }; x.n++; x.total += aPrevoir(t); m.set(k, x); }
  return [...m.values()].map((x) => ({ ...x, total: Math.round(x.total * 10) / 10 }));
}
export const nomCable = (t) => (t.type === 'autre' && t.autre?.trim()) || (CABLES[t.type] || CABLES.autre).nom;
// Le plan est juste à 50 cm près : on n'affiche jamais plus fin que 10 cm, quelle que soit l'unité
export function ecrire(m, u = 'm') {
  const v = Math.round(m * 10) / 10;
  return u === 'mm' ? `${Math.round(v * 1000).toLocaleString('fr-FR')} mm` : u === 'cm' ? `${Math.round(v * 100).toLocaleString('fr-FR')} cm` : `${v.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
}
export const ecrireAire = (a) => `${a.toLocaleString('fr-FR', { maximumFractionDigits: a < 20 ? 1 : 0 })} m²`;
export function resultat(t, u) {
  const p = t.points;
  if (t.genre === 'surface') return p.length > 2 ? ecrireAire(aire(p)) : '';
  if (t.genre === 'angle') { const a = angle(p); return a === null ? '' : `${Math.round(a)}°`; }
  if (p.length < 2) return '';
  return ecrire(t.genre === 'cable' ? aPrevoir(t) : longueur(p), u);
}

/* ---------- accrochage ---------- */
export const coins = (e) => { const a = ((e.r || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const x = (i * e.w) / 2, y = (j * e.h) / 2; return [e.x + x * c - y * s, e.y + x * s + y * c]; }); };
export function reperes(lieu, traces = []) {
  const boites = [...['sas', 'hall', 'annexe', 'terrain1', 'terrain2'].map((k) => lieu[k]), ...(lieu.batiments || [])], points = [{ p: [0, 0], nom: 'Centre de la piste' }], lignes = [];
  for (const e of boites) coins(e).forEach((c, i, l) => { const q = l[(i + 1) % 4]; points.push({ p: c, nom: `Angle, ${e.nom}` }, { p: [(c[0] + q[0]) / 2, (c[1] + q[1]) / 2], nom: `Milieu, ${e.nom}` }); lignes.push({ a: c, b: q, nom: `Bord, ${e.nom}` }); });
  const h = lieu.hall, r = ((h.r || 0) * Math.PI) / 180;
  for (const [x, y] of MATS) { const X = x * h.w, Y = y * h.h; points.push({ p: [h.x + X * Math.cos(r) - Y * Math.sin(r), h.y + X * Math.sin(r) + Y * Math.cos(r)], nom: 'Mât du hall' }); }
  for (const t of traces) for (const p of t.points) points.push({ p, nom: t.titre || GENRES[t.genre] });
  return { points, lignes, cercles: [{ r: 6.5, nom: 'Bord de piste' }, { r: TOILE - lieu.coursives.largeur, nom: 'Dos des balcons' }, { r: TOILE, nom: 'Toile du chapiteau' }] };
}
// Ramène un point sur le repère le plus proche, dans la limite de « seuil » mètres : d'abord les angles, ensuite les bords
export function accrocher(p, r, seuil) {
  let mieux = null;
  const essai = (q, nom) => { const d = d2(p, q); if (d <= seuil && (!mieux || d < mieux.d)) mieux = { p: q, nom, d }; };
  for (const x of r.points) essai(x.p, x.nom);
  if (mieux) return mieux;
  for (const { a, b, nom } of r.lignes) { const l = d2(a, b) ** 2 || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)); essai([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], nom); }
  const d = Math.hypot(...p);
  if (d > 0.01) for (const { r: R, nom } of r.cercles) essai([(p[0] * R) / d, (p[1] * R) / d], nom);
  return mieux;
}
// Avec la touche Maj : le trait suit une direction multiple de 45 degrés
export function droit(a, p) { const d = d2(a, p), t = (Math.round(Math.atan2(p[1] - a[1], p[0] - a[0]) / (Math.PI / 4)) * Math.PI) / 4; return [a[0] + Math.cos(t) * d, a[1] + Math.sin(t) * d]; }
// Pas de la grille et longueur de l'échelle, selon la taille d'un mètre à l'écran
export const pasGrille = (pxParMetre) => [0.5, 1, 5, 10, 50].find((k) => k * pxParMetre >= 13) || 50;
export const pasEchelle = (pxParMetre, max = 130) => [50, 20, 10, 5, 2, 1, 0.5].find((k) => k * pxParMetre <= max) || 0.5;
export const enMetres = (x, y) => [x / metre(), y / metre()];
// Fiche relue de la base : on ne garde que ce qui est plausible
export const lireTrace = (t) => ({ ...t, genre: GENRES[t.genre] ? t.genre : 'distance', points: (Array.isArray(t.points) ? t.points : []).filter((p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 500)).slice(0, 200) });
