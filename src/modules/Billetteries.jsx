import { useState } from 'react';
import { CATS, CAT_KEYS } from '../core/venue.js';
import { dateLabel, plural, today } from '../core/seance.js';
import { euro } from '../core/types.js';
import { BILLETTERIES, ETATS_BILLET, noter, semaine, suivi } from '../core/billetterie.js';
import Sheet from '../ui/Sheet.jsx';

const quand = (iso) => { const d = new Date(iso), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `aujourd’hui à ${h}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${h}`; };
export default function Billetteries({ app }) {
  const [ouvert, setOuvert] = useState(null); // { id, source }
  const seances = semaine(app.docs, today()), fiches = app.etat.fiches;
  const doc = ouvert && seances.find((d) => d.id === ouvert.id), b = doc && suivi(doc, fiches).find((x) => x.source === ouvert.source);
  return (
    <div className="scroll"><div className="narrow">
      <h1>Billetteries</h1>
      <p className="hint">Les séances des sept prochains jours. Touchez une billetterie pour noter que vous l’avez regardée. Une source manquante n’empêche pas de placer les autres.</p>
      {!seances.length && <p className="hint">Aucune séance dans les sept prochains jours.</p>}
      {seances.map((d) => {
        const s = suivi(d, fiches), vues = s.filter((x) => x.etat === 'verifie' || x.etat === 'aucune').length;
        return (
          <section key={d.id} className="block">
            <div className="h-row"><h2>{dateLabel(d)}</h2><span className="hint">{vues} sur {BILLETTERIES.length} vérifiées</span></div>
            <div className="billets">{s.map((x) => (
              <button key={x.source} className={`billet ${x.etat}`} onClick={() => setOuvert({ id: d.id, source: x.source })}>
                <b>{x.label}</b><span className="billet-etat">{ETATS_BILLET[x.etat]}</span>
                <small>{x.places ? `${plural(x.places, 'place')}${x.sansNom === x.places ? ' sans nom' : x.sansNom ? `, dont ${x.sansNom} sans nom` : ''}` : x.etat === 'averifier' ? 'Rien d’importé' : 'Aucune place'}{x.le && x.etat !== 'averifier' && <><br />{quand(x.le)}</>}</small>
              </button>
            ))}</div>
          </section>
        );
      })}
      {b && <Sheet title={b.label} onClose={() => setOuvert(null)}>
        <p>{dateLabel(doc)}</p>
        <div className="seg serre">{Object.entries(ETATS_BILLET).map(([k, t]) => <button key={k} className={b.etat === k ? 'on' : ''} aria-pressed={b.etat === k} disabled={k === 'aucune' && b.places > 0} onClick={() => app.agir([noter(fiches, doc.id, b.source, k, { par: app.poste })], `${b.label} : ${t.toLowerCase()}.`)}>{t}</button>)}</div>
        {b.places > 0 ? <>
          <p><b>{plural(b.places, 'place')}</b> : {[b.reservations && plural(b.reservations, 'réservation'), b.sansNom && `${plural(b.sansNom, 'place')} sans nom`].filter(Boolean).join(', ')}.</p>
          <table className="simple-t"><tbody>{CAT_KEYS.filter((c) => b.cats[c]).map((c) => <tr key={c}><td>{CATS[c].label}</td><td>{b.cats[c]}</td></tr>)}{b.montant !== null && <tr><td>Montant déclaré</td><td>{euro(b.montant)}</td></tr>}</tbody></table>
        </> : <p className="hint">Aucune place de cette billetterie dans la séance.</p>}
        <div className="row"><button className="btn gold" onClick={() => app.open(doc.id, 'accueil', 'importer')}>Importer un document</button><button className="btn" onClick={() => app.open(doc.id, 'accueil')}>Voir la séance</button></div>
        {b.imports.length > 0 && <><h3>Imports</h3><ul className="simple">{b.imports.map((i, k) => <li key={k}><span>{i.nom}<small> {quand(i.le)}{i.par && `, ${i.par}`}</small></span><span>{[i.places !== undefined && plural(i.places, 'place'), i.ajoutees !== undefined && `${plural(i.ajoutees, 'nouvelle')}`, i.modifiees > 0 && plural(i.modifiees, 'modifiée')].filter(Boolean).join(', ')}</span></li>)}</ul></>}
      </Sheet>}
    </div></div>
  );
}
