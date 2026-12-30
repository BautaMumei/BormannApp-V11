// Liens vers les sites extérieurs : icône, menu du haut, ouverture groupée et réglages.
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Globe, Pencil, Settings2, Trash2 } from 'lucide-react';
import { SOURCES, plural, uid } from '../core/seance.js';
import { BILLETTERIES } from '../core/billetterie.js';
import { CATEGORIES, FICHE, actifs, adresse, monter, ouvrir, ouvrirTous, patch, raccourcisDe, retires } from '../core/raccourcis.js';
import { confirmer } from './dialogue.jsx';
import Sheet from './Sheet.jsx';

// L'icône vient du site lui-même quand il en fournit une ; sinon, ses initiales
export function IconeSite({ r, t = 32 }) {
  const [rate, setRate] = useState(false), mots = r.nom.split(/\s+/), lettres = (mots.length > 1 ? mots[0][0] + mots.at(-1)[0] : r.nom.slice(0, 2)).toUpperCase();
  return <span className="site-ic" style={{ width: t, height: t, '--c': SOURCES[r.source]?.color || '#a9a7d2' }} aria-hidden="true">{r.icone && !rate ? <img src={r.icone} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setRate(true)} /> : lettres}</span>;
}
// Un vrai lien, qui marche aussi au clic du milieu. S'il est déjà ouvert, son onglet revient devant.
export function LienSite({ r, className, children, onOuvert }) {
  return <a className={className} href={r.url} target="_blank" rel="noopener noreferrer" onClick={(e) => { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; if (ouvrir(r) !== 'bloque') e.preventDefault(); onOuvert?.(); }}>{children}</a>;
}
export function OuvrirTous({ fiches, className = 'btn gold' }) {
  const [res, setRes] = useState(null), liste = actifs(fiches).filter((r) => r.groupe);
  if (!liste.length) return null;
  return (
    <div className="ouvrir-tous">
      <button className={className} onClick={() => setRes(ouvrirTous(liste))}><ExternalLink size={18} aria-hidden="true" />Ouvrir toutes les billetteries ({liste.length})</button>
      <div role="status">{res && (res.bloque.length > 0 ? (
        <div className="alert"><p><b>Le navigateur a bloqué {plural(res.bloque.length, 'onglet')}.</b> Cliquez sur l’icône de fenêtre bloquée, près de l’adresse, et autorisez toujours les fenêtres de ce site. Ensuite, un seul clic suffira. En attendant, ouvrez-les un par un :</p>
          <div className="row">{res.bloque.map((r) => <LienSite key={r.id} r={r} className="btn sm" onOuvert={() => setRes((x) => ({ ...x, bloque: x.bloque.filter((y) => y.id !== r.id) }))}><IconeSite r={r} t={22} />{r.nom}</LienSite>)}</div></div>
      ) : res.deja.length > 0 && <p className="hint">{res.deja.length === liste.length ? 'Tous les sites étaient déjà ouverts.' : `Déjà ouvert : ${res.deja.map((r) => r.nom).join(', ')}.`}</p>)}</div>
    </div>
  );
}

// Menu « Accès rapides », dans la barre du haut de toutes les pages
export function AccesRapides({ app }) {
  const [ouvert, setOuvert] = useState(false), boite = useRef(null), bouton = useRef(null), l = actifs(app.etat.fiches);
  useEffect(() => {
    if (!ouvert) return undefined;
    const dehors = (e) => { if (!boite.current?.contains(e.target) && !bouton.current?.contains(e.target)) setOuvert(false); };
    const touche = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOuvert(false); bouton.current?.focus(); } };
    addEventListener('pointerdown', dehors); addEventListener('keydown', touche, true);
    boite.current?.querySelector('a, button')?.focus({ preventScroll: true });
    return () => { removeEventListener('pointerdown', dehors); removeEventListener('keydown', touche, true); };
  }, [ouvert]);
  return (
    <div className="acces">
      <button ref={bouton} className="rond" title="Accès rapides" aria-label="Accès rapides" aria-haspopup="dialog" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}><Globe size={20} aria-hidden="true" /></button>
      {ouvert && (
        <div className="acces-menu" ref={boite} role="dialog" aria-label="Accès rapides">
          {Object.entries(CATEGORIES).map(([c, t]) => { const x = l.filter((r) => r.cat === c); return x.length > 0 && (
            <section key={c}><h3>{t}</h3><div className="acces-liste">{x.map((r) => <LienSite key={r.id} r={r}><IconeSite r={r} /><span>{r.nom}{SOURCES[r.source] && r.cat === 'billetterie' && SOURCES[r.source].label !== r.nom && <small>{SOURCES[r.source].label}</small>}</span><ExternalLink size={15} aria-hidden="true" /></LienSite>)}</div>
              {c === 'billetterie' && <OuvrirTous fiches={app.etat.fiches} className="btn" />}</section>
          ); })}
          {!l.length && <p className="hint">Aucun raccourci actif.</p>}
          {app.peut('gerer_raccourcis') && <button className="acces-regler" onClick={() => { setOuvert(false); app.go('reglages', 'raccourcis'); }}><Settings2 size={17} aria-hidden="true" />Gérer les raccourcis</button>}
        </div>
      )}
    </div>
  );
}

// Section des réglages
export function ReglageRaccourcis({ app }) {
  const [e, setE] = useState(null), [erreur, setErreur] = useState(''), ici = useRef(null), fiches = app.etat.fiches, l = raccourcisDe(fiches), perdus = retires(fiches);
  useEffect(() => { if (app.target === 'raccourcis') ici.current?.scrollIntoView({ block: 'start' }); }, [app.target]);
  if (!app.peut('gerer_raccourcis')) return null;
  const garder = (r, msg) => app.poser('reglages', FICHE, patch(r), msg);
  const editer = (r) => { setErreur(''); setE(r); };
  const enregistrer = (ev) => {
    ev.preventDefault();
    const a = adresse(e.url), i = e.icone?.trim() && e.icone !== './logo.png' ? adresse(e.icone) : { url: e.icone?.trim() || '' };
    if (a.erreur || i.erreur) { setErreur(a.erreur || `Icône : ${i.erreur}`); return; }
    const autre = l.find((r) => r.id !== e.id && r.source && r.source === e.source && r.cat === e.cat);
    if (autre) { setErreur(`${autre.nom} est déjà relié à ${SOURCES[e.source].label}.`); return; }
    garder({ ...e, id: e.id || uid(), nom: e.nom.trim(), url: a.url, icone: i.url, ordre: e.ordre ?? Math.max(0, ...l.map((r) => r.ordre)) + 1 }, `${e.nom.trim()} : enregistré.`);
    setE(null);
  };
  const champ = (k) => ({ value: e[k] ?? '', onChange: (x) => { setErreur(''); setE({ ...e, [k]: x.target.value }); } });
  return (
    <section className="block" id="raccourcis" ref={ici}>
      <div className="h-row"><h2>Accès rapides</h2><button className="btn sm" onClick={() => editer({ nom: '', url: '', cat: 'billetterie', source: '', groupe: true, actif: true, icone: '' })}>Ajouter un lien</button></div>
      <p className="hint">Les sites du menu en haut de l’écran et de la page Billetteries. N’y mettez jamais de mot de passe : chacun se connecte sur le site.</p>
      {Object.entries(CATEGORIES).map(([c, t]) => { const x = l.filter((r) => r.cat === c); return x.length > 0 && <div key={c}><h3>{t}</h3><ul className="racc">{x.map((r, i) => (
        <li key={r.id} className={r.actif ? '' : 'off'}><IconeSite r={r} t={30} /><span className="racc-nom">{r.nom}<small>{new URL(r.url).hostname.replace(/^www\./, '')}{!r.actif && ', désactivé'}{r.actif && r.groupe && ', ouverture groupée'}</small></span>
          <span className="racc-act"><button className="rond" aria-label={`Monter ${r.nom}`} disabled={!i} onClick={() => app.poser('reglages', FICHE, monter(l, r.id, -1))}><ArrowUp size={18} aria-hidden="true" /></button><button className="rond" aria-label={`Descendre ${r.nom}`} disabled={i === x.length - 1} onClick={() => app.poser('reglages', FICHE, monter(l, r.id, 1))}><ArrowDown size={18} aria-hidden="true" /></button><button className="rond" aria-label={`Modifier ${r.nom}`} onClick={() => editer(r)}><Pencil size={17} aria-hidden="true" /></button></span></li>
      ))}</ul></div>; })}
      {perdus.length > 0 && <button className="btn sm" onClick={() => app.poser('reglages', FICHE, Object.fromEntries(perdus.map((id) => [id, null])), 'Liens de départ remis.')}>Remettre {plural(perdus.length, 'lien')} de départ</button>}
      {e && <Sheet title={e.id ? e.nom || 'Lien' : 'Ajouter un lien'} onClose={() => setE(null)}>
        <form onSubmit={enregistrer}>
          <label className="f">Nom<input required maxLength="40" autoFocus {...champ('nom')} /></label>
          <label className="f">Adresse<input required inputMode="url" placeholder="https://" {...champ('url')} /></label>
          <div className="seg">{Object.entries(CATEGORIES).map(([k, t]) => <button key={k} type="button" className={e.cat === k ? 'on' : ''} aria-pressed={e.cat === k} onClick={() => setE({ ...e, cat: k, ...(k === 'billetterie' ? {} : { groupe: false }) })}>{t}</button>)}</div>
          {e.cat === 'billetterie' && <label className="f">Revendeur suivi<select {...champ('source')}><option value="">Aucun</option>{BILLETTERIES.filter((k) => k !== 'site').map((k) => <option key={k} value={k}>{SOURCES[k].label}</option>)}</select></label>}
          <label className="coche"><input type="checkbox" checked={!!e.groupe} onChange={(x) => setE({ ...e, groupe: x.target.checked })} />Inclure dans l’ouverture groupée</label>
          <label className="coche"><input type="checkbox" checked={e.actif !== false} onChange={(x) => setE({ ...e, actif: x.target.checked })} />Afficher ce lien</label>
          <details className="more"><summary>Icône</summary><label className="f">Adresse de l’image, facultatif<input placeholder="Sans image : les initiales" {...champ('icone')} /></label></details>
          {erreur && <p className="alert" role="alert">{erreur}</p>}
          <div className="row"><button className="btn gold">Enregistrer</button>{e.id && <button type="button" className="btn danger-s" onClick={async () => { if (await confirmer(`Supprimer le lien ${e.nom} ?`, 'Supprimer', true)) { garder({ id: e.id, supprime: true }, `${e.nom} supprimé.`); setE(null); } }}><Trash2 size={17} aria-hidden="true" />Supprimer</button>}</div>
        </form>
      </Sheet>}
    </section>
  );
}
