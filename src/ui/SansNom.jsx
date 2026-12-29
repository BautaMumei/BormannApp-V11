import { useState } from 'react';
import { CATS, CAT_KEYS, LINES } from '../core/venue.js';
import { SOURCES, plural, sum } from '../core/seance.js';
import { VENDEURS_SANS_NOM, contingentDe, court, detacher, nominatives, poserContingent, resteSansNom } from '../core/contingent.js';
import { noter } from '../core/billetterie.js';
import Sheet from './Sheet.jsx';

const nb = (v) => Math.max(0, Math.floor(+v) || 0);
export const Revendeur = ({ value, onChange }) => <label className="f">Revendeur<select required value={value} onChange={(e) => onChange(e.target.value)}><option value="">À choisir</option>{VENDEURS_SANS_NOM.map((k) => <option key={k} value={k}>{SOURCES[k].label}</option>)}</select></label>;
export const Quantites = ({ n, onChange }) => <div className="grid4">{CAT_KEYS.map((c) => <label key={c} className="f cat" style={{ '--c': CATS[c].color }}>{CATS[c].label}<input type="number" inputMode="numeric" min="0" max="300" placeholder="0" value={n[c] ?? ''} onChange={(e) => onChange({ ...n, [c]: e.target.value })} /></label>)}</div>;
export const entiers = (n) => Object.fromEntries(CAT_KEYS.map((c) => [c, nb(n[c])]));
// Ce que ces ventes donneront, une fois retirées les réservations nominatives du même revendeur
export function Recoupement({ doc, source, n }) {
  if (!source) return null;
  const nommes = nominatives(doc, source), dejaNoms = sum(nommes), avant = contingentDe(doc, source), reste = sum(resteSansNom(entiers(n), nommes));
  const trop = CAT_KEYS.filter((c) => nommes[c] > nb(n[c]));
  return <>
    {dejaNoms > 0 && <p className="hint">{plural(dejaNoms, 'place')} de {court(source)} {dejaNoms > 1 ? 'sont' : 'est'} déjà au nom de quelqu’un : {plural(reste, 'place')} {reste > 1 ? 'resteront' : 'restera'} sans nom.</p>}
    {trop.length > 0 && <p className="alert">Il y a déjà plus de réservations nominatives que de ventes annoncées en {trop.map((c) => CATS[c].label).join(', ')}. Vérifiez les quantités.</p>}
    {avant && <p className="hint">Remplace les quantités déjà notées pour {court(source)} ({plural(sum(avant.contingent), 'place')}).</p>}
  </>;
}

// Saisie à la main, quand il n'y a pas de document
export function VentesSansNom({ app, source: s0 = '', onClose }) {
  const [source, setSource] = useState(s0), [n, setN] = useState(() => (s0 && contingentDe(app.doc, s0)?.contingent) || {}), [total, setTotal] = useState(() => (s0 && contingentDe(app.doc, s0)?.declare) ?? '');
  const choisir = (k) => { setSource(k); const g = k && contingentDe(app.doc, k); if (g) { setN(g.contingent); setTotal(g.declare ?? ''); } };
  const v = entiers(n), avant = source && contingentDe(app.doc, source);
  return (
    <form onSubmit={(e) => { e.preventDefault(); const d = poserContingent(app.doc, app.venue, source, v, { total: total === '' ? null : +total }); app.change(d, `${court(source)} : ${plural(sum(v), 'vente')} notée${sum(v) > 1 ? 's' : ''}.`, [noter(app.etat.fiches, app.doc.id, source, sum(v) ? 'verifie' : 'aucune', { par: app.poste, lu: { nom: 'Saisie à la main', places: sum(v) } })]); onClose(); }}>
      <p className="hint">Pour un revendeur qui donne des quantités sans donner les noms. Les places sont réservées ensemble, sans inventer de clients.</p>
      <Revendeur value={source} onChange={choisir} />
      <p className="hint">Total vendu par ce revendeur pour cette séance, noms compris :</p>
      <Quantites n={n} onChange={setN} />
      <label className="f">Montant déclaré (€), facultatif<input type="number" inputMode="decimal" min="0" step="0.01" value={total} onChange={(e) => setTotal(e.target.value)} /></label>
      <Recoupement doc={app.doc} source={source} n={n} />
      <button className="btn gold big" disabled={!source || (!sum(v) && !avant)}>Réserver {plural(sum(v), 'place')}</button>
    </form>
  );
}

// Un client de ce revendeur se présente à l'accueil
export function ClientSansNom({ app, g, onClose, onFait }) {
  const cats = Object.keys(g.n).filter((c) => g.n[c]), [cat, setCat] = useState(cats[0]), [k, setK] = useState('2'), [name, setName] = useState(''), [ref, setRef] = useState('');
  const n = nb(k), trop = n > g.n[cat];
  return (
    <Sheet title={`Client ${court(g.source)}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); const r = detacher(app.doc, app.venue, g, cat, n, { name, ref }); if (r.error) app.say(r.error); else { app.change(r.doc, `${r.group.name} : ${plural(n, 'personne')} arrivée${n > 1 ? 's' : ''}.`); onFait(r); } }}>
        <label className="f">Nombre de personnes<input type="number" inputMode="numeric" min="1" max={g.n[cat]} autoFocus value={k} onChange={(e) => setK(e.target.value)} /></label>
        <div className="seg">{cats.map((c) => <button key={c} type="button" className={c === cat ? 'on' : ''} aria-pressed={c === cat} onClick={() => setCat(c)}>{LINES[c].label} ({g.n[c]})</button>)}</div>
        <div className="two"><label className="f">Nom<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Facultatif" /></label><label className="f">Numéro du billet<input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Facultatif" /></label></div>
        {trop && <p className="alert">Il ne reste que {plural(g.n[cat], 'place')} sans nom en {LINES[cat].label}.</p>}
        <p className="hint">Ses places sont prises dans le bloc {court(g.source)} et notées déjà payées.</p>
        <button className="btn gold big" disabled={!n || trop}>Arrivé, donner ses places</button>
      </form>
    </Sheet>
  );
}
