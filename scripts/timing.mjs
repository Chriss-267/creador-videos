// Calcula la línea de tiempo final del video a partir de la grabación (rec.json), la voz (voz.json) y el
// guion. Escribe src/data/timing.json, que leen Remotion, los subtítulos y los capítulos de la documentación:
// así los tres salen del mismo cálculo y no se desfasan.
//
// Cada parte del guion es un tramo de la grabación [marca_i, marca_i+1]. Si las acciones duraron más que la
// frase, el tramo se ACELERA (hasta VEL_MAX) para no dejar silencios largos; nunca se frena por debajo de 1×.
// Uso: node scripts/timing.mjs [--modulo=clientes]
import fs from 'node:fs';
import { MODULO, leer, escribir } from './modulo.mjs';

const FPS = 30;
const AIRE = 0.55;        // s de silencio después de cada frase antes del siguiente tramo
const VOZ_DESDE = 0.2;    // s: la voz entra un pelín después del corte

// Zoom de la cámara por parte (1 = pantalla completa). Los módulos nuevos lo ponen en su guion (`zoom`, `foco`
// en cada parte); estas tablas son las de Clientes, de antes de que hubiera más de un módulo.
// Más zoom donde importa leer un campo.
// `foco` (px CSS de la página) fija la cámara en x y/o y; el eje que no se fija sigue al cursor.
// - buscador: se escribe arriba a la derecha mientras el cursor queda sobre la tabla.
// - formulario: x al centro del formulario, para que con zoom se lean las DOS columnas de campos.
const ZOOM = {
  menu: 1, listado: 1.12, buscador: 1.25, filtros: 1.2, nuevo: 1.05, factura: 1.25, ccf: 1.25, faltan: 1.25,
  llenar: 1.25, guardar: 1, extranjero: 1.25, editar: 1.2, desactivar: 1.25, cierre: 1,
};
const FORM = { x: 850 }; // el formulario va de x=292 a x=1408 (px CSS)
const FOCO = { buscador: { x: 900, y: 260 }, factura: FORM, ccf: FORM, faltan: FORM, llenar: FORM, extranjero: FORM, editar: FORM };

const CLIENTES = MODULO === 'clientes';
const zoomDe = (p) => p.zoom ?? (CLIENTES ? ZOOM[p.id] : null) ?? 1;

const guion = leer('guion.json');
const voz = leer('voz.json');
// Las versiones cortas reutilizan la toma de la larga (`grabacion` = su módulo): no se graba dos veces.
const rec = guion.grabacion
  ? JSON.parse(fs.readFileSync(`src/data/${guion.grabacion}/rec.json`, 'utf8'))
  : leer('rec.json');

// Intro, cierre y aceleración: los de la ayuda por defecto; los videos de campaña los ajustan en su guion
// (un gancho más largo, una llamada a la acción con voz, tramos más rápidos en la versión corta).
const INTRO = guion.intro.dur ?? 5;        // s: logo + título + frase de bienvenida (o el gancho)
const OUTRO = guion.outro?.dur ?? 5;       // s: logo + "busca <módulo> en Documentación" (o la llamada a la acción)
const VEL_MAX = guion.velMax ?? 2.2;       // aceleración máxima de un tramo de pantalla

const r3 = (n) => Math.round(n * 1000) / 1000;
let t = INTRO;
const segmentos = guion.partes.map((p, i) => {
  const marca = rec.marcas.find((m) => m.id === p.id);
  if (!marca) throw new Error(`La grabación no tiene la marca "${p.id}"`);
  const srcDesde = marca.t;
  const srcHasta = rec.marcas[rec.marcas.indexOf(marca) + 1]?.t ?? rec.duracion;
  const largo = srcHasta - srcDesde;
  const v = voz.partes[p.id];
  // Una parte puede pedir más aceleración que el resto (p. ej. llenar una factura entera en pocos segundos).
  const dur = Math.min(largo, Math.max(v.duracion + AIRE, largo / (p.velMax ?? VEL_MAX)));
  const seg = {
    id: p.id, capitulo: p.capitulo ?? null, texto: p.texto,
    desde: r3(t), dur: r3(dur), srcDesde: r3(srcDesde), srcHasta: r3(srcHasta), vel: r3(largo / dur),
    zoom: zoomDe(p), zoomPrevio: i === 0 ? 1 : zoomDe(guion.partes[i - 1]), foco: p.foco ?? (CLIENTES ? FOCO[p.id] : null) ?? null,
    voz: { archivo: v.archivo, desde: r3(t + VOZ_DESDE), duracion: v.duracion },
  };
  t += dur;
  return seg;
});

// Segundo de la grabación → segundo del video final (según el tramo y su aceleración).
const aFinal = (c) => {
  const s = segmentos.find((x) => c >= x.srcDesde && c < x.srcHasta);
  return s ? r3(s.desde + (c - s.srcDesde) / s.vel) : null;
};
const clics = rec.clics.map(aFinal).filter((c) => c !== null);         // sonido del clic
const teclas = (rec.teclas ?? []).map((k) => ({ t: aFinal(k.t), label: k.label })).filter((k) => k.t !== null);

const total = t + OUTRO;
const timing = {
  fps: FPS, total: r3(total), frames: Math.ceil(total * FPS),
  intro: { dur: INTRO, voz: { archivo: voz.intro.archivo, desde: guion.intro.vozDesde ?? 1.4, duracion: voz.intro.duracion } },
  outro: { desde: r3(t), dur: OUTRO, voz: voz.outro ? { archivo: voz.outro.archivo, desde: r3(t + (guion.outro?.vozDesde ?? 0.6)), duracion: voz.outro.duracion } : null },
  segmentos, clics, teclas,
  capitulos: segmentos.filter((s) => s.capitulo).map((s) => ({ t: Math.floor(s.desde), label: s.capitulo })),
};
escribir('timing.json', timing);
for (const s of segmentos) console.log(s.id.padEnd(11), `${s.desde.toFixed(1)}s +${s.dur.toFixed(1)}s`, s.vel > 1.01 ? `(×${s.vel.toFixed(2)})` : '');
console.log('total', total.toFixed(1) + 's');
