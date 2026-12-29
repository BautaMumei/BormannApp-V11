// Page ouverte par le client avec son lien. Tout le plan est dans le lien : la page ne contacte pas la base.
import { useEffect, useState } from 'react';
import { deplierPlan } from './core/amenagement.js';
import { getVenue } from './core/venue.js';
import { jourTexte } from './core/types.js';
import { Dialogues } from './ui/dialogue.jsx';
import PlanEditeur from './ui/PlanEditeur.jsx';
import Sheet from './ui/Sheet.jsx';

const venue = getVenue();
export default function ClientPlan({ texte }) {
  const [d] = useState(() => texte && deplierPlan(texte));
  const [envoi, setEnvoi] = useState(null);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);
  useEffect(() => { if (!msg) return undefined; const t = setTimeout(() => setMsg(''), 7000); return () => clearTimeout(t); }, [msg]);
  if (!d) return <div className="connexion nuit"><div><img src="./logo.png" width="150" height="150" alt="Cirque Bormann Moreno" /><h1>Plan de salle</h1><p>{texte ? 'Ce lien est incomplet. Ouvrez-le en entier depuis le message d’origine, ou demandez-en un nouveau au cirque.' : 'Ce lien n’est plus valable. Demandez le plan au cirque.'}</p></div></div>;
  const fichier = async (quoi) => { setOccupe(true); try { const m = await import('./core/pdf.js'); await (quoi === 'pdf' ? m.planPdf : m.planImage)({ ...envoi, groupes: true }); setEnvoi(null); } catch { setMsg('Le fichier n’a pas pu être créé.'); } finally { setOccupe(false); } };
  return (
    <div className="client-page">
      <header className="top"><span className="marque"><img src="./logo.png" width="46" height="46" alt="" /><b>Bormann</b></span><span className="client-titre">Votre plan de salle{d.date ? `, ${jourTexte(d.date, true)}` : ''}</span></header>
      <PlanEditeur lecture venue={venue} lieu={d.lieu} titre={d.titre || 'Votre événement'} date={d.date} pax={d.pax} depart={d.plan} onExporter={setEnvoi} />
      {envoi && <Sheet title="Télécharger le plan" onClose={() => setEnvoi(null)}><div className="g-menu"><button className="btn gold" disabled={occupe} onClick={() => fichier('pdf')}>PDF, à imprimer</button><button className="btn" disabled={occupe} onClick={() => fichier('image')}>Image</button></div></Sheet>}
      <Dialogues />
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}
