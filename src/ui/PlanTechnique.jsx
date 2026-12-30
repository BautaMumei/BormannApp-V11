// Plan général de la place : regarder, mesurer, préparer des câbles, corriger les dimensions. Même dessin et mêmes mètres que l'éditeur événementiel.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ESPACES, LIEU, PRECISIONS, TOILE, cadre, lirePlace, metre, planVide } from '../core/amenagement.js';
import { CABLES, GENRES, UNITES, accrocher, aPrevoir, aire, angle, cable, directe, droit, ecrire, ecrireAire, lireTrace, longueur, nomCable, pasEchelle, pasGrille, reperes, resultat, segments, totaux } from '../core/mesures.js';
import { plural } from '../core/seance.js';
import { prefs } from '../core/local.js';
import { confirmer } from './dialogue.jsx';
import Dessin from './Dessin.jsx';
import { useVue } from './vue.js';

const TOUT = Object.keys(ESPACES), ESTIME = 'Plan juste à 50 cm près environ. Avant de couper un câble ou de fabriquer un décor, vérifiez au mètre.';
const COULEUR = { distance: '#ecb84f', surface: '#8fd694', angle: '#f29ac0' };
const couleur = (t) => (t.genre === 'cable' ? (CABLES[t.type] || CABLES.autre).couleur : COULEUR[t.genre]);
const AIDE = { distance: 'Touchez deux points ou plus.', surface: 'Touchez les coins de la zone, dans l’ordre.', angle: 'Touchez trois points : l’angle est au deuxième.', cable: 'Touchez le départ, les virages, puis l’arrivée.' };

export default function PlanTechnique({ app, onglets }) {
  const u = metre(), place = app.fiche('place'), lieu = useMemo(() => lirePlace(place), [place]);
  const traces = app.liste('trace').map(lireTrace).filter((t) => t.points.length > 1).sort((a, b) => (a.titre || '').localeCompare(b.titre || '', 'fr', { numeric: true }));
  const [opt, setOpt] = useState(() => ({ grille: true, cotes: true, gradins: false, mesures: true, accroche: true, unite: 'm', ...prefs.get('technique') }));
  const [outil, setOutil] = useState(null), [draft, setDraft] = useState(null), [choix, setChoix] = useState(null), [vise, setVise] = useState(null);
  const depart = useRef(null), svg = useRef(null), geste = useRef(null), doigts = useRef(new Map()), minuteur = useRef(0);
  const plan = useMemo(() => { const p = planVide(); return { ...p, espaces: TOUT, zones: opt.gradins ? p.zones : Object.fromEntries(app.venue.sectors.map((s) => [s.id, 'retire'])) }; }, [opt.gradins, app.venue]);
  const tout = useMemo(() => cadre(TOUT, lieu), [lieu]), { vue, setVue, point, zoomer, deplacer, px } = useVue(svg, tout, 24);
  const rep = useMemo(() => reperes(lieu, opt.mesures ? traces.filter((t) => t.id !== draft?.id) : []), [lieu, opt.mesures, app.etat.fiches, draft?.id]);
  const regler = (k, v) => { const o = { ...opt, [k]: v }; setOpt(o); prefs.set('technique', o); };
  const dit = (m) => ecrire(m, opt.unite), pm = u / px; // taille d'un mètre à l'écran, en pixels

  const prendre = (g) => { setOutil(g); setChoix(null); setVise(null); setDraft(g && { genre: g, points: [], titre: '', ...(g === 'cable' ? { type: 'dmx', autre: '', depart: '', arrivee: '', vertical: 0, marge: 10 } : {}) }); };
  const quitter = async (g = null) => { if (draft?.points.length > 1 && draft !== depart.current && !await confirmer('Cette mesure n’est pas enregistrée. L’effacer ?', 'Effacer', true)) return; prendre(g); };
  const fini = draft && resultat(draft, opt.unite) !== '';
  const enregistrer = () => {
    const { id, ...d } = draft, n = traces.filter((t) => t.genre === d.genre).length + 1, titre = d.titre.trim() || (d.genre === 'cable' ? [d.depart, d.arrivee].filter(Boolean).join(' vers ') : '') || `${GENRES[d.genre]} ${n}`;
    app.poser('trace', id || null, { ...d, titre, points: d.points.map((p) => p.map((v) => Math.round(v * 100) / 100)) }, `${titre} : ${resultat(d, opt.unite)}, enregistré.`); prendre(null);
  };
  const ajuster = (e, sans = -1) => {
    const b = point(e), p = [b.x / u, b.y / u], avant = draft?.points[sans < 0 ? draft.points.length - 1 : sans - 1];
    if (e.shiftKey && avant) return { p: droit(avant, p), nom: '' };
    return (opt.accroche && accrocher(p, { ...rep, points: [...rep.points, ...(draft?.points || []).filter((_, i) => i !== sans && draft.points.length > 2 && i === 0).map((q) => ({ p: q, nom: 'Premier point' }))] }, ((e.pointerType === 'mouse' ? 12 : 20) * px) / u)) || { p, nom: '' };
  };
  const poserPoint = (p) => setDraft((d) => (d.genre === 'angle' && d.points.length > 2 ? d : { ...d, points: [...d.points, p] }));

  const bas = (e) => {
    if (e.button) return;
    svg.current.setPointerCapture(e.pointerId); doigts.current.set(e.pointerId, [e.clientX, e.clientY]); clearTimeout(minuteur.current);
    if (doigts.current.size > 1) { geste.current = { pince: true }; setVise(null); return; }
    const p = point(e), g = (geste.current = { p, cx: e.clientX, cy: e.clientY, bouge: false, trace: e.target.closest('[data-trace]')?.dataset.trace, espace: e.target.closest('[data-espace]')?.dataset.espace });
    if (!draft) return;
    const pres = draft.points.map((q, i) => [Math.hypot(q[0] * u - p.x, q[1] * u - p.y) / px, i]).filter(([d]) => d < (e.pointerType === 'mouse' ? 11 : 24)).sort((a, b) => a[0] - b[0])[0];
    if (pres) { g.i = pres[1]; g.avant = draft.points; return; }
    // Au doigt, rester appuyé ouvre la loupe pour viser juste
    const ev = { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType };
    if (e.pointerType !== 'mouse') minuteur.current = setTimeout(() => { g.vise = true; setVise({ ...ajuster(ev), doigt: true, cx: ev.clientX, cy: ev.clientY }); }, 220);
  };
  const glisse = (e) => {
    const g = geste.current, avant = doigts.current.get(e.pointerId);
    if (!g) { if (draft && e.pointerType === 'mouse') setVise(ajuster(e)); return; }
    if (!avant) return;
    if (g.pince) {
      const autre = [...doigts.current].find(([id]) => id !== e.pointerId)?.[1];
      if (autre) { const a = Math.hypot(avant[0] - autre[0], avant[1] - autre[1]), b = Math.hypot(e.clientX - autre[0], e.clientY - autre[1]); if (b > 5) zoomer(a / b, point({ clientX: (e.clientX + autre[0]) / 2, clientY: (e.clientY + autre[1]) / 2 })); }
      doigts.current.set(e.pointerId, [e.clientX, e.clientY]); return;
    }
    const loin = Math.hypot(e.clientX - g.cx, e.clientY - g.cy) > 6;
    if (g.vise || (g.i !== undefined && (g.bouge || loin))) {
      g.bouge = true; const v = ajuster(e, g.i ?? -1); setVise({ ...v, doigt: e.pointerType !== 'mouse', cx: e.clientX, cy: e.clientY });
      if (g.i !== undefined) setDraft((d) => ({ ...d, points: d.points.map((q, i) => (i === g.i ? v.p : q)) }));
      return;
    }
    if (!g.bouge && !loin) return;
    clearTimeout(minuteur.current); g.bouge = true; deplacer(g.p, point(e));
  };
  const haut = (e) => {
    const g = geste.current; doigts.current.delete(e.pointerId); clearTimeout(minuteur.current);
    if (doigts.current.size) return;
    geste.current = null;
    if (!g || g.pince) return;
    if (e.type === 'pointercancel') { setVise(null); if (g.avant) setDraft((d) => ({ ...d, points: g.avant })); return; }
    if (draft) { if (g.i === undefined && (g.vise || !g.bouge)) poserPoint(ajuster(e).p); if (e.pointerType !== 'mouse') setVise(null); return; }
    if (!g.bouge) setChoix(g.trace ? { trace: g.trace } : g.espace ? { espace: g.espace } : null);
  };
  useEffect(() => {
    const t = (e) => {
      if (!draft || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
      if (e.key === 'Escape') quitter(); else if (e.key === 'Backspace' && draft.points.length) { e.preventDefault(); setDraft({ ...draft, points: draft.points.slice(0, -1) }); } else if (e.key === 'Enter' && fini && document.activeElement?.tagName !== 'BUTTON') enregistrer();
    };
    addEventListener('keydown', t); return () => removeEventListener('keydown', t);
  });

  const f = (t) => t * px, choisi = choix?.trace && traces.find((t) => t.id === choix.trace), cle = choix?.espace, struct = cle && (cle === 'chapiteau' ? null : lieu[cle] || lieu.batiments.find((b) => b.cle === cle));
  const Etiquette = ({ x, y, t, c = '#fff', gros }) => <text className="tk-txt" x={x * u} y={y * u} dy=".35em" style={{ fontSize: f(gros ? 15 : 12.5), strokeWidth: f(4), fill: c }}>{t}</text>;
  const Trace = ({ t, vif, enCours }) => {
    const c = couleur(t), ferme = t.genre === 'surface' && t.points.length > 2, d = `M${t.points.map(([x, y]) => `${x * u} ${y * u}`).join('L')}${ferme ? 'Z' : ''}`, s = segments(t.points, ferme), n = t.points.length;
    const cx = t.points.reduce((a, p) => a + p[0], 0) / n, cy = t.points.reduce((a, p) => a + p[1], 0) / n, [ax, ay] = t.genre === 'angle' && t.points[1] ? t.points[1] : t.points[Math.floor((n - 1) / 2)];
    return (
      <g data-trace={enCours ? undefined : t.id} className="tk-trace">
        {!enCours && <path d={d} fill={ferme ? 'transparent' : 'none'} stroke="transparent" strokeWidth={f(22)} />}
        <path d={d} fill={ferme ? c : 'none'} fillOpacity=".16" stroke={c} strokeWidth={f(vif ? 3.5 : 2.2)} strokeLinejoin="round" strokeLinecap="round" />
        {t.points.map(([x, y], i) => <circle key={i} cx={x * u} cy={y * u} r={f(vif ? 6 : 3.5)} fill={vif ? '#fff' : c} stroke={c} strokeWidth={f(2.5)} />)}
        {vif && t.genre !== 'angle' && s.length > 1 && s.map((l, i) => { const a = t.points[i], b = t.points[(i + 1) % n]; return l / px * u > 46 && <Etiquette key={i} x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2} t={dit(l)} />; })}
        {(!vif || s.length === 1 || t.genre !== 'distance') && resultat(t, opt.unite) && (t.genre === 'surface' ? <Etiquette x={cx} y={cy + f(18) / u} t={resultat(t, opt.unite)} c={c} gros={vif} /> : t.genre === 'angle' ? <Etiquette x={ax} y={ay - f(18) / u} t={resultat(t, opt.unite)} c={c} gros={vif} /> : s.length === 1 || !vif ? <Etiquette x={(ax + (t.points[Math.floor((n - 1) / 2) + 1] || t.points[n - 1])[0]) / 2} y={(ay + (t.points[Math.floor((n - 1) / 2) + 1] || t.points[n - 1])[1]) / 2 - f(12) / u} t={resultat(t, opt.unite)} c={c} gros={vif} /> : null)}
      </g>
    );
  };
  const fond = useMemo(() => <Dessin venue={app.venue} plan={plan} lieu={lieu} espace={cle} />, [app.venue, plan, lieu, cle]);
  const signe = { estime: '≈ ', inconnu: '? ', mesure: '', confirme: '' };
  // Cote posée du côté opposé au chapiteau, là où il y a de la place. Les petits locaux attendent qu'on s'approche.
  const Cote = ({ e }) => {
    const w = e.w * u, h = e.h * u, m = f(11), a = (-(e.r || 0) * Math.PI) / 180, sx = e.x * Math.cos(a) - e.y * Math.sin(a) > 0.5 ? 1 : -1, sy = e.x * Math.sin(a) + e.y * Math.cos(a) < 0 ? -1 : 1, X = sx * (w / 2 + m), Y = sy * (h / 2 + m), st = { fontSize: f(12), strokeWidth: f(3) };
    if (e.w < 5 && pm < 12) return null;
    return (
      <g className="tk-cote" transform={`translate(${e.x * u} ${e.y * u}) rotate(${e.r || 0})`} style={{ strokeWidth: f(1) }}>
        {w / px > 44 && <><path d={`M${-w / 2} ${Y}H${w / 2}M${-w / 2} ${Y - f(4)}v${f(8)}M${w / 2} ${Y - f(4)}v${f(8)}`} /><text y={Y} dy={sy < 0 ? '-.5em' : '1.25em'} style={st}>{signe[e.precision]}{dit(e.w)}</text></>}
        {h / px > 44 && <><path d={`M${X} ${-h / 2}V${h / 2}M${X - f(4)} ${-h / 2}h${f(8)}M${X - f(4)} ${h / 2}h${f(8)}`} /><text transform={`translate(${X} 0) rotate(-90)`} dy={sx < 0 ? '-.5em' : '1.25em'} style={st}>{signe[e.precision]}{dit(e.h)}</text></>}
      </g>
    );
  };
  const g = pasGrille(pm), boite = svg.current?.getBoundingClientRect(), VW = (boite?.width || 1) * px, VH = (boite?.height || 1) * px, X0 = vue.x + vue.w / 2 - VW / 2, Y0 = vue.y + vue.h / 2 - VH / 2;
  const lignes = (pas) => { const l = []; for (let x = Math.ceil(X0 / u / pas) * pas; x * u < X0 + VW; x += pas) l.push(`M${x * u} ${Y0}v${VH}`); for (let y = Math.ceil(Y0 / u / pas) * pas; y * u < Y0 + VH; y += pas) l.push(`M${X0} ${y * u}h${VW}`); return l.join(''); };
  const ech = pasEchelle(pm), actif = draft || choisi, boites = ['sas', 'hall', 'annexe', 'terrain1', 'terrain2'].map((k) => lieu[k]).concat(lieu.batiments);
  const loupe = vise?.doigt && boite && { gauche: vise.cx - boite.left > boite.width / 2, r: (46 * px) / 2.2 };
  const maj = (p) => setDraft({ ...draft, ...p });
  const majLieu = (p) => app.poser('reglages', 'place', { [cle]: { ...place?.[cle], ...p } }, 'Dimensions du site corrigées, aussi pour les événements.');
  const Resultats = ({ t }) => { const c = t.genre === 'cable' && cable(t), s = segments(t.points, t.genre === 'surface'), a = t.genre === 'angle' && angle(t.points); return (
    <dl className="tk-res">
      {c && <><dt>En ligne droite</dt><dd>{dit(c.direct)}</dd><dt>Parcours dessiné</dt><dd>{dit(c.horizontal)}</dd><dt>Montées et descentes</dt><dd>{dit(c.vertical)}</dd><dt>Marge de {c.marge.toLocaleString('fr-FR')} %</dt><dd>{dit(c.total - c.parcours)}</dd><dt className="fort">À prévoir</dt><dd className="fort">{dit(aPrevoir(t))}</dd></>}
      {t.genre === 'distance' && <><dt className="fort">Longueur</dt><dd className="fort">{dit(longueur(t.points))}</dd>{t.points.length > 2 && <><dt>En ligne droite</dt><dd>{dit(directe(t.points))}</dd></>}</>}
      {t.genre === 'surface' && t.points.length > 2 && <><dt className="fort">Surface</dt><dd className="fort">{ecrireAire(aire(t.points))}</dd><dt>Périmètre</dt><dd>{dit(longueur(t.points, true))}</dd></>}
      {a !== false && a !== null && <><dt className="fort">Angle</dt><dd className="fort">{Math.round(a)}°</dd></>}
      {t.genre !== 'angle' && s.length > 1 && <><dt>Tronçons</dt><dd>{s.map(dit).join(', ')}</dd></>}
    </dl>); };
  const tot = totaux(traces);

  return (
    <div className="amenagement technique">
      <div className="am-tete">{onglets}</div>
      <div className="am-vues">
        <div className="seg defile" role="group" aria-label="Outils">{[[null, 'Voir'], ...Object.entries(GENRES)].map(([k, t]) => <button key={t} className={outil === k ? 'on' : ''} aria-pressed={outil === k} onClick={() => outil !== k && quitter(k)}>{t}</button>)}</div>
        <div className="puces">{[['grille', 'Grille'], ['cotes', 'Dimensions'], ['gradins', 'Sièges'], ['mesures', 'Mesures enregistrées'], ['accroche', 'Accrochage']].map(([k, t]) => <button key={k} aria-pressed={opt[k]} className={opt[k] ? '' : 'off'} onClick={() => regler(k, !opt[k])}>{t}</button>)}
          <select aria-label="Unité" value={opt.unite} onChange={(e) => regler('unite', e.target.value)}>{Object.entries(UNITES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          <select aria-label="Cadrer la vue" value="" onChange={(e) => { const b = lieu.batiments.find((x) => x.cle === e.target.value); setVue(e.target.value === 'tout' ? tout : b ? cadre(['b'], { b, coursives: lieu.coursives }) : cadre([e.target.value], lieu)); }}><option value="" disabled>Voir de près…</option><option value="tout">Toute la place</option>{['chapiteau', ...Object.keys(LIEU).filter((k) => k !== 'coursives')].map((k) => <option key={k} value={k}>{ESPACES[k]}</option>)}{lieu.batiments.map((b) => <option key={b.cle} value={b.cle}>{b.nom}</option>)}</select></div>
      </div>
      <div className="am-corps">
        <div className="am-plan nuit"><div className="plan">
          <svg ref={svg} className={`plan-svg ${draft ? 'is-tool' : ''}`} viewBox={`${vue.x} ${vue.y} ${vue.w} ${vue.h}`} onPointerDown={bas} onPointerMove={glisse} onPointerUp={haut} onPointerCancel={haut} onPointerLeave={() => !geste.current && setVise(null)} role="img" aria-label="Plan général de la place">
            <g id="tk-fond">
              {opt.grille && <><path className="tk-grille" d={lignes(g)} style={{ strokeWidth: f(0.6) }} /><path className="tk-grille fort" d={lignes(g * (g === 1 || g === 10 ? 5 : 2))} style={{ strokeWidth: f(0.8) }} /></>}
              {fond}
            </g>
            {opt.cotes && <>{boites.map((e) => <Cote key={e.nom} e={e} />)}<text className="tk-piste" dy=".35em" style={{ fontSize: Math.min(f(12.5), 12) }}>Piste : 13 m</text><Etiquette x={0} y={-TOILE + 4.6} t="Chapiteau : 32 m" /></>}
            {opt.mesures && traces.filter((t) => t.id !== draft?.id).map((t) => <Trace key={t.id} t={t} vif={choisi?.id === t.id} />)}
            {draft?.points.length > 0 && <Trace t={draft} vif enCours />}
            {draft && vise && draft.points.length > 0 && !geste.current?.avant && !(draft.genre === 'angle' && draft.points.length > 2) && <><path d={`M${draft.points.at(-1).map((v) => v * u).join(' ')}L${vise.p.map((v) => v * u).join(' ')}`} stroke={couleur(draft)} strokeWidth={f(1.6)} strokeDasharray={`${f(6)} ${f(5)}`} fill="none" /><Etiquette x={(draft.points.at(-1)[0] + vise.p[0]) / 2} y={(draft.points.at(-1)[1] + vise.p[1]) / 2 - f(12) / u} t={dit(longueur([draft.points.at(-1), vise.p]))} /></>}
            {draft && vise && <g className="tk-vise" transform={`translate(${vise.p[0] * u} ${vise.p[1] * u})`} style={{ strokeWidth: f(1.6) }}><circle r={f(vise.nom ? 9 : 5)} />{vise.nom && !vise.doigt && <text y={f(26)} style={{ fontSize: f(12.5), strokeWidth: f(4) }}>{vise.nom}</text>}</g>}
          </svg>
          {loupe && <div className={`tk-loupe ${loupe.gauche ? 'g' : 'd'}`} aria-hidden="true"><svg viewBox={`${vise.p[0] * u - loupe.r} ${vise.p[1] * u - loupe.r} ${loupe.r * 2} ${loupe.r * 2}`}><use href="#tk-fond" /><path d={`M${vise.p[0] * u - loupe.r} ${vise.p[1] * u}h${loupe.r * 2}M${vise.p[0] * u} ${vise.p[1] * u - loupe.r}v${loupe.r * 2}`} stroke="#ecb84f" strokeWidth={loupe.r / 40} /></svg><b>{vise.nom || 'Point libre'}</b></div>}
          <div className="tk-bas"><span className="tk-ech" style={{ width: ech * pm }} /><span>{ech.toLocaleString('fr-FR')} m</span>{opt.grille && <span className="tk-pas">Grille : {g.toLocaleString('fr-FR')} m</span>}</div>
          {draft && !loupe && <div className="tk-info" role="status">{fini ? <><b>{resultat(draft, opt.unite)}</b>{draft.genre === 'cable' && ' à prévoir'}</> : AIDE[draft.genre]}</div>}
          <div className="plan-zoom"><button onClick={() => zoomer(0.7)} aria-label="Agrandir">+</button><button onClick={() => zoomer(1.45)} aria-label="Réduire">−</button></div>
        </div></div>
        <div className="am-panneau">
          {draft ? <>
            <h3>{draft.id ? draft.titre : GENRES[draft.genre]}</h3>
            <div className="row tk-act"><button className="btn gold" disabled={!fini} onClick={enregistrer}>Enregistrer</button><button className="btn" disabled={!draft.points.length} onClick={() => { setVise(null); maj({ points: draft.points.slice(0, -1) }); }}>Retirer le dernier point</button><button className="btn" onClick={() => quitter()}>Quitter</button></div>
            {!fini && <p className="hint">{AIDE[draft.genre]} Au doigt, restez appuyé pour ouvrir la loupe et viser juste.</p>}
            {fini && <Resultats t={draft} />}
            {draft.genre === 'cable' && <div className="champs">
              <label className="f large">Type de câble<select value={draft.type} onChange={(e) => maj({ type: e.target.value })}>{Object.entries(CABLES).map(([k, c]) => <option key={k} value={k}>{c.nom}</option>)}</select></label>
              {draft.type === 'autre' && <label className="f large">Lequel ?<input maxLength="40" value={draft.autre} onChange={(e) => maj({ autre: e.target.value })} /></label>}
              <label className="f">Départ<input maxLength="40" placeholder="Régie" value={draft.depart} onChange={(e) => maj({ depart: e.target.value })} /></label><label className="f">Arrivée<input maxLength="40" value={draft.arrivee} onChange={(e) => maj({ arrivee: e.target.value })} /></label>
              <label className="f">Montées et descentes (m)<input type="number" inputMode="decimal" min="0" max="500" step="0.5" value={draft.vertical} onChange={(e) => maj({ vertical: e.target.value })} /></label><label className="f">Marge (%)<input type="number" inputMode="decimal" min="0" max="200" step="5" value={draft.marge} onChange={(e) => maj({ marge: e.target.value })} /></label>
            </div>}
            {draft.points.length > 0 && <label className="f">Nom<input maxLength="60" placeholder="Facultatif" value={draft.titre} onChange={(e) => maj({ titre: e.target.value })} /></label>}
            <p className="hint">{ESTIME}</p>
          </> : choisi ? <>
            <h3>{choisi.titre}</h3>{choisi.genre === 'cable' && <p className="hint">{nomCable(choisi)}{(choisi.depart || choisi.arrivee) && `, ${[choisi.depart, choisi.arrivee].filter(Boolean).join(' vers ')}`}</p>}
            <Resultats t={choisi} />
            <div className="row"><button className="btn gold" onClick={() => { setOutil(choisi.genre); setDraft(depart.current = { autre: '', depart: '', arrivee: '', vertical: 0, marge: 10, type: 'dmx', ...Object.fromEntries(['id', 'genre', 'points', 'titre', 'type', 'autre', 'depart', 'arrivee', 'vertical', 'marge'].filter((k) => choisi[k] !== undefined).map((k) => [k, choisi[k]])) }); setChoix(null); }}>Modifier</button><button className="btn danger-s" onClick={() => { app.effacer('trace', choisi.id, `${choisi.titre} supprimé.`); setChoix(null); }}>Supprimer</button></div>
            <p className="hint">{ESTIME}</p><button className="btn wide-btn" onClick={() => setChoix(null)}>Terminé</button>
          </> : cle === 'chapiteau' || (cle && !struct) ? null : struct ? <>
            <h3>{struct.nom}</h3>
            {cle !== 'coursives' && <p>{signe[struct.precision]}{dit(struct.w)} × {dit(struct.h)}, soit {ecrireAire(struct.w * struct.h)}</p>}
            <div className="champs" key={cle + JSON.stringify(struct)}>{(cle === 'coursives' ? [['largeur', 'Largeur (m)']] : [['w', struct.w >= struct.h ? 'Longueur (m)' : 'Largeur (m)'], ['h', struct.w >= struct.h ? 'Largeur (m)' : 'Longueur (m)'], ['x', 'Vers la droite (m)'], ['y', 'Vers la face (m)'], ['r', 'Orientation (degrés)']]).map(([k, t]) => <label key={k} className="f">{t}<input type="number" step="0.01" defaultValue={struct[k]} onBlur={(e) => { const v = +e.target.value; if (e.target.value !== '' && Number.isFinite(v) && v !== struct[k]) majLieu({ [k]: v }); }} /></label>)}</div>
            <h3>Ces dimensions sont</h3>
            <div className="seg deux">{Object.entries(PRECISIONS).map(([k, t]) => <button key={k} className={struct.precision === k ? 'on' : ''} aria-pressed={struct.precision === k} onClick={() => majLieu({ precision: k })}>{t}</button>)}</div>
            <p className="hint">Position en mètres depuis le centre de la piste. Une correction s’applique aussi aux plans des événements.</p><button className="btn wide-btn" onClick={() => setChoix(null)}>Terminé</button>
          </> : <>
            <p className="hint">Choisissez un outil en haut pour mesurer. Touchez une structure pour corriger ses dimensions.</p>
            <ul className="tk-cles"><li><b>≈</b> estimé sur photo aérienne</li><li><b>?</b> à mesurer sur place</li><li>Sans signe : mesuré ou confirmé</li></ul>
            {traces.length > 0 && <><h3>{plural(traces.length, 'mesure')}</h3><ul className="tk-liste">{traces.map((t) => <li key={t.id}><button onClick={() => { setChoix({ trace: t.id }); if (!opt.mesures) regler('mesures', true); }}><i style={{ background: couleur(t) }} /><span>{t.titre}{t.genre === 'cable' && <small>{nomCable(t)}</small>}</span><b>{resultat(t, opt.unite)}</b></button></li>)}</ul></>}
            {tot.length > 0 && <><h3>Câbles à prévoir</h3><ul className="simple">{tot.map((x) => <li key={x.nom}><span>{x.nom}, {plural(x.n, 'câble')}</span><b>{dit(x.total)}</b></li>)}</ul></>}
            <p className="hint">{ESTIME}</p>
          </>}
        </div>
      </div>
    </div>
  );
}
