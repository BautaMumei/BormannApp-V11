// Plan de salle d'un événement : éditeur, puis envoi au client d'un plan terminé (lien en lecture seule, PDF ou image)
import { useState } from 'react';
import { ANCIEN, aConvertir, lireLieu, lirePlace, lirePlan, nettoyer, plierPlan } from '../core/amenagement.js';
import PlanEditeur from '../ui/PlanEditeur.jsx';
import Sheet from '../ui/Sheet.jsx';

export default function Amenagement({ app, id, onClose }) {
  const f = app.fiche(id), lieu = lirePlace(app.fiche('place')), ancien = lireLieu(app.fiche('lieu'), ANCIEN);
  // Les plans et modèles d'avant la correction des dimensions sont convertis à la lecture ; rien n'est réécrit sans un enregistrement
  const [aRevoir] = useState(() => !!f.plan && aConvertir(nettoyer({ ref: 0, ...f.plan }), ancien));
  const [envoi, setEnvoi] = useState(null); // le plan tel qu'il est à l'écran
  const [groupes, setGroupes] = useState(false);
  const [occupe, setOccupe] = useState('');
  const lien = envoi && `${location.origin}${location.pathname}#plan=${plierPlan({ ...envoi, groupes })}`;
  const copier = async () => { try { await navigator.clipboard.writeText(lien); app.say('Lien copié.'); } catch { app.say('Copie refusée : sélectionnez le lien à la main.'); } };
  const partager = async () => { try { await navigator.share({ title: `Plan de salle, ${f.titre}`, url: lien }); } catch { /* partage fermé */ } };
  const fichier = async (quoi) => { setOccupe(quoi); try { const m = await import('../core/pdf.js'); await (quoi === 'pdf' ? m.planPdf : m.planImage)({ ...envoi, groupes }); } catch (e) { console.error(e); app.say('Le fichier n’a pas pu être créé.'); } finally { setOccupe(''); } };
  const aDesGroupes = envoi?.plan.objets.some((o) => o.groupe);
  return (
    <>
      <PlanEditeur venue={app.venue} lieu={lieu} titre={f.titre} date={f.date} pax={f.pax} depart={f.plan && lirePlan(f.plan, ancien, lieu)} converti={aRevoir} modeles={app.liste('config').map((c) => ({ ...c, plan: lirePlan(c.plan, ancien, lieu) }))} onRetour={onClose} onExporter={setEnvoi}
        onEnregistrer={(plan) => app.poser('evenement', id, { plan }, 'Plan de salle enregistré.')}
        onModele={(titre, plan) => app.poser('config', null, { titre, plan }, 'Configuration enregistrée comme modèle.')} onOterModele={(x) => app.effacer('config', x, 'Modèle supprimé.')}
        onLieu={(k, p) => app.poser('reglages', 'place', { [k]: { ...app.fiche('place')?.[k], ...p } }, 'Espace réglé pour tous les événements.')} />
      {envoi && (
        <Sheet title="Envoyer le plan au client" onClose={() => setEnvoi(null)}>
          <p>Le client voit le plan tel qu’il est maintenant. Il ne peut rien modifier.</p>
          {aDesGroupes && <label className="check"><input type="checkbox" checked={groupes} onChange={(e) => setGroupes(e.target.checked)} />Montrer les noms des groupes aux tables</label>}
          <h3>Par un lien</h3>
          <input className="link" readOnly value={lien} aria-label="Lien pour le client" onFocus={(e) => e.target.select()} />
          <div className="row"><button className="btn gold" onClick={copier}>Copier le lien</button>{navigator.share && <button className="btn" onClick={partager}>Partager</button>}<a className="btn" href={`mailto:?subject=${encodeURIComponent(`Plan de salle, ${f.titre}`)}&body=${encodeURIComponent(`Bonjour,\n\nVoici le plan de salle que nous avons préparé pour votre événement :\n${lien}\n\nCirque Bormann`)}`}>Préparer un e-mail</a></div>
          <p className="hint">Le plan est contenu dans le lien : il ne donne accès à rien d’autre. Si vous changez le plan, envoyez un nouveau lien ; l’ancien continue de montrer l’ancienne version.</p>
          <h3>Par un fichier</h3>
          <div className="row"><button className="btn" disabled={!!occupe} onClick={() => fichier('pdf')}>{occupe === 'pdf' ? 'Préparation…' : 'Télécharger le PDF'}</button><button className="btn" disabled={!!occupe} onClick={() => fichier('image')}>{occupe === 'image' ? 'Préparation…' : 'Télécharger l’image'}</button></div>
        </Sheet>
      )}
    </>
  );
}
