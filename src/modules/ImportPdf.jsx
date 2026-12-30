import { useEffect, useState } from 'react';
import { CATS, CAT_KEYS } from '../core/venue.js';
import { SOURCES, dateLabel, plural, sum } from '../core/seance.js';
import { extraire, importer, interpreter, masquer, rapprocher } from '../core/importpdf.js';
import { classer, indicePrix, normaliser } from '../core/nomenclature.js';
import { contingentDe, court, poserContingent } from '../core/contingent.js';
import { BILLETTERIES, ETATS_BILLET, noter, suivi } from '../core/billetterie.js';
import { LienSite } from '../ui/Raccourcis.jsx';
import { Quantites, Recoupement, Revendeur, entiers } from '../ui/SansNom.jsx';

const ETAT = { nouveau: 'Nouvelle', modifie: 'Modifiée', identique: 'Déjà là', annule: 'Annulée', annule_inconnu: 'Annulée' };
const SUIVIES = new Set(BILLETTERIES);
const GENRE = {
  publique: 'C’est une page de vente ouverte au public, pas une liste de réservations. Rien à importer.',
  illisible: 'C’est un état des ventes sans aucun nom, mais ses quantités n’ont pas pu être lues. S’il concerne bien cette séance, recopiez-les dans « Ventes sans nom ». Rien n’est importé.',
  justificatif: 'C’est un justificatif qui couvre plusieurs séances. Il ne concerne pas une séance précise. Rien n’est importé.',
};
const QUOI = { commandes: 'commandes', places: 'places', montant: '€' };
const nombreDe = (c, v) => v.toLocaleString('fr-FR', c.quoi === 'montant' ? { minimumFractionDigits: 2 } : undefined);
const lisible = (f) => /^image\/(jpeg|png|webp)$|pdf$/i.test(f.type) || /\.(pdf|jpe?g|png|webp)$/i.test(f.name);

// Ce qui reste à vérifier après l'import, sans jamais recopier un nom
function reserves(l, plan, etat) {
  const m = [], garde = l.rows.filter((r) => r.garder && !r.annule).reduce((t, r) => t + r.n, 0);
  if (l.date && l.quandMeme) m.push('Le document porte une autre date que la séance.');
  if (etat) {
    if (l.etat.total !== null && sum(entiers(etat.n)) !== l.etat.total) m.push(`${sum(entiers(etat.n))} places importées, le document en annonce ${l.etat.total}.`);
    if (l.etat.montantDouteux) m.push('Montant mal lu sur le document.');
    return m;
  }
  for (const c of l.controles) if (c.quoi === 'places' ? garde !== c.annonce : !c.ok) m.push(c.quoi === 'places' ? `${garde} places gardées, le document en annonce ${c.annonce}.` : `${CATS[c.quoi]?.label || c.quoi[0].toUpperCase() + c.quoi.slice(1)} : ${c.lu.toLocaleString('fr-FR')} lu, ${c.annonce.toLocaleString('fr-FR')} annoncé.`);
  if (l.sansNom) m.push(`${plural(l.sansNom, 'ligne')} sans nom, non importée${l.sansNom > 1 ? 's' : ''}.`);
  const change = plan.lignes.filter((x) => x.etat === 'modifie' && x.r.garder).length, annule = plan.lignes.filter((x) => x.etat === 'annule').length;
  if (change && !l.modifs) m.push(`${plural(change, 'réservation')} modifiée${change > 1 ? 's' : ''} chez le revendeur, non appliquée${change > 1 ? 's' : ''}.`);
  if (annule) m.push(`${plural(annule, 'réservation')} annulée${annule > 1 ? 's' : ''} par le revendeur.`);
  if (plan.disparues.length) m.push(`${plural(plan.disparues.length, 'réservation')} de la séance absente${plan.disparues.length > 1 ? 's' : ''} du document.`);
  return m;
}
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// attendu : le revendeur choisi dans le panneau, proposé quand le document ne dit pas d'où il vient
export default function ImportPdf({ app, onClose, attendu = '', avecLiens }) {
  const [lus, setLus] = useState([]); // un élément par fichier
  const [occupe, setOccupe] = useState('');
  const [survol, setSurvol] = useState(false);
  const { doc, venue } = app, table = app.etat.fiches.categories?.data || {};
  const lire = async (files) => {
    for (const [i, f] of files.entries()) {
      const nom = f.name || 'Capture collée', rang = files.length > 1 ? `${i + 1} sur ${files.length}, ` : '';
      setOccupe(`Lecture ${rang}${nom}…`);
      let r;
      if (!lisible(f)) r = { refus: true };
      else {
        try {
          const { lignes, image } = await extraire(f, (k) => setOccupe(`Lecture de l’image ${rang}${Math.round(k * 100)} %`));
          const x = interpreter(lignes, { retenues: table, fichier: nom });
          r = { ...x, image, lignes, devine: !!x.source, source: x.source || attendu || (x.genre === 'etat' ? '' : 'autre'), vide: !lignes.length, rows: x.rows.map((y) => ({ ...y, garder: true })) };
        } catch (e) { console.error(e); r = { erreur: true }; }
      }
      const src = r.source && r.source !== 'autre' ? r.source : attendu, rate = r.erreur ? 'Le fichier n’a pas pu être ouvert.' : r.vide ? 'Aucun texte lu dans le document.' : r.genre === 'illisible' || (r.genre === 'liste' && !r.rows.length) ? 'Aucune réservation reconnue dans le document.' : '';
      // Un document raté laisse une trace, sans effacer une importation déjà réussie
      if (rate && SUIVIES.has(src) && !suivi(doc, app.etat.fiches).find((s) => s.source === src).places) app.agir([noter(app.etat.fiches, doc.id, src, 'erreur', { par: app.poste, motifs: [rate] })]);
      setLus((l) => [...l, { rows: [], controles: [], source: 'autre', nom, ...r }]);
    }
    setOccupe('');
  };
  useEffect(() => {
    const coller = (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); lire(f); } };
    addEventListener('paste', coller);
    return () => removeEventListener('paste', coller);
  });
  // Bouton utile sur tablette et téléphone, où il n'y a pas de clavier
  const presse = typeof navigator !== 'undefined' && !!navigator.clipboard?.read;
  const collerBouton = async () => {
    try {
      const f = [];
      for (const x of await navigator.clipboard.read()) { const t = x.types.find((k) => /^image\/(png|jpeg|webp)$/.test(k)); if (t) f.push(new File([await x.getType(t)], `Capture collée.${t.slice(6)}`, { type: t })); }
      if (f.length) lire(f); else app.say('Il n’y a pas d’image dans le presse-papiers.');
    } catch { app.say('Le navigateur n’a pas autorisé la lecture du presse-papiers. Collez avec le clavier, ou choisissez le fichier.'); }
  };
  const liens = avecLiens && suivi(doc, app.etat.fiches).filter((s) => s.configure);
  const maj = (i, patch) => setLus(lus.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const majLigne = (i, k, patch) => maj(i, { rows: lus[i].rows.map((r, j) => (j === k ? { ...r, ...patch } : r)) });
  // La catégorie suit l'origine choisie et les correspondances retenues, sauf correction à la main
  const lignesDe = (l) => l.rows.map((r) => ({ ...r, cat: r.choisi !== undefined ? r.choisi : r.libelle ? classer(r.libelle, l.source, table).cat : r.cat }));
  const choisirCat = (i, r, cat) => maj(i, { rows: lus[i].rows.map((x) => (x === lus[i].rows[r] || (lus[i].rows[r].libelle && x.libelle === lus[i].rows[r].libelle && !classer(x.libelle, lus[i].source, table).cat) ? { ...x, choisi: cat } : x)) });
  const plans = lus.map((l) => rapprocher(doc, lignesDe(l), l.source));
  // État des ventes : la catégorie dépend du revendeur (« CAT2 »), donc rien n'est réparti avant de l'avoir choisi
  const repartir = (l, source) => { const n = {}, inconnus = []; for (const c of l.etat?.cats || []) { const k = classer(c.libelle, source, table).cat; if (k) n[k] = (n[k] || 0) + c.n; else inconnus.push(c); } return { n, inconnus }; };
  const etats = lus.map((l) => (l.genre === 'etat' && !l.vide ? { ...repartir(l, l.source), ...(l.n ? { n: l.n } : {}) } : null));
  const autreDate = (l) => l.date && (l.date !== doc.date || (l.heure && doc.time && l.heure !== doc.time));
  const retenu = (l, x) => x.r.garder && (x.etat === 'nouveau' || (x.etat === 'modifie' && l.modifs));
  const bloque = lus.some((l, i) => (l.rows.length || etats[i]) && autreDate(l) && !l.quandMeme) || etats.some((e, i) => e && (!lus[i].source || !sum(entiers(e.n))));
  const sansNom = etats.reduce((t, e, i) => t + (e && lus[i].source ? sum(entiers(e.n)) : 0), 0);
  const pret = lus.reduce((t, l, i) => t + plans[i].lignes.filter((x) => retenu(l, x) && x.r.cat && x.r.n > 0).length, 0);
  // Rien de neuf, mais le document a bien été relu : on peut le noter
  const relu = lus.some((l, i) => l.rows.length && plans[i].lignes.some((x) => x.etat === 'identique'));
  const incomplet = lus.reduce((t, l, i) => t + plans[i].lignes.filter((x) => retenu(l, x) && (!x.r.cat || !x.r.n)).length, 0);
  const valider = () => {
    let d = doc, a = 0, m = 0, fiches = app.etat.fiches;
    const notes = [], motifs = {}, note = (source, lu, m) => { if (!SUIVIES.has(source)) return; (motifs[source] ||= []).push(...m); const o = noter(fiches, doc.id, source, motifs[source].length ? 'averifier' : 'reussi', { par: app.poste, lu, motifs: motifs[source] }); notes.push(o); fiches = { ...fiches, [o.id]: { data: { ...(fiches[o.id]?.supprimee ? {} : fiches[o.id]?.data), ...o.patch } } }; };
    lus.forEach((l, i) => { if (!l.rows.length) return; const res = reserves(l, plans[i], null), r = importer(d, venue, rapprocher(d, lignesDe(l), l.source).lignes.filter((x) => retenu(l, x)), l.source); d = r.doc; a += r.ajoutees; m += r.modifiees; note(l.source, { nom: l.nom, places: l.rows.filter((x) => x.garder && !x.annule).reduce((t, x) => t + x.n, 0), ajoutees: r.ajoutees, modifiees: r.modifiees }, res); });
    // Les quantités sans nom viennent après les listes nominatives du même revendeur, pour n'en garder que le reste
    lus.forEach((l, i) => { if (!etats[i]) return; const v = entiers(etats[i].n); d = poserContingent(d, venue, l.source, v, { total: l.etat.montant }); note(l.source, { nom: l.nom, places: sum(v) }, reserves(l, plans[i], etats[i])); });
    app.change(d, !a && !m && !sansNom ? 'Déjà à jour, relecture notée.' : [(a || !sansNom) && `${plural(a, 'réservation')} ajoutée${a > 1 ? 's' : ''}`, m && `${m} modifiée${m > 1 ? 's' : ''}`, sansNom && `${plural(sansNom, 'vente')} sans nom`].filter(Boolean).join(', ') + '.', notes);
    onClose();
  };
  const retenir = (l, libelle, cat) => { const k = normaliser(libelle), num = k.match(/\bcat [1-9]\b/)?.[0] || k; app.poser('reglages', 'categories', { [l.source]: { ...table[l.source], [num]: cat } }, `« ${libelle} » sera toujours lu ${CATS[cat].label} pour ${SOURCES[l.source].label}.`); };
  return (
    <div>
      {liens && <div className="liens-import">{liens.map((s) => <LienSite key={s.source} r={s.lien} className={`btn sm ${s.etat}`}><i title={ETATS_BILLET[s.etat]} />{s.lien.nom}</LienSite>)}</div>}
      <label className={`depot ${survol ? 'on' : ''}`} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={(e) => { e.preventDefault(); setSurvol(false); if (!occupe) lire([...e.dataTransfer.files]); }}>
        <b aria-live="polite">{occupe || 'Glissez les PDF ou les images ici'}</b><span>Touchez pour choisir des fichiers, ou collez une capture d’écran avec {MAC ? 'Cmd V' : 'Ctrl V'}. Tout est lu sur cet appareil, rien n’est envoyé.</span>
        <input type="file" accept="application/pdf,.pdf,image/jpeg,image/png,image/webp" multiple disabled={!!occupe} onChange={(e) => { lire([...e.target.files]); e.target.value = ''; }} />
      </label>
      {presse && <button className="btn coller" disabled={!!occupe} onClick={collerBouton}>Coller une capture</button>}
      {lus.map((l, i) => {
        const { lignes, disparues } = plans[i], modifs = lignes.filter((x) => x.etat === 'modifie' && x.r.garder);
        const libelles = [...new Map(lignes.filter((x) => x.r.choisi && x.r.libelle && classer(x.r.libelle, l.source, table).cat !== x.r.choisi).map((x) => [normaliser(x.r.libelle), x.r])).values()];
        const semblables = lignes.filter((x) => x.semblable && x.r.garder);
        return (
          <section key={i} className="block">
            <div className="h-row"><h3>{l.nom}</h3><button className="x" aria-label="Retirer ce fichier" onClick={() => setLus(lus.filter((_, j) => j !== i))}>×</button></div>
            {l.refus && <p className="alert">Ce type de fichier n’est pas lu. Il faut un PDF ou une image JPEG, PNG ou WebP.</p>}
            {l.erreur && <p className="alert">Ce fichier n’a pas pu être ouvert.</p>}
            {l.vide && <p className="alert">Aucun texte trouvé. L’image est peut-être trop petite ou trop floue.</p>}
            {GENRE[l.genre] && !l.vide && <p className="alert">{GENRE[l.genre]}</p>}
            {etats[i] && <>
              <p><b>État des ventes, sans aucun nom.</b> Document : {l.etat.cats.map((c) => `${c.libelle} : ${c.incomplet ? 'illisible' : c.n}`).join(', ')}.</p>
              <Revendeur value={l.source} onChange={(source) => maj(i, { source, n: undefined })} />
              {!l.source && <p className="alert">Le document ne dit pas de quel revendeur il vient. {l.etat.ressemble && `Sa présentation ressemble à celle de ${SOURCES[l.etat.ressemble].label}. `}Choisissez-le pour continuer.</p>}
              {autreDate(l) && <div className="alert"><p>Ce document concerne {dateLabel({ date: l.date, time: l.heure || '' })}. La séance ouverte est {dateLabel(doc)}.</p><label className="coche"><input type="checkbox" checked={!!l.quandMeme} onChange={(e) => maj(i, { quandMeme: e.target.checked })} />Importer quand même dans la séance ouverte</label></div>}
              {l.source && <>
                {!l.date && <p className="hint">Aucune date de séance trouvée dans ce document : vérifiez qu’il concerne bien {dateLabel(doc)}.</p>}
                {l.image && <p className="hint">Lu sur une image : comparez les quantités avec l’original.</p>}
                {l.etat.total !== null && <ul className="controles"><li className={sum(entiers(etats[i].n)) === l.etat.total ? 'ok' : 'ko'}>{sum(entiers(etats[i].n)) === l.etat.total ? '✓' : '✗'} {plural(sum(entiers(etats[i].n)), 'place')}{sum(entiers(etats[i].n)) !== l.etat.total && `, le document annonce ${l.etat.total}`}</li>{l.etat.montant !== null && <li className="ok">{l.etat.montant.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €</li>}{l.etat.montantDouteux && <li className="ko">✗ Montant mal lu, à vérifier</li>}</ul>}
                <Quantites n={etats[i].n} onChange={(n) => maj(i, { n })} />
                {!l.n && etats[i].inconnus.length > 0 && <p className="alert">Catégorie inconnue chez {court(l.source)} : {etats[i].inconnus.map((c) => `${c.libelle} (${c.n})`).join(', ')}. Ajoutez ces places dans la bonne case, ou réglez la correspondance dans Réglages.</p>}
                <Recoupement doc={doc} source={l.source} n={etats[i].n} />
              </>}
            </>}
            {l.genre === 'liste' && !l.vide && <>
              {l.rows.length > 0 && contingentDe(doc, l.source) && <p className="hint">{court(l.source)} a déjà {plural(sum(contingentDe(doc, l.source).n), 'place')} sans nom dans cette séance : ces réservations en seront retirées.</p>}
              <label className="f">Origine{!l.devine && ' (non reconnue, à choisir)'}<select value={l.source} onChange={(e) => maj(i, { source: e.target.value })}>{Object.entries(SOURCES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select></label>
              {l.rows.length > 0 && <>
                {autreDate(l) && <div className="alert"><p>Ce document concerne {dateLabel({ date: l.date, time: l.heure || '' })}. La séance ouverte est {dateLabel(doc)}.</p><label className="coche"><input type="checkbox" checked={!!l.quandMeme} onChange={(e) => maj(i, { quandMeme: e.target.checked })} />Importer quand même dans la séance ouverte</label></div>}
                {!l.date && <p className="hint">Aucune date de séance trouvée dans ce document : vérifiez qu’il concerne bien {dateLabel(doc)}.</p>}
                {l.image && <p className="hint">Lu sur une image : comparez les nombres et les noms avec l’original.</p>}
                {l.controles.length > 0 && <ul className="controles">{l.controles.map((c) => <li key={c.quoi} className={c.ok ? 'ok' : 'ko'}>{c.ok ? '✓' : '✗'} {CATS[c.quoi]?.label || ''} {nombreDe(c, c.lu)} {QUOI[c.quoi] || ''}{!c.ok && `, le document annonce ${nombreDe(c, c.annonce)}`}</li>)}</ul>}
                {l.controles.some((c) => !c.ok) && <p className="alert">Les totaux ne correspondent pas au document. Vérifiez les lignes avant de valider.</p>}
                <div className="defile"><table className="lu"><thead><tr><th></th><th>Nom</th><th>Pers.</th><th>Catégorie</th><th>Numéro</th><th>État</th></tr></thead>
                  <tbody>{lignes.map(({ r, etat, avant }, k) => {
                    const inconnu = etat !== 'identique' && !r.cat, indice = inconnu && r.montant && r.n ? indicePrix(r.montant / r.n, l.source) : null;
                    return (
                      <tr key={k} className={!r.garder ? 'off' : retenu(l, { r, etat }) && (!r.cat || !r.n) ? 'pb' : r.doute ? 'doute' : ''}>
                        <td><input type="checkbox" aria-label={`Garder ${r.nom}`} checked={r.garder} onChange={(e) => majLigne(i, k, { garder: e.target.checked })} /></td>
                        <td><input aria-label="Nom" value={r.nom} onChange={(e) => majLigne(i, k, { nom: e.target.value })} /></td>
                        <td><input aria-label="Personnes" type="number" min="0" value={r.n || ''} onChange={(e) => majLigne(i, k, { n: Math.floor(+e.target.value) || 0 })} /></td>
                        <td><select aria-label="Catégorie" value={r.cat || ''} onChange={(e) => choisirCat(i, k, e.target.value || null)}><option value="">À choisir</option>{CAT_KEYS.map((c) => <option key={c} value={c}>{CATS[c].label}</option>)}</select>{inconnu && r.libelle && <small>« {r.libelle} »{indice && `, le prix fait penser à ${CATS[indice].label}`}</small>}</td>
                        <td>{r.ref}</td><td>{ETAT[etat]}{etat === 'modifie' && <small> avant : {avant}</small>}{r.doute && <small> à relire</small>}</td>
                      </tr>
                    );
                  })}</tbody></table></div>
                {libelles.map((r) => <p key={r.libelle} className="retenir"><button className="btn sm" onClick={() => retenir(l, r.libelle, r.choisi)}>Toujours lire « {r.libelle} » comme {CATS[r.choisi].label}</button></p>)}
                {modifs.length > 0 && <label className="coche"><input type="checkbox" checked={!!l.modifs} onChange={(e) => maj(i, { modifs: e.target.checked })} />Appliquer {plural(modifs.length, 'modification')} à des réservations déjà placées ({modifs.map((x) => x.g.name).join(', ')}). Leurs places peuvent changer.</label>}
                {semblables.length > 0 && <p className="hint">Même nom déjà dans la séance : {semblables.map((x) => `${x.r.nom} (${SOURCES[x.semblable.source].label})`).join(', ')}. Ce sera une réservation séparée ; décochez la ligne si c’est la même.</p>}
                {l.sansNom > 0 && <p className="alert">{plural(l.sansNom, 'ligne')} avec des places mais sans nom : non importée{l.sansNom > 1 ? 's' : ''}, voir plus bas.</p>}
              </>}
              {!l.rows.length && <p className="alert">Aucune réservation reconnue dans ce document.</p>}
              {lignes.some((x) => x.etat === 'annule') && <p className="alert">Annulées par le revendeur, à supprimer vous-même si vous le confirmez : {lignes.filter((x) => x.etat === 'annule').map((x) => x.g.name).join(', ')}.</p>}
              {disparues.length > 0 && l.rows.length > 0 && <p className="alert">Dans la séance mais absentes de cette liste : {disparues.map((g) => g.name).join(', ')}. Rien n’est supprimé.</p>}
            </>}
            {l.ignorees?.length > 0 && <details className="more"><summary>{plural(l.ignorees.length, 'ligne')} non utilisée{l.ignorees.length > 1 ? 's' : ''}</summary>{l.ignorees.slice(0, 60).map((t, k) => <small key={k} className="brut">{t}</small>)}</details>}
            {l.lignes?.length > 0 && <details className="more"><summary>Ce document est mal lu ?</summary><p className="hint">Ce fichier texte décrit sa mise en page avec les noms, numéros et montants remplacés par des x et des 9. Il suffit pour corriger la lecture.</p><button className="btn sm" onClick={() => app.telecharger('structure du document.txt', masquer(l.lignes), 'text/plain')}>Télécharger la structure sans les noms</button></details>}
          </section>
        );
      })}
      {incomplet > 0 && <p className="alert">{plural(incomplet, 'ligne')} sans catégorie ou sans nombre : complétez ou décochez.</p>}
      {lus.some((l, i) => l.rows.length || etats[i]) && <button className="btn gold big" disabled={!(pret || sansNom || relu) || incomplet > 0 || bloque || !!occupe} onClick={valider}>{etats.some((e, i) => e && !lus[i].source) ? 'Choisissez d’abord le revendeur' : pret || sansNom ? `Ajouter et placer ${[pret && plural(pret, 'réservation'), sansNom && `${plural(sansNom, 'vente')} sans nom`].filter(Boolean).join(' et ')}` : relu ? 'Déjà à jour : noter la relecture' : 'Rien de nouveau à ajouter'}</button>}
    </div>
  );
}
