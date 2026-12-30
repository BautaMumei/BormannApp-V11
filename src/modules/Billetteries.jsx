// Poste de travail de la caisse : ouvrir les sites, importer, vérifier, pour la séance choisie en haut de l'écran.
import { useRef, useState } from 'react';
import { ExternalLink, FileUp } from 'lucide-react';
import { CATS, CAT_KEYS } from '../core/venue.js';
import { dateLabel, plural, today } from '../core/seance.js';
import { euro } from '../core/types.js';
import { ETATS_BILLET, compteSuivi, noter, semaine, suivi } from '../core/billetterie.js';
import { IconeSite, LienSite, OuvrirTous } from '../ui/Raccourcis.jsx';
import { VentesSansNom } from '../ui/SansNom.jsx';
import Sheet from '../ui/Sheet.jsx';
import ImportPdf from './ImportPdf.jsx';

const quand = (iso) => { const d = new Date(iso), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `aujourd’hui à ${h}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${h}`; };
const resume = (s) => { const c = compteSuivi(s); return `${c.faites} sur ${c.attendues} traitée${c.attendues > 1 ? 's' : ''}${c.verifier ? `, ${c.verifier} à vérifier` : ''}`; };
const nomDe = (b) => b.lien?.cat === 'billetterie' && b.lien.nom !== b.label ? `${b.label} (${b.lien.nom})` : b.label;

export default function Billetteries({ app }) {
  const [ouvert, setOuvert] = useState(null), [attendu, setAttendu] = useState(''), [mode, setMode] = useState('pdf'), [tour, setTour] = useState(0), zone = useRef(null);
  const { doc } = app, fiches = app.etat.fiches, s = suivi(doc, fiches), b = s.find((x) => x.source === ouvert), autres = semaine(app.docs, today());
  const noterEtat = (etat, msg) => { app.agir([noter(fiches, doc.id, b.source, etat, { par: app.poste })], `${b.label} : ${msg}.`); setOuvert(null); };
  const importer = (source, m = 'pdf') => { setAttendu(source); setMode(m); setTour(tour + 1); setOuvert(null); requestAnimationFrame(() => zone.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); };
  const fini = () => { setAttendu(''); setTour((t) => t + 1); };
  return (
    <div className="scroll"><div className="caisse">
      <div className="h-row"><h1>Billetteries</h1><span className="hint">{resume(s)}</span></div>
      <div className="caisse-g">
        <section className="block" ref={zone}>
          <div className="h-row"><h2>Importer</h2><div className="seg">{[['pdf', 'PDF ou image'], ['sansnom', 'Ventes sans nom']].map(([k, t]) => <button key={k} className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>)}</div></div>
          <p className="hint">Pour {dateLabel(doc)}.{attendu && mode === 'pdf' && <> Document attendu : <b>{s.find((x) => x.source === attendu)?.label}</b>. <button className="lien" onClick={() => setAttendu('')}>Annuler</button></>}</p>
          {mode === 'pdf' ? <ImportPdf key={tour} app={app} attendu={attendu} onClose={fini} /> : <VentesSansNom key={tour} app={app} source={attendu} onClose={() => { setMode('pdf'); fini(); }} />}
        </section>
        <section className="block suivi" aria-label="Suivi des billetteries">
          <OuvrirTous fiches={fiches} />
          <ul className="suivi-l">{s.map((x) => (
            <li key={x.source} className={x.etat}>
              <IconeSite r={x.lien || { nom: x.label, source: x.source }} t={36} />
              <button className="suivi-nom" onClick={() => setOuvert(x.source)}><b>{nomDe(x)}</b><span className={`billet-etat ${x.etat}`}>{ETATS_BILLET[x.etat]}</span>
                <small>{[x.places > 0 && `${plural(x.places, 'place')}${x.sansNom === x.places ? ' sans nom' : ''}`, x.imports[0] && `dernier import ${quand(x.imports[0].le)}`].filter(Boolean).join(', ')}</small>
                {x.motifs.length > 0 && <small className="motif">{x.motifs[0]}{x.motifs.length > 1 && ` Et ${x.motifs.length - 1} autre${x.motifs.length > 2 ? 's' : ''}.`}</small>}</button>
              <span className="suivi-act">{x.lien && <LienSite r={x.lien} className="rond"><ExternalLink size={18} aria-label={`Ouvrir ${x.lien.nom}`} /></LienSite>}<button className="rond" aria-label={`Importer ${x.label}`} title="Importer un document" onClick={() => importer(x.source)}><FileUp size={18} aria-hidden="true" /></button></span>
            </li>
          ))}</ul>
        </section>
      </div>
      {autres.length > 0 && <section className="block"><h2>Sept prochains jours</h2><ul className="semaine">{autres.map((d) => { const v = suivi(d, fiches); return (
        <li key={d.id}><button className={d.id === doc.id ? 'on' : ''} aria-current={d.id === doc.id ? 'true' : undefined} onClick={() => app.open(d.id, 'billetteries')}><b>{dateLabel(d)}</b><span className="points" aria-hidden="true">{v.map((x) => <i key={x.source} className={x.etat} title={`${x.label} : ${ETATS_BILLET[x.etat]}`} />)}</span><small>{resume(v)}</small></button></li>
      ); })}</ul></section>}
      {b && <Sheet title={nomDe(b)} onClose={() => setOuvert(null)}>
        <p>{dateLabel(doc)} <span className={`billet-etat ${b.etat}`}>{ETATS_BILLET[b.etat]}</span></p>
        {b.motifs.length > 0 && (b.etat === 'averifier' || b.etat === 'erreur' ? <ul className="alert liste">{b.motifs.map((m) => <li key={m}>{m}</li>)}</ul> : <p className="hint">{b.motifs.join(' ')}</p>)}
        {b.places > 0 ? <>
          <p><b>{plural(b.places, 'place')}</b> : {[b.reservations && plural(b.reservations, 'réservation'), b.sansNom && `${plural(b.sansNom, 'place')} sans nom`].filter(Boolean).join(', ')}.</p>
          <table className="simple-t"><tbody>{CAT_KEYS.filter((c) => b.cats[c]).map((c) => <tr key={c}><td>{CATS[c].label}</td><td>{b.cats[c]}</td></tr>)}{b.montant !== null && app.peut('voir_montants') && <tr><td>Montant déclaré</td><td>{euro(b.montant)}</td></tr>}</tbody></table>
          {b.montant !== null && app.peut('voir_montants') && <p className="hint">Montant écrit par le revendeur. Ce n’est ni une recette nette, ni un paiement reçu.</p>}
        </> : <p className="hint">Aucune place de cette billetterie dans la séance. Cela ne veut pas dire qu’il n’y a pas de ventes.</p>}
        <div className="row"><button className="btn gold" onClick={() => importer(b.source)}>Importer un document</button>{b.source !== 'site' && <button className="btn" onClick={() => importer(b.source, 'sansnom')}>Saisir des quantités</button>}{b.lien && <LienSite r={b.lien} className="btn"><ExternalLink size={17} aria-hidden="true" />Ouvrir le site</LienSite>}</div>
        <h3>Noter à la main</h3>
        <div className="row">
          {b.places > 0 && b.etat !== 'reussi' && <button className="btn" onClick={() => noterEtat('reussi', 'vérifié')}>J’ai vérifié, tout est bon</button>}
          {!b.places && b.etat !== 'aucune' && <button className="btn" onClick={() => noterEtat('aucune', 'aucune vente')}>Je confirme : aucune vente</button>}
          {!b.places && b.etat !== 'indispo' && <button className="btn" onClick={() => noterEtat('indispo', 'non disponible')}>Site non disponible</button>}
          {b.le && b.etat !== 'attente' && <button className="btn" onClick={() => noterEtat('attente', 'remis en attente')}>Remettre en attente</button>}
        </div>
        {b.imports.length > 0 && <><h3>Imports</h3><ul className="simple">{b.imports.map((i, k) => <li key={k}><span>{i.nom}<small> {quand(i.le)}{i.par && `, ${i.par}`}</small></span><span>{[i.places !== undefined && plural(i.places, 'place'), i.ajoutees !== undefined && `${plural(i.ajoutees, 'nouvelle')}`, i.modifiees > 0 && plural(i.modifiees, 'modifiée')].filter(Boolean).join(', ')}</span></li>)}</ul></>}
      </Sheet>}
    </div></div>
  );
}
