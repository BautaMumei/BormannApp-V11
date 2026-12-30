// Liens vers les sites extérieurs. Source unique : le menu, la page Billetteries, l'import et les réglages lisent tous raccourcisDe().
// Ce qui est changé dans l'application est gardé dans la fiche « raccourcis » et passe devant ces valeurs de départ.
// Jamais d'identifiant ni de mot de passe ici : chacun se connecte sur le site du revendeur.
export const CATEGORIES = { billetterie: 'Billetteries', officiel: 'Site officiel', production: 'Productions' };
export const DEPART = {
  ticketac: { nom: 'Ticketac', url: 'https://extranet.ticketac.com/#/', cat: 'billetterie', source: 'ticketac', ordre: 1, groupe: true },
  billetreduc: { nom: 'BilletRéduc', url: 'https://www.billetreduc.com/spectacle/cirque-bormann-moreno-153451', cat: 'billetterie', source: 'billetreduc', ordre: 2, groupe: true },
  // Les états venus de Trium portent le même numéro de séance que la page publique de Ticketmaster
  trium: { nom: 'Trium', url: 'https://stats.trium.fr/auth/', cat: 'billetterie', source: 'ticketmaster', ordre: 3, groupe: true },
  theatreonline: { nom: 'Théâtre Online', url: 'https://pro.theatreonline.com/Securite/Login?ReturnUrl=%2f', cat: 'billetterie', source: 'theatreonline', ordre: 4, groupe: true, icone: 'https://pro.theatreonline.com/favicon.ico' },
  cirquebormann: { nom: 'Cirque Bormann', url: 'https://cirquebormann.fr/', cat: 'officiel', source: 'site', ordre: 5, groupe: false, icone: './logo.png' },
  alenvers: { nom: 'Cirque à l’envers', url: 'https://www.cirquealenvers.com/', cat: 'production', source: '', ordre: 6, groupe: false, icone: 'https://www.cirquealenvers.com/favicon.ico' },
  solarcreation: { nom: 'Solar Creations', url: 'https://www.solarcreation.co/', cat: 'production', source: '', ordre: 7, groupe: false, icone: 'https://www.solarcreation.co/favicon.ico' },
};
export const FICHE = 'raccourcis';

// Adresse prête à enregistrer, ou une erreur. Seuls les sites Web sont admis, sans code d'accès caché dedans.
export function adresse(texte) {
  const t = (texte || '').trim();
  let u;
  try { u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) && !/^[\w.-]+:\d/.test(t) ? t : `https://${t}`); } catch { return { erreur: 'Cette adresse n’est pas valable.' }; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return { erreur: 'Il faut l’adresse d’un site Web, qui commence par https://.' };
  if (u.username || u.password || /[?&#](\w*(pass|pwd|mdp|token|jeton|session|secret|api_?key)\w*)=/i.test(u.href)) return { erreur: 'Cette adresse contient un accès personnel. Copiez plutôt celle de la page de connexion.' };
  return { url: u.href };
}
const enregistres = (fiches) => { const f = fiches[FICHE]; return f && !f.supprimee ? f.data : {}; };
// Tous les raccourcis, désactivés compris, dans l'ordre d'affichage
export function raccourcisDe(fiches) {
  const d = enregistres(fiches);
  return [...new Set([...Object.keys(DEPART), ...Object.keys(d)])]
    .map((id) => ({ actif: true, groupe: false, source: '', icone: '', ordre: 99, ...DEPART[id], ...d[id], id }))
    .filter((r) => !r.supprime && r.nom && CATEGORIES[r.cat] && !adresse(r.url).erreur)
    .sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom, 'fr'));
}
export const actifs = (fiches) => raccourcisDe(fiches).filter((r) => r.actif);
export const retires = (fiches) => Object.keys(DEPART).filter((id) => enregistres(fiches)[id]?.supprime);
// Changement d'un raccourci, à envoyer avec app.poser('reglages', FICHE, …)
export const patch = (r) => { const { id, ...v } = r; return { [id]: v }; };
// Échange sa place avec le voisin de la même catégorie
export function monter(liste, id, sens) {
  const r = liste.find((x) => x.id === id), l = liste.filter((x) => x.cat === r.cat), i = l.indexOf(r), v = l[i + sens];
  if (!v) return null;
  [l[i], l[i + sens]] = [v, r];
  const ordres = liste.map((x) => x.ordre).sort((a, b) => a - b).map((o, k) => Math.max(o, k + 1)), suite = Object.keys(CATEGORIES).flatMap((c) => (c === r.cat ? l : liste.filter((x) => x.cat === c)));
  return Object.assign({}, ...suite.map((x, k) => ({ x, o: ordres[k] })).filter(({ x, o }) => x.ordre !== o).map(({ x, o }) => patch({ ...x, ordre: o })));
}

// Onglets déjà ouverts depuis cette page. Un onglet encore ouvert est ramené devant au lieu d'être rouvert.
const onglets = new Map();
export function ouvrir(r, w = window) {
  const a = onglets.get(r.id);
  if (a && a.url === r.url && !a.o.closed) { a.o.focus(); return 'deja'; }
  const o = w.open(r.url, `bormann-${r.id}`);
  if (!o) return 'bloque';
  // Le site ouvert ne doit pas pouvoir agir sur la page de BormannApp
  try { o.opener = null; } catch { /* déjà parti sur un autre site */ }
  onglets.set(r.id, { o, url: r.url });
  return 'ouvert';
}
// À appeler directement dans le clic : après une attente, les navigateurs bloquent les onglets
export function ouvrirTous(liste, w = window) {
  const r = { ouvert: [], deja: [], bloque: [] };
  for (const x of liste) r[ouvrir(x, w)].push(x);
  return r;
}
