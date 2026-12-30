// Navigation dans un plan : zoom à la molette ou à deux doigts, déplacement. Commun à l'éditeur événementiel et au plan technique.
import { useEffect, useState } from 'react';

export function useVue(svg, tout, mini = 90) {
  const [vue, setVue] = useState(tout), [taille, setTaille] = useState([800, 600]);
  useEffect(() => { const o = new ResizeObserver(([e]) => setTaille([e.contentRect.width || 1, e.contentRect.height || 1])); o.observe(svg.current); return () => o.disconnect(); }, []);
  const point = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
  const zoomer = (k, c) => setVue((v) => {
    const max = Math.max(tout.w, tout.h) * 1.15, w = Math.min(Math.max(v.w * k, mini), max * (v.w >= v.h ? 1 : v.w / v.h)), f = w / v.w;
    if (k > 1 && v.w * k >= tout.w && v.h * k >= tout.h) return tout;
    const p = c || { x: v.x + v.w / 2, y: v.y + v.h / 2 };
    return { x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f, w, h: v.h * f };
  });
  const deplacer = (a, b) => setVue((v) => ({ ...v, x: Math.min(tout.x + tout.w - 40, Math.max(tout.x - v.w + 40, v.x + a.x - b.x)), y: Math.min(tout.y + tout.h - 40, Math.max(tout.y - v.h + 40, v.y + a.y - b.y)) }));
  useEffect(() => { const el = svg.current, r = (e) => { e.preventDefault(); zoomer(Math.exp(e.deltaY * 0.0015), point(e)); }; el.addEventListener('wheel', r, { passive: false }); return () => el.removeEventListener('wheel', r); });
  return { vue, setVue, point, zoomer, deplacer, px: Math.max(vue.w / taille[0], vue.h / taille[1]) }; // px : unités du plan pour un pixel d'écran
}
