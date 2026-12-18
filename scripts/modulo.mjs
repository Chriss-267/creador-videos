// Módulo de Greener que se procesa: `--modulo=<id>` en cualquier script (por defecto `clientes`).
// Cada módulo tiene lo suyo y nada se pisa entre módulos:
//   src/data/<id>/      guion.json (lo único escrito a mano), voz.json, rec.json, timing.json
//   public/voz/<id>/    pistas de voz
//   public/rec/<id>.mp4 grabación de la pantalla
//   research/rec/<id>/  frames crudos del screencast
//   out/greener-<id>.*  video final, subtítulos y capítulos
import fs from 'node:fs';
import path from 'node:path';

export const MODULO = process.argv.find((a) => a.startsWith('--modulo='))?.split('=')[1] ?? 'clientes';
if (!/^[a-z0-9-]+$/.test(MODULO)) throw new Error(`Módulo inválido: ${MODULO}`);

export const DATA = path.join('src', 'data', MODULO);
export const VOZ_DIR = path.resolve('public', 'voz', MODULO);
export const REC_DIR = path.join('research', 'rec', MODULO);
export const REC_MP4 = path.resolve('public', 'rec', `${MODULO}.mp4`);
export const OUT_MP4 = path.join('out', `greener-${MODULO}.mp4`);
export const OUT_VTT = path.join('out', `greener-${MODULO}.vtt`);
export const OUT_CAPITULOS = path.join('out', `capitulos-${MODULO}.json`);

/** Argumentos posicionales (sin las banderas `--x`). */
export const ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));

export const leer = (archivo) => JSON.parse(fs.readFileSync(path.join(DATA, archivo), 'utf8'));
export const escribir = (archivo, datos) => {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, archivo), JSON.stringify(datos, null, 1));
};
