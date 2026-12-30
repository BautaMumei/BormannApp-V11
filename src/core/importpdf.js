// Lecture des listes de réservation, sans intelligence artificielle ni envoi du fichier à un serveur.
// extraire() ouvre le PDF ; le reste travaille sur des morceaux de texte { t, x, y, w } et se teste sans PDF.
import { SOURCES, addReservations, describeN, editReservation, seatsOf, sum } from './seance.js';
import { contingentDe, poserContingent } from './contingent.js';
import { LINES } from './venue.js';
import { parseList } from './parse.js';
import { classer, normaliser, plat } from './nomenclature.js';

// { lignes, image } ; image : le texte vient d'une photo, d'une capture ou d'un scan, donc à relire
export async function extraire(fichier, avance = () => {}) {
  if (!/pdf$/i.test(fichier.type || fichier.name)) return { lignes: await lireImages([await createImageBitmap(fichier)], avance), image: true };
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdf.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false }).promise;
  const lignes = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const { items } = await page.getTextContent();
    lignes.push(...enLignes(items.filter((i) => i.str?.trim()).map((i) => ({ t: i.str.trim(), x: i.transform[4], y: i.transform[5] - p * 3000, w: i.width }))));
  }
  if (lignes.length > 2) return { lignes, image: false };
  // PDF sans texte : c'est un scan, on lit l'image de chaque page
  const pages = [];
  for (let p = 1; p <= Math.min(doc.numPages, 10); p++) {
    const page = await doc.getPage(p), v = page.getViewport({ scale: 2.5 }), c = document.createElement('canvas');
    c.width = v.width; c.height = v.height;
    await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise;
    pages.push(c);
  }
  return { lignes: await lireImages(pages, avance), image: true };
}
// Lecture d'image avec Tesseract, sur l'appareil. Le programme et le dictionnaire viennent de notre propre site.
// Un tableau quadrillé gêne la lecture : on efface les longs traits et on remet les bandes noires en clair
function sansQuadrillage(c, x, k) {
  const { width: L, height: H } = c, im = x.getImageData(0, 0, L, H), d = im.data, g = new Uint8Array(L * H), trait = new Uint8Array(L * H), bande = new Uint8Array(H);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4];
  for (let y = 0; y < H; y++) { let n = 0; for (let i = y * L; i < (y + 1) * L; i++) if (g[i] < 90) n++; bande[y] = n > L / 2 ? 1 : 0; }
  const suite = (debut, pas, nb, mini) => { let s = 0; for (let i = 0; i <= nb; i++) { if (i < nb && g[debut + i * pas] < 235) s++; else { if (s >= mini) for (let j = i - s; j < i; j++) trait[debut + j * pas] = 1; s = 0; } } };
  for (let y = 0; y < H; y++) suite(y * L, 1, L, L / 12);
  for (let q = 0; q < L; q++) suite(q, L, H, 36 * k);
  for (let i = 0; i < g.length; i++) { const v = bande[Math.floor(i / L)] ? 255 - g[i] : trait[i] ? 255 : g[i]; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  x.putImageData(im, 0, 0);
}
async function lireImages(images, avance) {
  const { createWorker } = await import('tesseract.js'), ici = new URL('ocr', document.baseURI).href;
  let faites = 0;
  const w = await createWorker('fra', 1, { workerPath: `${ici}/worker.min.js`, corePath: ici, langPath: ici, workerBlobURL: false, logger: (m) => m.status === 'recognizing text' && avance((faites + m.progress) / images.length) });
  try {
    await w.setParameters({ tessedit_pageseg_mode: '11' });
    const lignes = [];
    for (const [i, img] of images.entries()) {
      // En gris, et agrandie si la capture est petite
      const k = Math.min(3, Math.max(1, Math.round(2000 / img.width))), c = document.createElement('canvas'), x = (c.width = img.width * k, c.height = img.height * k, c.getContext('2d'));
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.filter = 'grayscale(1)'; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      const lire = async () => {
        const { data } = await w.recognize(c, {}, { blocks: true });
        const mots = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))).map((m) => ({ t: m.text, ...m.bbox, sur: m.confidence }));
        return enLignes(motsEnMorceaux(mots).map((m) => ({ ...m, y: m.y - i * 3000 })));
      };
      let page = await lire();
      // Pas de réservation reconnue mais des catégories : sans doute un tableau de ventes, on relit sans le quadrillage
      if (!interpreter(page).rows.length && (page.filter((l) => /\bcat [1-9]\b/.test(normaliser(texte(l)))).length >= 2 || /etat des ventes/.test(plat(page.map(texte).join(' '))))) {
        sansQuadrillage(c, x, k);
        await w.setParameters({ tessedit_pageseg_mode: '6' });
        const autre = await lire();
        if (lireEtat(autre)) page = [...page.filter((l) => datesDe(plat(texte(l))).length && !autre.some((a) => datesDe(plat(texte(a))).join() === datesDe(plat(texte(l))).join())), ...autre];
        await w.setParameters({ tessedit_pageseg_mode: '11' });
      }
      lignes.push(...page);
      faites++;
    }
    return lignes;
  } finally { await w.terminate(); }
}
export function enLignes(morceaux) {
  const lignes = [];
  for (const m of [...morceaux].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const l = lignes.find((q) => Math.abs(q.y - m.y) < 3);
    if (l) l.m.push(m); else lignes.push({ y: m.y, m: [m] });
  }
  return lignes.map((l) => l.m.sort((a, b) => a.x - b.x));
}

const texte = (l) => l.map((m) => m.t).join(' ');
// Du plus précis au plus général : une liste BilletRéduc cite souvent aussi l'adresse du cirque
const REVENDEURS = [['theatreonline', /theatre ?-?online/], ['ticketnet', /ticket ?-?net\b/], ['billetreduc', /billet ?-?reduc/], ['ticketac', /ticketac/], ['ticketmaster', /ticket ?-?master/], ['fnac', /fnac|france ?-?billet|billetel/], ['site', /cirquebormann|site officiel/]];
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const COLONNES = {
  // Ticketac répète le spectacle et la séance sur chaque ligne : « Nom du spectacle » n'est pas le nom du client
  spectacle: /^(nom (du|de la) (spectacle|manifestation|representation)|spectacle|manifestation|representation|seance|evenement)/, libelle: /^libelle/,
  prenom: /^prenom/, nom: /^(nom\b|noms\b|identite|client|spectateur|titulaire|acheteur|beneficiaire|porteur)/, ref: /^(n[°ºo]$|n[°ºo]?\s*(de\s*|du\s*)?(commande|cde|resa|reservation|dossier|billet)\b|(commande|cde|reservation|ref|reference|dossier|numero|code)\b)/,
  qte: /^(qte|quantite|nb|nbre|nombre|places?\b|billets?\b)/, adultes: /^adulte/, enfants: /^enfant/, cat: /^(categorie|cat\b|zone|placement|emplacement)/, tarif: /^(tarif|type|formule|offre)/, prix: /^(prix( |$)|p\.? ?u\b)/, montant: /^(montant|total|ttc|paye)/, statut: /^(statut|etat)/, date: /^(date|heure|le\b)/, contact: /^(tel|e-?mail|mail|courriel|portable|mobile)/,
};
const BILAN = /^(cumul|grand total|totaux|total|sous[- ]?total|bilan|recapitulatif|synthese|resume|repartition)\b/;
const montant = (s) => { const m = s.replace(/\s/g, '').match(/(\d+)(?:[.,€](\d{1,2}))?/); return m ? +`${m[1]}.${m[2] || 0}` : null; };
const nombre = (s) => (/\d/.test(s || '') ? +s.match(/\d+/)[0] : 0);

function datesDe(p) {
  const out = [];
  for (const m of p.matchAll(new RegExp(`\\b(\\d{1,2})(?:er)? (${MOIS.join('|')}) (20\\d\\d)`, 'g'))) out.push([m[3], MOIS.indexOf(m[2]) + 1, m[1]]);
  for (const m of p.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/g)) out.push([m[3], m[2], m[1]]);
  return out.map((d) => d.map((x) => String(x).padStart(2, '0')).join('-')).filter((d) => !Number.isNaN(+new Date(d)));
}
const heureDe = (p) => { const h = p.match(/\b([01]?\d|2[0-3])\s?[h:]\s?([0-5]\d)?\b(?!\d)/); return h ? `${h[1].padStart(2, '0')}:${h[2] || '00'}` : null; };

const EDITION = /(edit|imprim|gener|extrai|export|commande)\w* (le|du)\b|^paris,? le/;
export function reconnaitre(lignes, fichier = '') {
  const ps = lignes.map((l) => plat(texte(l))), tout = ps.join('\n');
  const trouve = (t) => REVENDEURS.find(([, re]) => re.test(t))?.[0] || null;
  // La date d'édition du document n'est pas celle du spectacle ; une date avec une heure passe devant
  const utiles = ps.filter((p) => datesDe(p).length && !EDITION.test(p));
  const seance = utiles.find((p) => /seance|representation|spectacle/.test(p)) || utiles.find((p) => heureDe(p)) || utiles[0];
  const h = (seance && heureDe(seance)) || heureDe(tout);
  let periode = null;
  for (const p of ps) { const d = datesDe(p); if (/\d (au|jusqu.?au) \D{0,12}\d/.test(p) && d.length >= 2 && d[0] !== d[1]) { periode = [d[0], d[1]].sort(); break; } }
  return { source: trouve(tout) || trouve(plat(fichier)), date: periode ? null : seance ? datesDe(seance)[0] : null, heure: h, periode };
}

const cleDe = (t) => Object.keys(COLONNES).find((k) => COLONNES[k].test(plat(t).trim()));
function entete(l) {
  const tetes = l.map((m) => [cleDe(m.t), m]).filter(([k]) => k), cles = new Set(tetes.map(([k]) => k));
  if (cles.size < 2 || tetes.length < l.length * 0.6 || !(cles.has('nom') || cles.has('ref'))) return null;
  return tetes.map(([k, m]) => ({ k, x: m.x, c: m.x + m.w / 2, f: m.x + m.w }));
}
// Titres de colonnes écrits sur plusieurs lignes : « N° de », « commande », « date » dans la même case.
// Renvoie les colonnes et le nombre de lignes utilisées, en gardant l'assemblage qui reconnaît le plus de colonnes.
function titres(lignes, i) {
  let l = [], best = null, score = 0;
  for (let k = 0; k < 4 && lignes[i + k]; k++) {
    const b = lignes[i + k];
    if (b.some((m) => /\d/.test(m.t)) || (k && lignes[i + k - 1][0].y - b[0].y > 14)) break;
    for (const m of b) {
      const h = l.find((q) => q.x < m.x + m.w && m.x < q.x + q.w);
      if (h) { const f = Math.max(h.x + h.w, m.x + m.w); h.t += ` ${m.t}`; h.x = Math.min(h.x, m.x); h.w = f - h.x; } else l.push({ ...m });
    }
    const cols = entete(l), n = cols ? new Set(cols.map((c) => c.k)).size : 0;
    if (n > score) { score = n; best = { cols, lignes: k + 1, score }; }
  }
  return best;
}
const ecart = (m, c) => Math.min(Math.abs(m.x - c.x), Math.abs(m.x + m.w / 2 - c.c), Math.abs(m.x + m.w - c.f));

export function interpreter(lignes, { retenues = {}, fichier = '' } = {}) {
  const info = reconnaitre(lignes, fichier);
  const brutes = [], ignorees = [], annonce = { cats: {} };
  let cols = null, vues = false, section = '', bilan = false, sansNom = 0, suite = [];
  // Une réservation peut occuper plusieurs lignes : chaque ligne incomplète rejoint le nom le plus proche en hauteur
  const fermer = () => {
    // Ticketac écrit le nom un peu au-dessus de la ligne qui porte la référence et le nombre : c'est elle qui sert de repère
    for (const v of suite) if (!v.tete && v.ref && v.qte && !suite.some((x) => x.tete && x !== v && Math.abs(x.y - v.y) <= 9)
      && suite.some((x) => !x.tete && x.nom && !x.ref && !x.qte && Math.abs(x.y - v.y) <= 6)) v.tete = true;
    const tetes = suite.filter((v) => v.tete), pas = tetes.slice(1).map((v, i) => tetes[i].y - v.y).filter((d) => d > 0).sort((a, b) => a - b), bloc = (pas[pas.length >> 1] || 0) * 0.48;
    for (const t of tetes) t.parts = [t];
    for (const v of suite.filter((x) => !x.tete)) {
      const t = tetes.reduce((a, b) => (!a || Math.abs(b.y - v.y) < Math.abs(a.y - v.y) - 0.5 ? b : a), null), d = t ? Math.abs(t.y - v.y) : Infinity;
      const chiffres = v.ref || v.qte || v.montant || v.adultes || v.enfants;
      if (d <= bloc || (!chiffres && d <= 15 && /[a-z]/.test(plat(v.brut)))) t.parts.push(v);
      else { if (chiffres && /\d/.test(`${v.qte || ''}${v.montant || ''}`)) sansNom++; if (v.brut.length > 3) ignorees.push(v.brut); }
    }
    for (const t of tetes) {
      const r = { section: t.section, sur: Math.min(...t.parts.map((x) => x.sur)), brut: t.parts.map((x) => x.brut).join(' ') };
      for (const v of t.parts.sort((a, b) => b.y - a.y)) for (const k in COLONNES) if (v[k]) r[k] = r[k] ? `${r[k]} ${v[k]}` : v[k];
      if (t.qte) r.qte = t.qte;
      brutes.push(r);
    }
    suite = [];
  };
  for (let i = 0; i < lignes.length; i++) {
    // Un titre juste au-dessus du tableau ne doit pas se mélanger au nom de la colonne
    const t = titres(lignes, i);
    if (t && !(titres(lignes, i + 1)?.score > t.score)) { fermer(); cols = t.cols; vues = true; bilan = false; i += t.lignes - 1; continue; }
    const l = lignes[i], brut = texte(l), p = plat(brut);
    lireAnnonce(p, annonce);
    if (BILAN.test(p)) {
      if (cols && !bilan) { const v = ranger(l, cols), q = nombre(v.qte); if (q && !/%/.test(v.qte)) annonce.places ??= q; if (v.montant && /\d/.test(v.montant)) annonce.montant ??= montant(v.montant); }
      fermer(); bilan = true; ignorees.push(brut); continue;
    }
    if (bilan || !cols) {
      // « Balcon | 13 | 100€ » : ce que le bilan annonce pour chaque catégorie
      // Ticketac écrit l'inverse, « 2 | 4ème Catégorie | … », puis « 2 | 14,00€ » pour le total
      const tete = bilan && l.length > 1 && /^\d+$/.test(l[0].t) ? +l[0].t : null, ct = tete !== null && classer(l[1].t, info.source, retenues).cat;
      if (ct) annonce.cats[ct] = (annonce.cats[ct] || 0) + tete;
      else if (tete !== null && l.length === 2 && /€/.test(l[1].t)) { annonce.places ??= tete; annonce.montant ??= montant(l[1].t); }
      const c = bilan && l.length > 1 && /^\d+$/.test(l[1].t) && classer(l[0].t, info.source, retenues).cat;
      if (c) annonce.cats[c] = (annonce.cats[c] || 0) + +l[1].t;
      ignorees.push(brut); continue;
    }
    // Titre de partie : « Loges » seul sur sa ligne, dans une liste sans colonne de catégorie
    if (!cols.some((c) => c.k === 'cat') && l.length === 1 && classer(brut, info.source, retenues).cat && !/\d{2}/.test(p)) { section = brut; continue; }
    const v = ranger(l, cols);
    suite.push({ ...v, tete: !!((v.nom || v.prenom) && (v.ref || v.qte || v.adultes || v.enfants)), y: l[0].y, section, brut });
  }
  fermer();
  const aQte = cols?.some((c) => c.k === 'qte' || c.k === 'adultes' || c.k === 'enfants');
  const rows = fusionner(brutes.map((v) => {
    const detail = nombre(v.adultes) + nombre(v.enfants), libelle = libelleDe(v, info.source, retenues);
    const n = nombre(v.qte) || detail || (aQte ? 0 : 1), unite = [v.prix, v.tarif].find((t) => /€/.test(t || ''));
    return { nom: [v.prenom, v.nom].filter(Boolean).join(' ').replace(/\s+(ticketac|billetr[eé]duc|ticketmaster|theatre ?online)$/i, '').trim(), ref: (v.ref || '').replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, '').replace(/^n[°ºo]\s*/i, '').trim(), n, libelle, cat: classer(libelle, info.source, retenues).cat,
      montant: v.montant ? montant(v.montant) : unite && n ? Math.round(montant(unite) * n * 100) / 100 : null, note: '', ...(cols?.some((c) => c.k === 'enfants') && detail ? { enfants: nombre(v.enfants) } : {}), annule: /annul|rembours/.test(plat(v.brut)), ...(v.sur < 85 ? { doute: true } : {}) };
  }));
  // Pas de tableau : dernière chance, une liste écrite comme « Dupont 4 loges »
  if (!vues && !rows.length) for (let i = ignorees.length; i--;) { const r = BILAN.test(plat(ignorees[i])) ? null : ligneLibre(ignorees[i]); if (r) { rows.unshift(r); ignorees.splice(i, 1); } }
  const genre = genreDe(lignes, info, vues);
  const garder = genre === 'liste' ? rows : [];
  return { ...info, genre, ...(genre === 'etat' ? { etat: lireEtat(lignes) } : {}), rows: garder, ignorees, sansNom, controles: controler(garder, annonce) };
}
function ranger(l, cols) {
  const v = { sur: Math.min(...l.map((m) => m.sur ?? 100)) };
  for (const m of l) {
    // Colonne la plus proche, que le texte soit aligné à gauche, au centre ou à droite
    const c = cols.reduce((x, y) => (ecart(m, y) < ecart(m, x) ? y : x));
    v[c.k] = v[c.k] ? `${v[c.k]} ${m.t}` : m.t;
  }
  return v;
}
const libelleDe = (v, source, retenues) => [v.cat, v.tarif, v.section].find((t) => t && classer(t, source, retenues).cat) || v.cat || v.section || v.tarif || '';

// liste : des noms ; etat : des ventes par catégorie ; justificatif : une période ; publique : page de vente
function genreDe(lignes, info, tableau) {
  const p = plat(lignes.map(texte).join('\n'));
  if (!tableau && /(selectionnez|choisissez) (vos places|au moins un|votre categorie)|vos choix|catégories et tarifs|categories et tarifs|ajouter au panier|nombre de billets ?:/.test(p)) return 'publique';
  if (info.periode && !tableau) return 'justificatif';
  if (!tableau && (/etat des ventes|justificatif/.test(p) || lireEtat(lignes))) {
    // Plusieurs dates en dehors de la ligne d'édition : le document couvre plusieurs séances
    const jours = new Set(lignes.map((l) => plat(texte(l))).filter((x) => !EDITION.test(x)).flatMap(datesDe));
    return jours.size > 1 ? 'justificatif' : lireEtat(lignes) ? 'etat' : 'illisible';
  }
  if (!tableau && lignes.filter((l) => /\d/.test(texte(l)) && (classer(texte(l), info.source).cat || /\bcat [1-9]\b/.test(normaliser(texte(l))))).length >= 2 && !lignes.some((l) => ligneLibre(texte(l)) && !BILAN.test(plat(texte(l))))) return lireEtat(lignes) ? 'etat' : 'illisible';
  return 'liste';
}
// Tableau de ventes : une ligne par catégorie avec la quantité vendue. Les détails par tarif, sans catégorie, sont ignorés.
const entier = (t) => { const s = t.replace(/[lI|]/g, '1').replace(/[oO]/g, '0').replace(/\s/g, ''); return /^\d+$/.test(s) ? +s : null; };
export function lireEtat(lignes) {
  const milieu = (m) => m.x + m.w / 2, vend = /^(vendus?|places? vendues?|billets? vendus?|quantite vendue)$/;
  const cats = new Map();
  let c = null, total = null, montantTotal = null, details = 0, cours = null;
  for (const l of lignes) {
    const ps = l.map((m) => plat(m.t).trim()), iv = ps.findIndex((t) => vend.test(t));
    if (iv >= 0) { const im = ps.findIndex((t) => /^(ca|total|montant)\b/.test(t)); c = { v: milieu(l[iv]), m: im >= 0 ? l[im] : null, cat: ps.some((t) => /^(categorie|type de tarif|tarif)/.test(t)) }; continue; }
    if (!c) continue;
    const v = l.map((m) => [Math.abs(milieu(m) - c.v), entier(m.t)]).filter(([d, n]) => d < 28 && n !== null).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
    const dernier = l.at(-1), m = c.m && milieu(dernier) > c.v + 28 && /[.,]\d\d/.test(dernier.t) ? montant(dernier.t.replace(/(\d)[^\d.,]+(?=\d{3}[.,])/g, '$1')) : null;
    if (!c.cat) { if (total === null && v !== null) total = v; continue; }
    if (BILAN.test(plat(texte(l)))) { if (v !== null) total ??= v; if (m !== null) montantTotal ??= m; continue; }
    const libelle = l[0].t, connu = classer(libelle, 'fnac').cat || /\bcat [1-9]\b/.test(normaliser(libelle));
    // Détail par tarif : il sert à vérifier le montant de sa catégorie
    if (!connu) { if (v !== null) details += v; if (cours && v !== null) { cours.dn += v; if (m === null) cours.dm = null; else if (cours.dm !== null) cours.dm += m; } continue; }
    const k = normaliser(libelle), x = cats.get(k) || { libelle, n: 0, montant: 0, incomplet: false, dn: 0, dm: 0 };
    if (v === null) x.incomplet = true; else x.n += v;
    if (m === null) x.montant = null; else if (x.montant !== null) x.montant += m;
    cats.set(k, x); cours = x;
  }
  if (!cats.size) return null;
  // « 55,80 » lu « 5580 » : le montant de la catégorie vient alors de ses détails, si leurs quantités tombent juste. Sinon il est à vérifier.
  let douteux = false;
  const liste = [...cats.values()].map(({ dn, dm, ...x }) => {
    const sur = dn === x.n && dn > 0 && dm !== null, lu = x.montant ?? (sur ? dm : null);
    if (c.m && !x.incomplet && ((lu === null && x.n > 0) || (sur && lu !== null && Math.abs(lu - dm) > 0.01))) douteux = true;
    return { ...x, montant: Math.round((lu || 0) * 100) / 100 };
  });
  const somme = liste.reduce((t, x) => t + x.n, 0), ca = Math.round(liste.reduce((t, x) => t + x.montant, 0) * 100) / 100, p = plat(lignes.map(texte).join(' '));
  return { cats: liste, total: total ?? (details || null), somme, montant: montantTotal ?? (douteux ? null : ca || null), ...(douteux && montantTotal === null ? { montantDouteux: true } : {}), ressemble: /nature de clientele/.test(p) && /[jt]auge/.test(p) ? 'ticketmaster' : null };
}
function lireAnnonce(p, a) {
  const c = p.match(/\b(\d+) (?:commandes?|reservations?)\b/), n = p.match(/\b(\d+) (?:places?|billets?)\b(?! (?:offerte?|achetee?|gratuite?))/), m = p.match(/(\d[\d ]*(?:[.,]\d{1,2})? ?(?:€|eur)(?:\d\d\b)?)/);
  if (c) a.commandes ??= +c[1];
  if (/^paye en ligne ?:/.test(p) && m) a.montant ??= montant(m[1]);
  if (BILAN.test(p) || c || /^reservations? /.test(p)) { if (n) a.places ??= +n[1]; if (m) a.montant ??= montant(m[1]); }
}
// Ce que le document annonce, comparé à ce qui a été lu
function controler(rows, a) {
  const r = rows.filter((x) => !x.annule), lu = { commandes: new Set(r.map((x, i) => x.ref || i)).size, places: r.reduce((t, x) => t + x.n, 0), montant: Math.round(r.reduce((t, x) => t + (x.montant || 0), 0) * 100) / 100 };
  const { cats, ...tot } = a, par = (c) => r.filter((x) => x.cat === c).reduce((t, x) => t + x.n, 0);
  return [...Object.keys(tot).filter((k) => tot[k]).map((k) => ({ quoi: k, lu: lu[k], annonce: tot[k] })), ...Object.keys(cats).map((c) => ({ quoi: c, lu: par(c), annonce: cats[c] }))].map((x) => ({ ...x, ok: Math.abs(x.lu - x.annonce) < 0.01 }));
}
function ligneLibre(brut) {
  const { groups } = parseList(brut);
  if (groups.length === 1 && groups[0].name && /[a-z]{2}/i.test(groups[0].name) && Object.keys(groups[0].n).length === 1) { const [[cat, n]] = Object.entries(groups[0].n); return { nom: groups[0].name, ref: '', n, libelle: '', cat, montant: null, note: '', annule: /annul/.test(plat(brut)) }; }
  return null;
}
// Beaucoup de listes ont une ligne par billet : même numéro, même nom, même catégorie = une réservation.
// Deux numéros différents restent deux réservations, même au même nom.
function fusionner(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = `${r.ref}|${plat(r.nom)}|${r.cat || normaliser(r.libelle)}|${r.annule}`;
    const v = r.ref && m.get(k);
    if (v) { v.n += r.n; if (r.enfants !== undefined) v.enfants = (v.enfants || 0) + r.enfants; if (r.montant !== null) v.montant = Math.round(((v.montant || 0) + r.montant) * 100) / 100; } else m.set(r.ref ? k : Symbol(k), { ...r });
  }
  return [...m.values()];
}
// Structure d'un document sans aucune donnée : lettres et chiffres remplacés, sauf les mots de billetterie
const CONNUS = /^(n|no|de|du|des|le|la|et|en|au|a|total|totaux|sous|bilan|commandes?|reservations?|references?|ref|dossier|numero|noms?|prenoms?|clients?|spectateurs?|titulaire|acheteur|qte|quantite|nb|nbre|nombre|places?|billets?|adultes?|enfants?|categories?|cat|zone|tarifs?|type|montant|prix|ttc|ht|euros?|eur|loges?|balcons?|gradins?|tribunes?|faces?|cotes?|assis|normal|reduit|offertes?|achetees?|promo|statut|etat|paye|payee|annulee?|date|heure|seance|representation|tel|telephone|email|mail|page|liste|billetreduc|ticketac|ticketmaster|ticketnet|fnac|france|billet|theatreonline|theatre|online|cirque|bormann|arbre)$/;
export const masquer = (lignes) => lignes.map((l) => l.map((m) => `${Math.round(m.x)}+${Math.round(m.w)} ${m.t.replace(/[\p{L}\p{M}]+/gu, (w) => (CONNUS.test(plat(w)) ? w : w.replace(/\p{Lu}/gu, 'X').replace(/\p{Ll}/gu, 'x'))).replace(/\d/g, '9')}`).join(' | ')).join('\n');

// Compare la liste lue avec les réservations déjà dans la séance. Ne supprime jamais rien.
export function rapprocher(doc, rows, source) {
  const libres = new Set(doc.groups.filter((g) => g.source === source).map((g) => g.id));
  const lignes = rows.map((r) => {
    const memes = doc.groups.filter((g) => libres.has(g.id));
    const g = (r.ref && memes.find((x) => x.ref === r.ref && (!r.cat || x.n[r.cat]))) || (r.ref && memes.find((x) => x.ref === r.ref)) || (!r.ref && memes.find((x) => !x.ref && plat(x.name) === plat(r.nom)));
    if (g) libres.delete(g.id);
    if (r.annule) return { r, g, etat: g ? 'annule' : 'annule_inconnu' };
    // Même nom, mais numéro absent ou différent : jamais fusionné tout seul, seulement signalé
    if (!g) return { r, etat: 'nouveau', semblable: doc.groups.find((x) => plat(x.name) === plat(r.nom)) };
    const change = sum(g.n) !== r.n || (r.cat && !Object.keys(g.n).some((c) => g.n[c] && (c === r.cat)) && Object.keys(g.n).length === 1);
    return { r, g, etat: change ? 'modifie' : 'identique', avant: describeN(g.n) };
  });
  return { lignes, disparues: doc.groups.filter((g) => libres.has(g.id) && g.importe) };
}
export function importer(doc, venue, lignes, source, placer = true) {
  let d = doc;
  for (const { r, g, etat } of lignes) if (etat === 'modifie' && r.cat) d = editReservation(d, venue, d.groups.find((x) => x.id === g.id), { n: { [r.cat]: r.n }, ...(r.montant !== null ? { montant: r.montant } : {}) });
  const neufs = lignes.filter((l) => l.etat === 'nouveau' && l.r.cat && l.r.n > 0).map(({ r }) => ({ name: r.nom, ref: r.ref, note: r.note, enfants: r.enfants, montant: r.montant, libelle: r.libelle || '', importe: true, source, pay: SOURCES[source].pay, n: { [r.cat]: r.n } }));
  // Ces noms étaient peut-être déjà comptés dans les ventes sans nom du même revendeur : on les en retire d'abord
  const bloc = contingentDe(d, source);
  if (bloc && neufs.length) { const aVenir = {}; for (const x of neufs) for (const c in x.n) aVenir[LINES[c].cat] = (aVenir[LINES[c].cat] || 0) + x.n[c]; d = poserContingent(d, venue, source, bloc.contingent, { aVenir }); }
  if (neufs.length) d = addReservations(d, venue, neufs, { place: placer }).doc;
  return { doc: d, ajoutees: neufs.length, modifiees: lignes.filter((l) => l.etat === 'modifie' && l.r.cat).length, places: seatsOf };
}

/* ---------- images et PDF scannés ---------- */
// Mots reconnus { t, x0, y0, x1, y1, sur } → mêmes morceaux que dans un PDF : un par case, à l'échelle d'un texte de 9 points
export function motsEnMorceaux(mots) {
  const bons = mots.filter((m) => m.t.trim() && !/^[|_\-—=~.,'"‘’“”[\](){}]+$/.test(m.t.trim()) && m.sur > 25);
  const h = bons.map((m) => m.y1 - m.y0).sort((a, b) => a - b)[bons.length >> 1] || 9, e = 8 / h, lignes = [];
  for (const m of [...bons].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const c = (m.y0 + m.y1) / 2, l = lignes.find((q) => Math.abs(q.c - c) < h * 0.6);
    if (l) l.m.push(m); else lignes.push({ c, m: [m] });
  }
  return lignes.flatMap((l) => {
    const cases = [];
    for (const m of l.m.sort((a, b) => a.x0 - b.x0)) {
      const d = cases.at(-1);
      if (d && m.x0 - d.x1 < h * 0.7) { d.t += ` ${m.t.trim()}`; d.x1 = m.x1; d.sur = Math.min(d.sur, m.sur); } else cases.push({ t: m.t.trim(), x0: m.x0, x1: m.x1, sur: m.sur });
    }
    return cases.map((q) => ({ t: q.t, x: q.x0 * e, w: (q.x1 - q.x0) * e, y: -l.c * e, sur: q.sur }));
  });
}
