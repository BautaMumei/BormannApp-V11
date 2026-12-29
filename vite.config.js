import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Lecture des images : le programme et le dictionnaire français sont servis par notre site, jamais par un tiers.
const M = 'node_modules/', OCR = {
  'worker.min.js': `${M}tesseract.js/dist/worker.min.js`, 'fra.traineddata.gz': `${M}@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz`,
  ...Object.fromEntries(['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm'].map((n) => [`${n}.wasm.js`, `${M}tesseract.js-core/${n}.wasm.js`])),
};
const ocr = {
  name: 'ocr',
  configureServer: (s) => { s.middlewares.use('/ocr', (q, r, next) => { const f = OCR[q.url.slice(1).split('?')[0]]; if (f) { if (f.endsWith('.js')) r.setHeader('Content-Type', 'text/javascript'); r.end(readFileSync(f)); } else next(); }); },
  writeBundle: ({ dir }) => { mkdirSync(`${dir}/ocr`, { recursive: true }); for (const [n, f] of Object.entries(OCR)) copyFileSync(f, `${dir}/ocr/${n}`); },
};

// Chemins relatifs : l'application marche quel que soit le nom du dépôt.
export default defineConfig({ plugins: [react(), ocr], base: './' });
