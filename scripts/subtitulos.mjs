// Subtítulos WebVTT del video (out/greener-<módulo>.vtt) y capítulos para la documentación, a partir de
// src/data/timing.json. Cada frase se parte en renglones de ~70 caracteres y se reparte el tiempo de su
// pista de voz en proporción al largo de cada renglón.
// Uso: node scripts/subtitulos.mjs [--modulo=clientes]
import fs from 'node:fs';
import { leer, escribir, OUT_VTT, OUT_CAPITULOS } from './modulo.mjs';

const timing = leer('timing.json');
const guion = leer('guion.json');

const hhmmss = (t) => {
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
};

// Corta por frases y, si una frase es larga, por comas o por palabras.
function renglones(texto, max = 70) {
  const out = [];
  for (const frase of texto.match(/[^.:;?!]+[.:;?!]?/g) ?? [texto]) {
    let resto = frase.trim();
    while (resto.length > max) {
      let corte = resto.lastIndexOf(', ', max);
      if (corte < max * 0.4) corte = resto.lastIndexOf(' ', max);
      out.push(resto.slice(0, corte + 1).trim());
      resto = resto.slice(corte + 1).trim();
    }
    if (resto) out.push(resto);
  }
  return out;
}

const cues = [];
const agregar = (texto, desde, duracion) => {
  const rs = renglones(texto);
  const totalChars = rs.reduce((a, r) => a + r.length, 0);
  let t = desde;
  for (const r of rs) {
    const d = (duracion * r.length) / totalChars;
    cues.push({ desde: t, hasta: t + d, texto: r });
    t += d;
  }
};
agregar(guion.intro.texto, timing.intro.voz.desde, timing.intro.voz.duracion);
for (const s of timing.segmentos) agregar(s.texto, s.voz.desde, s.voz.duracion);
if (timing.outro.voz) agregar(guion.outro.texto, timing.outro.voz.desde, timing.outro.voz.duracion);

const vtt = ['WEBVTT', '', ...cues.map((c, i) => `${i + 1}\n${hhmmss(c.desde)} --> ${hhmmss(c.hasta)}\n${c.texto}\n`)].join('\n');
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync(OUT_VTT, vtt);
fs.writeFileSync(OUT_CAPITULOS, JSON.stringify(timing.capitulos, null, 2));
// Los mismos renglones, para grabarlos en la imagen (videos de campaña: en redes casi todos miran sin sonido).
escribir('cues.json', cues.map((c) => ({ desde: +c.desde.toFixed(3), hasta: +c.hasta.toFixed(3), texto: c.texto })));
console.log(`${cues.length} subtítulos -> ${OUT_VTT}`);
console.log('capítulos:', JSON.stringify(timing.capitulos));
