// Aménagement libre du chapiteau pour un événement. Dimensions en mètres, piste au centre.
// Mesures données par le cirque : piste de 13 m, chapiteau de 32 m de diamètre.
import LZ from 'lz-string';

export const PISTE_UNITES = 93; // rayon de la piste sur le plan
export const metre = () => PISTE_UNITES / 6.5;
// La toile est à 16 m du centre. Les coursives sont dedans, entre le dos des balcons et la toile.
export const TOILE = 16;
export const BORD = TOILE * metre();
// Le plan de spectacle écarte les rangs pour qu'on touche facilement les places. Ici, tout est ramené à l'échelle
// réelle : [rayon sur le plan de spectacle, mètres], pour des coursives de 2 m. Les profondeurs restent à vérifier sur place.
const PALIERS = [[93, 6.5], [108, 6.8], [139, 8.5], [145, 8.7], [294, 12.75], [302, 12.85], [333, 14]];
const entre = (pal, r) => { const i = Math.min(pal.length - 1, Math.max(1, pal.findIndex(([a]) => r <= a) < 0 ? pal.length - 1 : pal.findIndex(([a]) => r <= a))), [a, x] = pal[i - 1], [b, y] = pal[i]; return r <= pal[0][0] ? pal[0][1] : x + ((r - a) * (y - x)) / (b - a); };
// Des coursives plus larges resserrent les gradins : la piste et la toile ne bougent pas
export const echelle = (r, coursive = 2) => (6.5 + ((entre(PALIERS, r) - 6.5) * (TOILE - coursive - 6.5)) / 7.5) * metre();
export const OBJETS = {
  ronde: { nom: 'Table ronde', w: 1.8, h: 1.8, places: 8, rond: true, table: true, couleur: '#fff3dc' },
  rect: { nom: 'Table rectangulaire', w: 2, h: 0.8, places: 6, table: true, couleur: '#fff3dc' },
  mange: { nom: 'Mange-debout', w: 0.7, h: 0.7, places: 0, rond: true, couleur: '#fff3dc' },
  chaise: { nom: 'Chaise', w: 0.5, h: 0.5, places: 1, couleur: '#e2414f' },
  scene: { nom: 'Scène', w: 6, h: 3, places: 0, couleur: '#8a5a2b' },
  danse: { nom: 'Piste de danse', w: 6, h: 6, places: 0, couleur: '#7f6ad8' },
  dj: { nom: 'Table DJ', w: 2, h: 0.8, places: 0, couleur: '#4aa3c7' },
  av: { nom: 'Table audiovisuelle', w: 2, h: 0.8, places: 0, couleur: '#7fb8ff', muet: true },
  regie: { nom: 'Régie', w: 2.5, h: 1.2, places: 0, couleur: '#4aa3c7' },
  ecran: { nom: 'Écran', w: 4, h: 0.3, places: 0, couleur: '#dfe8ff' },
  enceinte: { nom: 'Enceinte', w: 0.6, h: 0.6, places: 0, couleur: '#333a55' },
  buffet: { nom: 'Buffet', w: 4, h: 0.8, places: 0, couleur: '#8fd694' },
  bar: { nom: 'Bar', w: 3, h: 1, places: 0, couleur: '#8fd694' },
  passage: { nom: 'Zone de circulation', w: 1.6, h: 6, places: 0, couleur: '#3c5', zone: true },
  secours: { nom: 'Sortie de secours', w: 1.6, h: 0.5, places: 0, couleur: '#2fbf71' },
  traiteur: { nom: 'Table traiteur', w: 2, h: 0.8, places: 0, couleur: '#8fd694', muet: true },
  vestiaire: { nom: 'Vestiaire', w: 3, h: 0.6, places: 0, couleur: '#f29ac0' },
  tvest: { nom: 'Table du vestiaire', w: 1.6, h: 0.7, places: 0, couleur: '#f29ac0' },
  tente: { nom: 'Tente ou barnum', w: 5, h: 5, places: 0, couleur: '#cfe3ff', zone: true },
  banc: { nom: 'Banc', w: 2, h: 0.4, places: 4, couleur: '#e2414f' },
  roulotte: { nom: 'Roulotte', w: 6, h: 2.5, places: 0, couleur: '#d98a5b' },
  manege: { nom: 'Manège', w: 4, h: 4, places: 0, rond: true, couleur: '#f0b84f' },
  caisse: { nom: 'Caisse', w: 3, h: 2, places: 0, couleur: '#f7a8d8' },
  meuble: { nom: 'Meuble ou stand', w: 2, h: 0.8, places: 0, couleur: '#c9a27a' },
  canape: { nom: 'Canapé', w: 2, h: 0.9, places: 0, couleur: '#b06ad8' },
  fauteuil: { nom: 'Fauteuil', w: 0.9, h: 0.9, places: 0, couleur: '#b06ad8' },
  tapis: { nom: 'Tapis d’entrée', w: 3, h: 2, places: 0, couleur: '#a3122b', zone: true },
  cordon: { nom: 'Poteaux et cordon', w: 3, h: 0.2, places: 0, couleur: '#ecb84f', muet: true },
  barriere: { nom: 'Barrière', w: 2, h: 0.2, places: 0, couleur: '#9aa3b5', muet: true },
  rideau: { nom: 'Rideau', w: 3, h: 0.2, places: 0, couleur: '#a3122b', muet: true },
  autre: { nom: 'Autre objet', w: 1, h: 1, places: 0, couleur: '#b7a6e8' },
};
let n = 0;
export const objet = (t, x, y, extra = {}) => ({ id: `o${Date.now().toString(36)}${(n++).toString(36)}`, t, x, y, w: OBJETS[t].w, h: OBJETS[t].h, r: 0, places: OBJETS[t].places, nom: '', groupe: '', ...extra });
// Espaces autour du chapiteau, en mètres depuis le centre de la piste (x vers la droite, y vers la face ; le nord est en haut).
// r : orientation en degrés, dans le sens des aiguilles d'une montre. Relevés sur la photo aérienne de l'IGN du 22 août 2024,
// calée sur le chapiteau de 32 m : environ 50 cm d'écart possible. Le hall et le SAS sont dans l'axe de l'entrée. Le SAS relie la toile au hall. Les coursives, sous la toile, restent à mesurer.
export const LIEU = {
  coursives: { nom: 'Coursives', largeur: 2, precision: 'inconnu' },
  sas: { nom: 'SAS d’entrée', x: 0, y: 17.75, w: 4, h: 3.5, r: 0 },
  hall: { nom: 'Hall d’accueil', x: 0, y: 26.3, w: 27.5, h: 13.5, r: 0 },
  annexe: { nom: 'Structure annexe', x: -31.9, y: 5.9, w: 10, h: 20, r: -14.5 },
  terrain1: { nom: 'Petit terrain extérieur', x: 32.2, y: -2.1, w: 15, h: 10, r: 27, dehors: true },
  terrain2: { nom: 'Grand terrain extérieur', x: 22, y: 11.6, w: 10.5, h: 15, r: 20, dehors: true },
};
// Tailles utilisées jusqu'au 30 décembre 2026, tirées d'un dessin sans échelle : elles servent seulement à convertir les anciens plans
export const ANCIEN = {
  coursives: { largeur: 6 }, sas: { x: 0, y: 28.2, w: 12, h: 13, r: 0 }, hall: { x: 0.5, y: 52, w: 68, h: 34.5, r: 0 }, annexe: { x: -48, y: 21, w: 20, h: 39.5, r: 0 },
  terrain1: { x: 53.5, y: -22.5, w: 36, h: 10, r: 0 }, terrain2: { x: 56.5, y: 4.5, w: 28.5, h: 33, r: 0 },
};
// Repères du site : dessinés pour se situer, on n'y installe rien. Bureau, toilettes et auvent : capture Google Maps plus récente.
// L'auvent abrite le public qui attend devant les toilettes : on passe dessous.
export const ABORDS = {
  batiments: [
    { cle: 'ecurie', nom: 'Écurie', x: 28.6, y: 25, w: 10.5, h: 35, r: 20 }, { cle: 'toilettes', nom: 'Toilettes', x: 20.9, y: 25.7, w: 2.4, h: 8.3, r: 19 },
    { cle: 'auvent', nom: 'Auvent', x: 18.7, y: 24.9, w: 1.9, h: 6.9, r: 19, auvent: true }, { cle: 'bureau', nom: 'Bureau', x: 18, y: 33.9, w: 2.3, h: 8, r: 20 },
  ],
  barrieres: [[[-19.2, 9.7], [-18.5, 29.7], [-15, 34.4], [-5.5, 39.4]], [[-9.9, 35.2], [8.8, 35.2]]],
  secours: [36.5, 8],
};
const tourner = (x, y, r) => { const a = ((r || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const angle = (r) => Math.round((((r % 360) + 360) % 360) * 10) / 10;
// Autour des coursives : cloisons, rideaux et accès, en degrés (0 = droite, 90 = face)
export const COURSIVES = {
  cloisons: [225, 315], rideaux: [140, 101, 79, 40],
  // Gauche et droite sont symétriques : chaque passage est à la même distance de sa cloison ou de son rideau
  acces: [[216.5, 'Accès traiteurs'], [270, 'Sorties artistes (personnel)'], [323.5, 'Sortie (personnel)'], [131.5, 'Passage annexe'], [48.5, 'Toilettes,', 'sortie de', 'secours']],
};
// Mâts du hall, en part de sa longueur et de sa largeur depuis son centre
export const MATS = [[-0.265, -0.026], [0.225, -0.048]];

export const ESPACES = { chapiteau: 'Chapiteau', ...Object.fromEntries(Object.entries(LIEU).map(([k, e]) => [k, e.nom])), abords: 'Repères du site' };
const borne = (v, a, b, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d);
// Ce que vaut une dimension. On n'affiche jamais une précision que l'on n'a pas.
export const PRECISIONS = { inconnu: 'À mesurer', estime: 'Estimé', mesure: 'Mesuré', confirme: 'Confirmé' };
// Bâtiments du site, avec leurs corrections. Même fiche « place » que les espaces : les deux éditeurs voient le même site.
export const lireBatiments = (d) => ABORDS.batiments.map((b) => { const x = d?.[b.cle] || {}; return { ...b, x: borne(x.x, -100, 100, b.x), y: borne(x.y, -100, 100, b.y), w: borne(x.w, 0.5, 80, b.w), h: borne(x.h, 0.5, 80, b.h), r: borne(x.r, -180, 180, b.r), precision: PRECISIONS[x.precision] ? x.precision : 'estime' }; });
export const lirePlace = (d) => ({ ...lireLieu(d), batiments: lireBatiments(d) });
export const lireLieu = (d, base = LIEU) => Object.fromEntries(Object.entries(base).map(([k, e]) => { const x = d?.[k] || {}, precision = PRECISIONS[x.precision] ? x.precision : e.precision || 'estime'; return [k, k === 'coursives' ? { ...e, precision, largeur: borne(x.largeur, 1, 3, e.largeur) } : { ...e, precision, x: borne(x.x, -100, 100, e.x), y: borne(x.y, -100, 100, e.y), w: borne(x.w, 2, 80, e.w), h: borne(x.h, 2, 80, e.h), r: borne(x.r, -180, 180, e.r) }]; }));
export const espacesDe = (plan) => plan.espaces || ['chapiteau'];
const dansEspace = (o, e) => { const [x, y] = tourner(o.x - e.x, o.y - e.y, -e.r); return Math.abs(x) <= e.w / 2 && Math.abs(y) <= e.h / 2; };
// Dans quel espace se trouve un objet
export function espaceDe(o, lieu) {
  for (const k of Object.keys(LIEU)) if (k !== 'coursives' && dansEspace(o, lieu[k])) return k;
  const r = Math.hypot(o.x, o.y);
  return r <= TOILE - lieu.coursives.largeur ? 'chapiteau' : r <= TOILE ? 'coursives' : null;
}
export const visibles = (plan, lieu) => plan.objets.filter((o) => { const e = espaceDe(o, lieu); return !e || espacesDe(plan).includes(e); });
// Cadre à montrer, en unités du plan
export function cadre(cles, lieu) {
  const u = metre(), b = [Infinity, Infinity, -Infinity, -Infinity];
  const inclure = (x0, y0, x1, y1) => { b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1); };
  for (const k of cles.length ? cles : ['chapiteau']) {
    if (k === 'abords') inclure(-40, -19.5, 43, 44);
    else if (k === 'chapiteau' || k === 'coursives') { const r = k === 'chapiteau' ? TOILE : TOILE + 3.5; inclure(-r, -r, r, r); } else { const e = lieu[k], c = Math.abs(tourner(1, 0, e.r)[0]), t = Math.abs(tourner(1, 0, e.r)[1]), w = (e.w * c + e.h * t) / 2, h = (e.w * t + e.h * c) / 2; inclure(e.x - w, e.y - h, e.x + w, e.y + h); }
  }
  const x = (b[0] - 1.2) * u, y = (b[1] - 1.2) * u, w = (b[2] - b[0] + 2.4) * u, h = (b[3] - b[1] + 2.4) * u;
  return { x, y, w, h };
}
// Coursive traiteurs, à gauche, entre l'accès traiteurs et le passage de l'annexe. Le nombre de tables se règle ;
// celles que l'on a déplacées à la main restent où elles sont.
const DEGRES_TRAITEUR = [176, 184.5, 167.5, 193, 159, 201.5, 150.5, 210];
export const MAX_TRAITEURS = DEGRES_TRAITEUR.length;
const surCoursive = (lieu, t, deg, extra) => { const r = TOILE - lieu.coursives.largeur / 2, a = (deg * Math.PI) / 180; return objet(t, +(Math.cos(a) * r).toFixed(2), +(Math.sin(a) * r).toFixed(2), extra); };
export const traiteurs = (plan, lieu) => plan.objets.filter((o) => o.t === 'traiteur' && o.x < 0 && espaceDe(o, lieu) === 'coursives');
export function reglerTraiteurs(plan, lieu, n) {
  const vise = Math.min(MAX_TRAITEURS, Math.max(0, Math.floor(+n) || 0)), la = traiteurs(plan, lieu);
  if (la.length >= vise) { const oter = new Set(la.slice(vise).map((o) => o.id)); return { ...plan, objets: plan.objets.filter((o) => !oter.has(o.id)) }; }
  const objets = [...plan.objets];
  for (let i = la.length; i < vise; i++) {
    const places = DEGRES_TRAITEUR.map((d) => surCoursive(lieu, 'traiteur', d, { r: Math.round((d + 90) % 180) }));
    objets.push(places.find((p) => objets.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 2.1)) || places[i]);
  }
  return { ...plan, objets };
}
// Coursive vestiaires, à droite : une seule table, en travers du passage, pour accueillir
export const tableVestiaire = (lieu) => surCoursive(lieu, 'tvest', 30, { r: 30, nom: 'Accueil vestiaire' });
// Mobilier habituel du hall, relevé sur le plan du cirque. Tout suit la taille réglée pour le hall.
export function hallHabituel(lieu) {
  const kx = lieu.hall.w / 983, ky = lieu.hall.h / 496, X = (x) => +(lieu.hall.x + (x - 1019.5) * kx).toFixed(2), Y = (y) => +(lieu.hall.y + (y - 1153) * ky).toFixed(2);
  const boite = (t, x0, y0, x1, y1, nom = '') => objet(t, X((x0 + x1) / 2), Y((y0 + y1) / 2), { w: +((x1 - x0) * kx).toFixed(2), h: +((y1 - y0) * ky).toFixed(2), nom });
  const cordon = (...p) => p.slice(1).map(([x, y], i) => { const [a, b] = p[i], dx = (x - a) * kx, dy = (y - b) * ky; return objet('cordon', X((a + x) / 2), Y((b + y) / 2), { w: +Math.hypot(dx, dy).toFixed(2), r: Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 180) }); });
  return [
    boite('meuble', 538, 982, 566, 1266, 'Orgue, régie son'), boite('scene', 576, 934, 619, 1022, 'Petite scène'), boite('roulotte', 632, 919, 746, 981, 'Petite roulotte'), boite('meuble', 657, 989, 723, 1019, 'Malle jonglage'),
    boite('manege', 765, 915, 864, 1017), boite('meuble', 864, 916, 913, 1014, 'Contrôle manège'), boite('bar', 1112, 917, 1344, 1020, 'Point de vente F&B'), boite('fauteuil', 1364, 934, 1397, 966), boite('fauteuil', 1407, 932, 1440, 963),
    boite('canape', 1450, 949, 1481, 1037), boite('canape', 1342, 1135, 1443, 1161), boite('bar', 1457, 1050, 1499, 1150, 'Bar'), boite('caisse', 1404, 1167, 1501, 1347), boite('roulotte', 555, 1271, 765, 1356, 'Grande roulotte'), boite('tapis', 892, 1322, 1054, 1375),
    ...[[1403, 998], [1370, 1040], [1414, 1078], [1371, 1096]].map(([x, y]) => boite('mange', x - 10, y - 10, x + 10, y + 10)),
    ...cordon([1317, 1028], [1289, 1090], [1302, 1148], [1321, 1175], [1395, 1176]), ...cordon([849, 1382], [852, 1303], [1278, 1307], [1282, 1382]),
  ].map((o) => { if (!lieu.hall.r) return o; const [x, y] = tourner(o.x - lieu.hall.x, o.y - lieu.hall.y, lieu.hall.r); return { ...o, x: +(lieu.hall.x + x).toFixed(2), y: +(lieu.hall.y + y).toFixed(2), r: angle(o.r + lieu.hall.r) }; });
}
export const LOGES_PONT = ['loge-6', 'loge-7'];
// Un plan enregistré porte la référence des dimensions avec lesquelles il a été dessiné
export const REF = 4; // 2 : coursives dessinées à tort autour de la toile ; 3 : hall et SAS 50 cm trop à droite
// Ancien plan dont des objets sont posés hors du chapiteau : leur place dépendait des mauvaises dimensions
const ouAvant = (o, a) => { const k = Object.keys(LIEU).find((q) => q !== 'coursives' && dansEspace(o, a[q])), r = Math.hypot(o.x, o.y); return k || (r <= 16 ? 'chapiteau' : r <= 16 + a.coursives.largeur ? 'coursives' : null); };
export const aConvertir = (plan, ancien) => !plan.ref && plan.objets.some((o) => { const k = ouAvant(o, ancien); return k && k !== 'chapiteau'; });
const AXE = { sas: 0.4, hall: 0.5 };
// Rayons d'avant, en mètres, et leur équivalent sur le plan de spectacle
const AVANT = [[6.5, 93], [7.06, 108], [9.02, 139], [9.23, 145], [14.05, 294], [14.33, 302], [16, 333]];
// Chaque objet garde sa place relative dans son espace, et sa taille réelle. Seul le mobilier habituel du hall, agrandi avec lui, reprend la bonne taille.
export function convertir(plan, ancien, lieu) {
  if (plan.ref === REF) return plan;
  if (plan.ref === 3) return { ...plan, ref: REF, objets: plan.objets.map((o) => { const k = Object.keys(AXE).find((q) => dansEspace(o, { ...lieu[q], x: lieu[q].x + AXE[q] })); return k ? { ...o, x: +(o.x - AXE[k]).toFixed(2) } : o; }) };
  const w = lieu.coursives.largeur, pal = AVANT.map(([m, u]) => [m, echelle(u, w) / metre()]), rayon = (o, n, r = Math.hypot(o.x, o.y)) => ({ ...o, x: +((o.x * n) / r).toFixed(2), y: +((o.y * n) / r).toFixed(2) });
  const avant = hallHabituel(ancien), apres = hallHabituel(lieu), pres = (a, b) => Math.abs(a - b) < 0.03;
  return { ...plan, ref: REF, objets: plan.objets.map((o) => {
    const k = ouAvant(o, ancien), d = Math.hypot(o.x, o.y);
    if (!k) return o;
    if (k === 'chapiteau') return d <= 6.5 ? o : rayon(o, entre(pal, d));
    if (k === 'coursives') return rayon(o, TOILE - w + ((d - 16) * w) / ancien.coursives.largeur);
    const a = ancien[k], n = lieu[k], [u, v] = tourner(o.x - a.x, o.y - a.y, -a.r), [x, y] = tourner((u / a.w) * n.w, (v / a.h) * n.h, n.r), i = k === 'hall' ? avant.findIndex((q) => q.t === o.t && pres(q.w, o.w) && pres(q.h, o.h)) : -1;
    return { ...o, x: +(n.x + x).toFixed(2), y: +(n.y + y).toFixed(2), r: angle(o.r + n.r - a.r), ...(i >= 0 ? { w: apres[i].w, h: apres[i].h } : {}) };
  }) };
}
// Plan enregistré, prêt à l'emploi. ancien : les réglages d'espaces d'avant la correction ; lieu : ceux d'aujourd'hui
export const lirePlan = (brut, ancien, lieu) => { const p = nettoyer({ ...planVide(), ref: 0, ...brut }); return convertir(p, p.ref === 2 ? { ...lieu, coursives: { largeur: 3.5 }, sas: { ...lieu.sas, x: lieu.sas.x + AXE.sas }, hall: { ...lieu.hall, x: lieu.hall.x + AXE.hall } } : ancien, lieu); };
// Orientation d'un objet ajouté dans un espace : parallèle à ses côtés
export const orientation = (o, lieu) => { const k = espaceDe(o, lieu); return angle(lieu[k]?.r || 0); };
// Ce plan peut venir d'un client : on ne garde que ce qu'on connaît, avec des valeurs plausibles
export function nettoyer(p) {
  const x = p && typeof p === 'object' ? p : {}, txt = (s) => String(s ?? '').slice(0, 60);
  const zones = Object.fromEntries(Object.entries(x.zones || {}).slice(0, 80).filter(([k, v]) => /^[a-z0-9_-]{1,30}$/i.test(k) && (v === 'sieges' || v === 'tables' || v === 'retire' || (Array.isArray(v) && v.every((r) => RANGS_TABLE.includes(r))) || (v && typeof v === 'object' && listeRangs(v.t, RANGS_TABLE) && listeRangs(v.b, RANGS_GRADIN)))));
  const objets = (Array.isArray(x.objets) ? x.objets : []).slice(0, 600).filter((o) => o && Object.hasOwn(OBJETS, o.t)).map((o, i) => ({ id: /^[a-z0-9]{1,24}$/i.test(o.id) ? o.id : `c${i}`, t: o.t, x: borne(o.x, -150, 150, 0), y: borne(o.y, -150, 150, 0), w: borne(o.w, 0.1, 60, 1), h: borne(o.h, 0.1, 60, 1), r: borne(o.r, 0, 360, 0), places: Math.round(borne(o.places, 0, 40, 0)), nom: txt(o.nom), groupe: txt(o.groupe) }));
  return { ref: [2, 3, REF].includes(x.ref) ? x.ref : 0, loge: Math.round(borne(x.loge, 0, 12, 6)), zones, objets, espaces: Array.isArray(x.espaces) ? x.espaces.filter((k) => Object.hasOwn(ESPACES, k)) : ['chapiteau'], pont: x.pont ? { largeur: borne(x.pont.largeur, 0.8, 4, 2) } : null };
}
const listeRangs = (l, permis) => Array.isArray(l) && l.length <= 6 && l.every((r) => permis.includes(r));
// Tout l'arrière est condamné pendant le spectacle ARBRE, et sans doute les suivants : gradins, loges 0 et balcons au-dessus
export const ARRIERE = ['arriere_gauche', 'arriere_droit', 'loge-0g', 'loge-0d', ...['14', '15', '16'].flatMap((n) => [`balcon-${n}G`, `balcon-${n}D`])];
// Pour un événement, aucun balcon n'accueille de public, sauf si on les ouvre
const BALCONS = Array.from({ length: 13 }, (_, i) => [`balcon-${i + 1}G`, `balcon-${i + 1}D`]).flat();
export const RETIRES = [...ARRIERE, ...BALCONS];
export const BALCON_DJ = ['balcon-1G'], BALCONS_AV = ['balcon-1D', 'balcon-2D', 'balcon-3D'];
export const balconsOuverts = (plan) => BALCONS.some((id) => plan.zones[id] !== 'retire');
const occupes = (plan) => [...(surBalcon(plan, 'dj').length ? BALCON_DJ : []), ...(surBalcon(plan, 'av').length ? BALCONS_AV : [])];
// Ouvre ou ferme au public tous les balcons, sauf ceux de l'arrière et ceux qui portent du matériel
export const ouvrirBalcons = (plan, oui) => { const pris = occupes(plan); return { ...plan, zones: { ...plan.zones, ...Object.fromEntries(BALCONS.map((id) => [id, oui && !pris.includes(id) ? 'sieges' : 'retire'])) } }; };
export const surBalcon = (plan, t) => plan.objets.filter((o) => { const r = Math.hypot(o.x, o.y); return o.t === t && r > 11.5 && r < 14.9; });
// Pose (ou retire) une table au milieu de chaque balcon indiqué, face à la piste
export function equiperBalcons(venue, plan, t, ids, oui, nom = '', coursive = 2) {
  const la = new Set(surBalcon(plan, t).map((o) => o.id)), objets = plan.objets.filter((o) => !la.has(o.id));
  if (!oui) return { ...plan, objets };
  const tables = ids.map((id, i) => { const s = venue.sectors.find((x) => x.id === id), d = (s.a0 + s.a1) / 2, a = (d * Math.PI) / 180, r = echelle((s.r0 + s.r1) / 2, coursive) / metre(); return objet(t, +(Math.cos(a) * r).toFixed(2), +(Math.sin(a) * r).toFixed(2), { r: (((Math.round(d) + 90) % 180) + 180) % 180, nom: i === ids.length >> 1 ? nom : '' }); });
  return { ...plan, objets: [...objets, ...tables], zones: { ...plan.zones, ...Object.fromEntries(ids.map((id) => [id, 'retire'])) } };
}
export const planVide = () => ({ ref: REF, espaces: ['chapiteau'], pont: null, loge: 6, zones: Object.fromEntries(RETIRES.map((id) => [id, 'retire'])), objets: [] });
// Ce que devient une loge ou un balcon
export const ETATS_ZONE = { sieges: 'Sièges', tables: 'Tables', retire: 'Retiré' };
// Un gradin a un état de plus : les tables restent, les chaises laissent place à des barres verticales
// plantées dans les trous des baquets, pour que le public ne trébuche pas sur les embases.
export const ETATS_GRADIN = { sieges: 'Chaises', tables: 'Tables et chaises', barres: 'Barres uniquement', retire: 'Retiré' };
export const RANGS_GRADIN = [1, 2, 3, 4, 5, 6];

// Rangs où l'on peut poser une table nappée. Les convives s'assoient au rang de derrière, face à la piste.
export const RANGS_TABLE = [1, 3, 5];
export const estGradin = (s) => s.cat === 'face' || s.cat === 'cote';
export const enTables = (s) => (estGradin(s) ? RANGS_TABLE : 'tables');
// État d'un gradin : 'sieges', 'retire', [rangs en tables] ou { t: rangs en tables, b: rangs en barres }
export const rangsTable = (etat) => (Array.isArray(etat) ? etat : etat === 'tables' ? RANGS_TABLE : etat?.t || []);
export const rangsBarres = (etat) => (etat && typeof etat === 'object' && !Array.isArray(etat) ? etat.b.filter((r) => !etat.t.includes(r)) : []);
export const etatDe = (etat) => (etat && typeof etat === 'object' ? (rangsBarres(etat).length ? 'barres' : rangsTable(etat).length ? 'tables' : 'sieges') : etat || 'sieges');
export const etatChoisi = (s, k) => (k === 'tables' ? enTables(s) : k === 'barres' ? { t: [], b: RANGS_GRADIN.slice(0, s.rows.length) } : k);
// Le choix rapide qui correspond à la zone ; null quand elle a été réglée rang par rang
export const choixRapide = (s, etat) => { const e = etatDe(etat); return !estGradin(s) || e === 'retire' || e === 'sieges' ? e : [...rangsTable(etat)].join() === RANGS_TABLE.join() && !rangsBarres(etat).length ? 'tables' : rangsBarres(etat).length === s.rows.length ? 'barres' : null; };
// Change un seul rang : 'chaises', 'table' ou 'barres'
export function poserRang(etat, r, quoi) {
  const t = rangsTable(etat).filter((x) => x !== r), b = rangsBarres(etat).filter((x) => x !== r);
  if (quoi === 'table') t.push(r); if (quoi === 'barres') b.push(r);
  const tri = (l) => l.sort((x, y) => x - y);
  return b.length ? { t: tri(t), b: tri(b) } : t.length ? tri(t) : 'sieges';
}
export const etatRang = (etat, r) => (rangsTable(etat).includes(r) ? 'table' : rangsBarres(etat).includes(r) ? 'barres' : 'chaises');

export function detailZone(s, etat, plan) {
  const e = etatDe(etat);
  if (e === 'retire') return { couverts: 0, sieges: 0 };
  if (e === 'sieges') return { couverts: 0, sieges: s.seats.length };
  if (s.cat === 'loge') return { couverts: plan.loge, sieges: 0 };
  const t = s.cat === 'balcon' ? [1] : rangsTable(etat), b = s.cat === 'balcon' ? [] : rangsBarres(etat);
  let couverts = 0, sieges = 0;
  s.rows.forEach((k, i) => { const r = i + 1; if (t.includes(r) || b.includes(r)) return; if (t.includes(r - 1)) couverts += k; else sieges += k; });
  return { couverts, sieges };
}
// Une phrase par façon d'installer, pour le document remis au client
export function resumeSalle(venue, plan, lettres) {
  const m = new Map(), l = (r) => r.map((x) => lettres[x - 1]).join(', ');
  for (const s of venue.sectors) {
    if (plan.pont && LOGES_PONT.includes(s.id)) continue;
    const z = plan.zones[s.id], e = etatDe(z), type = { loge: 'Loges', balcon: 'Balcons' }[s.cat] || 'Gradins', t = rangsTable(z), b = rangsBarres(z);
    const quoi = e === 'retire' ? (s.cat === 'loge' ? 'retirées' : 'retirés') : e === 'sieges' ? 'chaises' : s.cat === 'loge' ? `une table de ${plan.loge} par loge` : s.cat === 'balcon' ? 'tables' : [t.length && `tables aux rangs ${l(t)}`, b.length && `barres à la place des chaises aux rangs ${l(b)}`, t.length + b.length < 6 && 'chaises aux autres rangs'].filter(Boolean).join(', ');
    const k = `${type}|${quoi}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(s.code || s.short || s.label);
  }
  return [...m].map(([k, ou]) => { const [type, quoi] = k.split('|'); return { type, quoi, ou: ou.sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })) }; });
}
export const capaciteZone = (s, etat, plan) => { const d = detailZone(s, etat, plan); return d.couverts + d.sieges; };
export const capacite = (venue, plan, lieu = LIEU) => {
  let couverts = 0, sieges = 0;
  const cats = { loge: 0, face: 0, cote: 0, balcon: 0 };
  if (espacesDe(plan).includes('chapiteau')) {
    for (const s of venue.sectors) {
      if (plan.pont && LOGES_PONT.includes(s.id)) continue;
      const d = detailZone(s, plan.zones[s.id], plan); couverts += d.couverts; sieges += d.sieges; cats[s.cat] += d.couverts + d.sieges;
    }
  }
  const zones = couverts + sieges, objets = visibles(plan, lieu).reduce((t, o) => t + (+o.places || 0), 0);
  return { couverts, sieges, cats, zones, objets, total: zones + objets };
};
export function numeroter(plan) {
  let i = 0;
  const ordre = plan.objets.filter((o) => OBJETS[o.t].table).sort((a, b) => a.y - b.y || a.x - b.x).map((o) => o.id);
  const nums = Object.fromEntries(ordre.map((id) => [id, `Table ${++i}`]));
  return { ...plan, objets: plan.objets.map((o) => (nums[o.id] ? { ...o, nom: nums[o.id] } : o)) };
}
// Les modèles ne règlent que la salle. Scène, écran, bar, buffet… sont amenés par les prestataires : on les ajoute si besoin.
const tout = (venue, f) => ({ ...planVide(), zones: { ...Object.fromEntries(venue.sectors.map((s) => [s.id, f(s)]).filter(([, v]) => v && v !== 'sieges')), ...planVide().zones } });
export const MODELES = {
  'Spectacle classique': () => planVide(),
  'Dîner-spectacle': (v) => tout(v, (s) => (s.cat === 'balcon' ? 'retire' : enTables(s))),
  'Cocktail ou conférence': (v) => tout(v, (s) => (s.cat === 'balcon' ? 'retire' : 'sieges')),
  'Soirée, loges en tables': (v) => tout(v, (s) => (s.cat === 'loge' ? 'tables' : s.cat === 'balcon' ? 'retire' : 'sieges')),
};
export const caler = (v) => Math.round(v * 4) / 4; // grille de 25 cm

/* ---------- plan envoyé au client : tout est dans le lien, en lecture seule ---------- */
// Ni numéro d'événement, ni accès à la base. Les noms de groupes ne partent que si on le demande.
const TYPES_OBJET = Object.keys(OBJETS), arr = (v) => Math.round(v * 100) / 100;
export function plierPlan({ plan, lieu, titre, date, pax, groupes = false }) {
  const l = Object.fromEntries(espacesDe(plan).filter((k) => LIEU[k]).map((k) => [k, k === 'coursives' ? { largeur: lieu[k].largeur } : { x: lieu[k].x, y: lieu[k].y, w: lieu[k].w, h: lieu[k].h, r: lieu[k].r }]));
  const o = visibles(plan, lieu).map((x) => [x.t, arr(x.x), arr(x.y), arr(x.w), arr(x.h), x.r, x.places, x.nom, groupes ? x.groupe : '']);
  return LZ.compressToEncodedURIComponent(JSON.stringify([3, titre || '', date || '', +pax || 0, plan.loge, plan.pont?.largeur || 0, espacesDe(plan), plan.zones, l, o]));
}
export function deplierPlan(texte) {
  try {
    const [v, titre, date, pax, loge, pont, espaces, zones, l, o] = JSON.parse(LZ.decompressFromEncodedURIComponent(texte));
    if (![1, 2, 3].includes(v)) return null;
    // Un lien envoyé avant la correction garde ses propres dimensions ; les repères du site n'y correspondent plus
    const base = v === 1 ? Object.fromEntries(Object.entries(LIEU).map(([k, e]) => [k, { ...e, ...ANCIEN[k] }])) : LIEU, la = v === 1 && Array.isArray(espaces) ? espaces.filter((k) => k !== 'abords') : espaces;
    const place = lireLieu(l, base), recu = nettoyer({ ref: v === 3 ? REF : 0, loge, pont: pont ? { largeur: pont } : null, espaces: la, zones, objets: o.filter((x) => TYPES_OBJET.includes(x[0])).map(([t, x, y, w, h, r, places, nom, groupe], i) => ({ id: `o${i}`, t, x, y, w, h, r, places, nom, groupe })) });
    // Avant la version 3, les coursives étaient dessinées autour de la toile
    const avant = { ...place, coursives: { largeur: +l.coursives?.largeur || (v === 1 ? 6 : 3.5) } }, lieu = v === 3 ? place : { ...place, coursives: LIEU.coursives };
    return { titre: String(titre).slice(0, 120), date: /^\d{4}-\d\d-\d\d$/.test(date) ? date : '', pax: +pax || 0, lieu, plan: convertir(recu, avant, lieu) };
  } catch { return null; }
}
