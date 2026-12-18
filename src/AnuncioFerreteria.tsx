import React from 'react';
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, Easing,
} from 'remotion';
import { loadFont } from '@remotion/google-fonts/Anton';
import { FONT } from './theme';
import voz from './data/anuncio-ferreteria/voz.json';
import rec from './data/anuncio-ferreteria/rec.json';

/**
 * Anuncio de FERRETERÍA para Meta (9:16, ~27 s). Lenguaje propio (nada reciclado de los anuncios de cafetería y
 * mesas): cinta de precaución, láser del escáner, cálculo por libra y sello de «factura sellada».
 *
 *   0–3.6 s   gancho mudo: mil productos · precios en cuaderno · sumando a mano
 *   3.6–8     buscar «tubo» en el POS: aparecen los tres con su precio
 *   8–11.4    escáner: el lector y el producto cae en la cuenta
 *   11.4–15.3 clavo por libra: 3.5 × $0.90 = $3.15
 *   15.3–19.6 cobrar → venta cobrada → sellado
 *   19.6–fin  cierre: Greener, para tu ferretería, WhatsApp
 *
 * Grabación: GREENER_VIEW=1280x800@2 node scripts/grabar-ferreteria.mjs --modulo=anuncio-ferreteria
 * Render: node scripts/render-anuncio-ferreteria.mjs
 */
const { fontFamily: ANTON } = loadFont('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] });

export const FPS = 30;
export const TAMANO_FERRE = { w: 1080, h: 1920 };
const f = (s: number) => Math.round(s * FPS);
const VIDEO = 'rec/anuncio-ferreteria.mp4';
const CLIP = (id: string) => staticFile(`anuncio-ferreteria/clips/${id}.mp4`);
const SFX = (n: string) => staticFile(`anuncio-ferreteria/sfx/${n}.mp3`);

const AMARILLO = '#FFC20E';
const NEGRO = '#131313';
const ACERO = '#1C2024';
const VERDE = '#6BB33E';
const VERDE_SELLO = '#2E9E44';
const ROJO_LASER = '#FF2A2A';

const D = {
  intro: voz.intro.duracion, escanea: voz.partes.escanea.duracion, libra: voz.partes.libra.duracion,
  cobra: voz.partes.cobra.duracion, outro: voz.outro.duracion,
};
const EXT = voz.motor === 'windows' ? 'wav' : 'mp3';

// ───────────────────────── Línea de tiempo (s) ─────────────────────────
const G1 = 1.2, G2 = 2.4;
const T_POS = 3.6;
const T_BUSCA = 4.3;
const T_ESC = 8.0;
const T_ESC_PANT = 8.9;                                   // del lector (stock) a la pantalla
const T_LIB = Math.max(11.35, 8.1 + D.escanea + 0.15);
const T_COB = Math.max(T_LIB + 4.5, T_LIB + 0.15 + D.libra + 0.2);
const T_COBRADA = T_COB + 1.8;
const T_SELLO = T_COBRADA + 0.8;
const T_OUT = Math.max(T_SELLO + 1.7, T_COB + 0.1 + D.cobra + 0.6);
export const DURACION_FERRE = Math.round((T_OUT + 0.3 + D.outro + 0.8) * FPS) / FPS;

const VINI = { intro: T_BUSCA + 0.05, escanea: T_ESC + 0.1, libra: T_LIB + 0.15, cobra: T_COB + 0.1, outro: T_OUT + 0.3 };
type IdVoz = keyof typeof VINI;
const VOCES: IdVoz[] = ['intro', 'escanea', 'libra', 'cobra', 'outro'];

// ───────────────────────── Pantalla: tramos (composición → grabación) ─────────────────────────
interface Tramo { d: number; h: number; s0: number; s1: number }
const TRAMOS: Tramo[] = [
  { d: T_POS, h: T_BUSCA, s0: 1.5, s1: 2.2 },               // la rejilla de la ferretería, quieta
  { d: T_BUSCA, h: T_ESC, s0: 2.47, s1: 7.3 },              // buscar «tubo» y tocar el de ½"
  { d: T_ESC_PANT, h: T_LIB, s0: 7.93, s1: 10.4 },          // el código escaneado cae en la cuenta
  { d: T_LIB, h: T_LIB + 1.0, s0: 11.0, s1: 12.6 },         // toque en el clavo
  { d: T_LIB + 1.0, h: T_LIB + 3.2, s0: 12.6, s1: 17.0 },   // teclado 3 . 5 (más rápido)
  { d: T_LIB + 3.2, h: T_COB, s0: 17.0, s1: 17.6 },         // queda el total
  { d: T_COB, h: T_COBRADA, s0: 18.4, s1: 22.0 },           // cobrar
  { d: T_COBRADA, h: T_SELLO, s0: 23.95, s1: 24.95 },       // venta cobrada
  { d: T_SELLO, h: T_OUT, s0: 31.1, s1: 31.1 + (T_OUT - T_SELLO) },  // documento sellado
];
const compAGrab = (t: number) => {
  const tr = TRAMOS.find((x) => t >= x.d && t < x.h);
  return tr ? tr.s0 + ((t - tr.d) * (tr.s1 - tr.s0)) / (tr.h - tr.d) : null;
};
const grabAComp = (s: number) => {
  const tr = TRAMOS.find((x) => s >= x.s0 && s <= x.s1);
  return tr ? tr.d + ((s - tr.s0) * (tr.h - tr.d)) / (tr.s1 - tr.s0) : null;
};
// El screencast de Chrome llega ~0.55 s después del evento: el dedo y los toques se corren lo mismo para que
// coincidan con la respuesta de la pantalla (si el toque cae fuera del tramo, se usa el instante del evento).
const LAG = 0.55;
const TOQUES = (rec.clics as number[]).map((c) => grabAComp(c + LAG) ?? grabAComp(c)).filter((x): x is number => x !== null);
const TECLAS_LIBRA = (rec.clics as number[]).filter((s) => s > 12.5 && s < 17).map((c) => grabAComp(c + LAG)).filter((x): x is number => x !== null);

// Cámara dentro de la pantalla (px CSS de 1280×800; w = ancho visible).
interface Cam { t: number; cx: number; cy: number; w: number }
const CAM: Cam[] = [
  { t: T_POS, cx: 965, cy: 470, w: 700 },
  { t: T_BUSCA + 0.3, cx: 965, cy: 450, w: 690 },
  { t: T_BUSCA + 0.75, cx: 930, cy: 280, w: 600 },          // el buscador y lo que aparece
  { t: 7.2, cx: 930, cy: 280, w: 600 },
  { t: 7.55, cx: 345, cy: 260, w: 640 },                    // la cuenta: el tubo ya está
  { t: T_ESC, cx: 345, cy: 260, w: 640 },
  { t: T_ESC_PANT, cx: 345, cy: 250, w: 600 },
  { t: T_LIB - 0.05, cx: 345, cy: 250, w: 600 },
  { t: T_LIB, cx: 905, cy: 330, w: 720 },                   // el clavo en la rejilla
  { t: T_LIB + 0.75, cx: 905, cy: 330, w: 720 },
  { t: T_LIB + 1.2, cx: 345, cy: 470, w: 660 },             // cuenta + teclado + total
  { t: T_COB - 0.05, cx: 345, cy: 470, w: 660 },
  { t: T_COB, cx: 330, cy: 560, w: 700 },
  { t: T_COB + 0.45, cx: 330, cy: 560, w: 700 },
  { t: T_COB + 0.75, cx: 900, cy: 420, w: 720 },            // diálogo de cobro
  { t: T_COBRADA - 0.05, cx: 900, cy: 420, w: 720 },
  { t: T_COBRADA, cx: 640, cy: 400, w: 600 },
  { t: T_SELLO - 0.05, cx: 640, cy: 400, w: 580 },
  { t: T_SELLO, cx: 720, cy: 560, w: 780 },
  { t: T_OUT, cx: 720, cy: 560, w: 740 },
];
const camEn = (t: number): Cam => {
  let i = CAM.findIndex((c) => c.t > t);
  if (i === -1) return CAM[CAM.length - 1];
  if (i === 0) return CAM[0];
  const a = CAM[i - 1], b = CAM[i];
  const p = Easing.inOut(Easing.cubic)(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  return { t, cx: a.cx + (b.cx - a.cx) * p, cy: a.cy + (b.cy - a.cy) * p, w: a.w + (b.w - a.w) * p };
};

// El monitor dentro del cuadro vertical.
const MON = { x: 40, y: 360, w: 1000, h: 1120 };

// ───────────────────────── Subtítulos (palabras clave en amarillo) ─────────────────────────
const CLAVES = /^(tubo,?|código|barras\??|escaneas,?|libra\??|tres|media,?|solo\.?|factura|electrónica,?|sellada|hacienda\.?|ferretería\.?)$/i;
const TEXTOS: Record<string, string> = {
  intro: 'Escribes «tubo», y te salen todos, con su precio.',
  escanea: '¿Trae código de barras? Lo escaneas, y ya está en la cuenta.',
  libra: '¿Clavo por libra? Tres y media, y el total sale solo.',
  cobra: 'Cobras, y la factura electrónica sale sellada por Hacienda.',
  outro: 'Greener, el sistema para tu ferretería. Escríbenos al 7011-2835.',
};
interface Trozo { t0: number; t1: number; palabras: string[] }
/** Trozos de ~3 palabras repartidos según el largo del texto (sin marcas de tiempo por palabra de Azure). */
function trozos(id: IdVoz): Trozo[] {
  const palabras = TEXTOS[id].split(/\s+/);
  const grupos: string[][] = [];
  let g: string[] = [];
  for (const p of palabras) {
    g.push(p);
    if (g.length >= 3 || /[,.?]$/.test(p)) { grupos.push(g); g = []; }
  }
  if (g.length) grupos.push(g);
  const total = grupos.reduce((a, x) => a + x.join(' ').length + 4, 0);
  const dur = D[id] - 0.1;
  let t = VINI[id];
  return grupos.map((x) => {
    const d = ((x.join(' ').length + 4) / total) * dur;
    const r = { t0: t, t1: t + d, palabras: x };
    t += d;
    return r;
  });
}
const SUBS = (['intro', 'escanea', 'libra', 'cobra'] as IdVoz[]).flatMap(trozos);

// ───────────────────────── Piezas ─────────────────────────
const Clip: React.FC<{ id: string; desde: number; dur: number; pos?: string; zoom?: [number, number]; filtro?: string }> = ({ id, desde, dur, pos = '50% 50%', zoom = [1.05, 1.18], filtro }) => {
  const frame = useCurrentFrame();
  const z = interpolate(frame, [0, f(dur)], zoom);
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <OffthreadVideo src={CLIP(id)} muted trimBefore={f(desde)}
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `scale(${z})`, filter: filtro }} />
    </AbsoluteFill>
  );
};

/** Golpe de pantalla: sacudida corta al caer un letrero o un sello. */
const sacudida = (frame: number, en: number, fuerza = 18) => {
  const d = frame - en;
  if (d < 0 || d > 9) return { x: 0, y: 0 };
  const k = (1 - d / 9) * fuerza;
  return { x: Math.sin(d * 2.7) * k, y: Math.cos(d * 3.3) * k * 0.6 };
};

/** Cinta de precaución que entra de lado con el texto. */
const Cinta: React.FC<{ texto: string; y: number; rot: number; desde?: number; tam?: number; lado?: 1 | -1 }> = ({ texto, y, rot, desde = 0, tam = 118, lado = 1 }) => {
  const frame = useCurrentFrame() - f(desde);
  const e = spring({ frame, fps: FPS, config: { damping: 14, stiffness: 210, mass: 0.6 } });
  const x = (1 - e) * 1300 * lado;
  const rayas = `repeating-linear-gradient(-45deg, ${NEGRO} 0 26px, ${AMARILLO} 26px 52px)`;
  return (
    <div style={{ position: 'absolute', left: -120, right: -120, top: y, transform: `translateX(${x}px) rotate(${rot}deg)`, boxShadow: '0 22px 50px rgba(0,0,0,.55)' }}>
      <div style={{ height: 22, background: rayas }} />
      <div style={{ background: AMARILLO, padding: '14px 150px 10px', textAlign: 'center', fontFamily: ANTON, fontSize: tam, lineHeight: 1.02, color: NEGRO, letterSpacing: 1, textTransform: 'uppercase' }}>
        {texto}
      </div>
      <div style={{ height: 22, background: rayas }} />
    </div>
  );
};

/** Etiqueta de precio de ferretería (con su hoyito) para nombrar cada paso. */
const Etiqueta: React.FC<{ texto: string; t0: number; t1: number; icono: React.ReactNode }> = ({ texto, t0, t1, icono }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < t0 || t > t1) return null;
  const e = spring({ frame: frame - f(t0), fps: FPS, config: { damping: 9, stiffness: 180, mass: 0.6 } });
  const sale = interpolate(t, [t1 - 0.2, t1], [1, 0], { extrapolateLeft: 'clamp' });
  const vaiven = Math.sin((t - t0) * 3.2) * 2.2 * Math.max(0, 1 - (t - t0) / 1.6);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 150, display: 'flex', justifyContent: 'center', opacity: sale }}>
      <div style={{ transformOrigin: '50% -40px', transform: `scale(${0.4 + 0.6 * e}) rotate(${-3 + vaiven}deg)`, display: 'flex', alignItems: 'center', gap: 22,
        background: AMARILLO, color: NEGRO, padding: '22px 46px 22px 34px', borderRadius: '18px 18px 18px 18px', position: 'relative',
        fontFamily: ANTON, fontSize: 82, letterSpacing: 1, textTransform: 'uppercase', boxShadow: '0 18px 40px rgba(0,0,0,.45), inset 0 0 0 5px rgba(0,0,0,.85)' }}>
        <div style={{ position: 'absolute', left: '50%', top: -58, width: 3, height: 60, background: '#d9d9d9', transform: 'translateX(-50%)' }} />
        <div style={{ position: 'absolute', left: '50%', top: 12, width: 22, height: 22, marginLeft: -11, borderRadius: '50%', background: ACERO, boxShadow: 'inset 0 2px 3px rgba(0,0,0,.6)' }} />
        <div style={{ width: 70, height: 70, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icono}</div>
        <span style={{ marginTop: 10 }}>{texto}</span>
      </div>
    </div>
  );
};
const ico = {
  lupa: <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke={NEGRO} strokeWidth="3" strokeLinecap="round"><circle cx="10" cy="10" r="6.5" /><path d="M15 15l6 6" /></svg>,
  barras: <svg width="66" height="56" viewBox="0 0 33 28"><g fill={NEGRO}>{[0, 3, 5, 9, 11, 14, 18, 20, 23, 27, 29, 31].map((x, i) => <rect key={x} x={x} y="0" width={i % 3 === 0 ? 2 : 1.2} height="28" />)}</g></svg>,
  balanza: <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke={NEGRO} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v18M7 21h10M4 7h16M4 7l-3 7h6zM20 7l-3 7h6z" /></svg>,
  recibo: <svg width="60" height="64" viewBox="0 0 22 24" fill="none" stroke={NEGRO} strokeWidth="2.4" strokeLinejoin="round"><path d="M3 2h16v20l-3-2-2.5 2-2.5-2-2.5 2L6 20l-3 2z" /><path d="M7 8h8M7 12h8" strokeLinecap="round" /></svg>,
};

/** La pantalla grabada con cámara, dedo y onda de cada toque. */
const Monitor: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const enPantalla = TRAMOS.some((x) => t >= x.d && t < x.h);
  if (!enPantalla) return null;
  const cam = camEn(t);
  const s = MON.w / cam.w;                                  // px de salida por px CSS
  const left = MON.w / 2 - cam.cx * s;
  const top = MON.h / 2 - cam.cy * s;
  const entra = spring({ frame: frame - f(T_POS), fps: FPS, config: { damping: 13, stiffness: 170, mass: 0.7 } });
  const entraEsc = spring({ frame: frame - f(T_ESC_PANT), fps: FPS, config: { damping: 14, stiffness: 190, mass: 0.6 } });
  const esc = t < T_ESC ? 0.7 + 0.3 * entra : t >= T_ESC_PANT && t < T_ESC_PANT + 0.6 ? 0.85 + 0.15 * entraEsc : 1;
  const golpe = sacudida(frame, f(T_POS) + 4, 12);
  // Dedo: posición del cursor de la grabación en el momento equivalente.
  const sg = compAGrab(t);
  const cur = sg === null ? null : cursorEn(sg - LAG);
  const toque = TOQUES.filter((x) => t >= x && t < x + 0.5).pop();
  return (
    <div style={{ position: 'absolute', left: MON.x, top: MON.y, width: MON.w, height: MON.h, transform: `translate(${golpe.x}px, ${golpe.y}px) scale(${esc})`,
      borderRadius: 34, overflow: 'hidden', background: '#fff', boxShadow: `0 0 0 10px ${NEGRO}, 0 0 0 16px ${AMARILLO}, 0 40px 90px rgba(0,0,0,.6)` }}>
      {TRAMOS.map((tr) => (
        <Sequence key={tr.d} from={f(tr.d)} durationInFrames={f(tr.h) - f(tr.d)} layout="none">
          <OffthreadVideo src={staticFile(VIDEO)} muted trimBefore={Math.round(tr.s0 * FPS)}
            playbackRate={Math.max(0.05, (tr.s1 - tr.s0) / (tr.h - tr.d))}
            style={{ position: 'absolute', left, top, width: 1280 * s, height: 800 * s, maxWidth: 'none' }} />
        </Sequence>
      ))}
      {cur && (
        <Dedo x={left + cur.x * s} y={top + cur.y * s} abajo={!!toque && t - toque < 0.15} />
      )}
      {toque !== undefined && cur && <Onda x={left + cur.x * s} y={top + cur.y * s} p={(t - toque) / 0.5} />}
    </div>
  );
};

const cursorEn = (s: number) => {
  const c = rec.cursor as { t: number; x: number; y: number }[];
  let i = c.findIndex((p) => p.t > s);
  if (i === -1) return c[c.length - 1];
  if (i === 0) return c[0];
  const a = c[i - 1], b = c[i];
  const p = (s - a.t) / (b.t - a.t || 1);
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
};

const Dedo: React.FC<{ x: number; y: number; abajo: boolean }> = ({ x, y, abajo }) => (
  <svg width="92" height="110" viewBox="0 0 46 55" style={{ position: 'absolute', left: x - 18, top: y - 6, transform: `scale(${abajo ? 0.88 : 1})`, transformOrigin: '18px 6px', filter: 'drop-shadow(0 8px 10px rgba(0,0,0,.45))' }}>
    <path d="M14 4c0-2.2 1.8-4 4-4s4 1.8 4 4v17l3-.6c2-.4 3.8.8 4.2 2.6l.2.9 2.6-.4c2-.3 3.7 1 4 2.9l.1.7 2.2-.2c2-.2 3.7 1.3 3.8 3.3l.4 9.6c.3 6.9-4.6 12.8-11.4 13.7l-4.6.6c-4.4.6-8.8-1.3-11.4-4.9L4.3 37.7c-1.2-1.7-.8-4 .9-5.2 1.6-1.1 3.8-.8 5 .7L14 38z"
      fill="#fff" stroke={NEGRO} strokeWidth="2.2" strokeLinejoin="round" />
  </svg>
);
const Onda: React.FC<{ x: number; y: number; p: number }> = ({ x, y, p }) => (
  <>
    <div style={{ position: 'absolute', left: x, top: y, width: 140, height: 140, marginLeft: -70, marginTop: -70, borderRadius: '50%',
      border: `8px solid ${AMARILLO}`, transform: `scale(${0.3 + p * 1.1})`, opacity: 1 - p }} />
    {[0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const r = 40 + p * 70;
      return <div key={i} style={{ position: 'absolute', left: x + Math.cos(a) * r - 4, top: y + Math.sin(a) * r - 12, width: 8, height: 24, borderRadius: 4,
        background: AMARILLO, transform: `rotate(${(a * 180) / Math.PI + 90}deg)`, opacity: 1 - p }} />;
    })}
  </>
);

/** Láser rojo del lector: barre la pantalla cuando el producto escaneado cae en la cuenta. */
const T_BIP = grabAComp(8.85) ?? T_ESC_PANT + 0.9;   // cuando el silicón aparece en la cuenta
const Laser: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  if (t < T_BIP - 0.05 || t > T_BIP + 0.55) return null;
  const p = (t - T_BIP + 0.05) / 0.6;
  const y = interpolate(p, [0, 1], [-40, MON.h + 40]);
  return (
    <>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y, height: 6, background: ROJO_LASER, boxShadow: `0 0 26px 10px rgba(255,42,42,.55)` }} />
      <AbsoluteFill style={{ background: 'rgba(255,42,42,.10)', opacity: 1 - p }} />
    </>
  );
};

/** Escena del lector (stock) con el láser y el código de barras del silicón. */
const Lector: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const laser = interpolate(t, [0.25, 0.75], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const cod = spring({ frame: frame - f(0.35), fps: FPS, config: { damping: 12, stiffness: 200 } });
  const barras = '1011010011101001101110100101011100101101001110110010100111010110111010010';
  return (
    <AbsoluteFill>
      <Clip id="4292903" desde={5.5} dur={T_ESC_PANT - T_ESC} pos="55% 50%" zoom={[1.02, 1.12]} filtro="saturate(1.1) contrast(1.08)" />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.35), rgba(0,0,0,0) 30%, rgba(0,0,0,0) 60%, rgba(0,0,0,.55))' }} />
      <div style={{ position: 'absolute', left: 140, right: 140, top: 760, height: 330, background: '#fff', borderRadius: 18, transform: `scale(${cod}) rotate(-4deg)`,
        boxShadow: '0 30px 70px rgba(0,0,0,.55)', padding: '34px 46px 18px', overflow: 'hidden' }}>
        <div style={{ display: 'flex', height: 220 }}>
          {[...barras].map((b, i) => <div key={i} style={{ flex: 1, background: b === '1' ? NEGRO : '#fff' }} />)}
        </div>
        <div style={{ textAlign: 'center', fontFamily: 'monospace', fontSize: 44, letterSpacing: 10, color: NEGRO, marginTop: 8 }}>7501024280032</div>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 30 + laser * 230, height: 7, background: ROJO_LASER, boxShadow: '0 0 30px 12px rgba(255,42,42,.6)', opacity: laser > 0 && laser < 1 ? 1 : 0 }} />
      </div>
    </AbsoluteFill>
  );
};

/** Cálculo por libra que sale sobre la pantalla cuando ya se tecleó 3.5. */
const Calculo: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const t0 = (TECLAS_LIBRA[TECLAS_LIBRA.length - 1] ?? T_LIB + 3) + 0.25;
  if (t < t0 || t > T_COB - 0.05) return null;
  const pieza = (i: number) => spring({ frame: frame - f(t0 + i * 0.12), fps: FPS, config: { damping: 10, stiffness: 220, mass: 0.5 } });
  const partes: [string, string][] = [['3.5 lb', '#fff'], ['×', AMARILLO], ['$0.90', '#fff'], ['=', AMARILLO], ['$3.15', AMARILLO]];
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1235, display: 'flex', justifyContent: 'center' }}>
      <div style={{ display: 'flex', gap: 22, alignItems: 'baseline', background: NEGRO, borderRadius: 26, padding: '22px 40px 14px', border: `5px solid ${AMARILLO}`, boxShadow: '0 24px 60px rgba(0,0,0,.6)' }}>
        {partes.map(([p, c], i) => (
          <span key={i} style={{ fontFamily: ANTON, fontSize: i === 4 ? 104 : 84, color: c, transform: `translateY(${(1 - pieza(i)) * 60}px) scale(${0.5 + 0.5 * pieza(i)})`, opacity: Math.min(1, pieza(i) * 2), display: 'inline-block' }}>{p}</span>
        ))}
      </div>
    </div>
  );
};

/** Sello de goma que cae sobre el documento sellado. */
const T_GOLPE_SELLO = T_SELLO + 0.35;
const Sello: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < T_GOLPE_SELLO - 0.2 || t > T_OUT) return null;
  const e = interpolate(t, [T_GOLPE_SELLO - 0.2, T_GOLPE_SELLO], [2.6, 1], { extrapolateRight: 'clamp', easing: Easing.in(Easing.quad) });
  const op = interpolate(t, [T_GOLPE_SELLO - 0.2, T_GOLPE_SELLO - 0.05], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 800, display: 'flex', justifyContent: 'center', opacity: op }}>
      <div style={{ transform: `rotate(-11deg) scale(${e})`, border: `12px solid ${VERDE_SELLO}`, borderRadius: 30, padding: '18px 44px 10px', color: VERDE_SELLO,
        background: 'rgba(255,255,255,.88)', textAlign: 'center', fontFamily: ANTON, textTransform: 'uppercase', boxShadow: '0 20px 50px rgba(0,0,0,.35)',
        maskImage: 'radial-gradient(circle at 30% 40%, #000 60%, rgba(0,0,0,.82) 61%, #000 75%)' }}>
        <div style={{ fontSize: 58, letterSpacing: 4, lineHeight: 1 }}>Factura electrónica</div>
        <div style={{ fontSize: 150, letterSpacing: 6, lineHeight: 1.02 }}>Sellada ✓</div>
      </div>
    </div>
  );
};

const Subtitulos: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const s = SUBS.find((x) => t >= x.t0 && t < x.t1);
  if (!s) return null;
  const e = spring({ frame: frame - f(s.t0), fps: FPS, config: { damping: 12, stiffness: 260, mass: 0.5 } });
  return (
    <div style={{ position: 'absolute', left: 50, right: 50, top: 1560, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 78, lineHeight: 1.1, letterSpacing: -1,
      transform: `scale(${0.85 + 0.15 * e})` }}>
      {s.palabras.map((p, i) => (
        <span key={i} style={{ color: CLAVES.test(p.replace(/[«»¿]/g, '')) ? AMARILLO : '#fff', WebkitTextStroke: `12px ${NEGRO}`, paintOrder: 'stroke fill', marginRight: 20 }}>{p}</span>
      ))}
    </div>
  );
};

// ───────────────────────── Gancho (mudo) ─────────────────────────
const Gancho: React.FC = () => {
  const frame = useCurrentFrame();
  const g = [sacudida(frame, 3, 22), sacudida(frame, f(G1) + 3, 22), sacudida(frame, f(G2) + 3, 22)];
  const k = frame < f(G1) ? g[0] : frame < f(G2) ? g[1] : g[2];
  const FILTRO = 'saturate(.7) contrast(1.15) brightness(.78)';
  return (
    <AbsoluteFill style={{ transform: `translate(${k.x}px, ${k.y}px) scale(1.04)` }}>
      <Sequence durationInFrames={f(G1)}><Clip id="7862522" desde={2} dur={G1} pos="55% 50%" filtro={FILTRO} /></Sequence>
      <Sequence from={f(G1)} durationInFrames={f(G2) - f(G1)}><Clip id="4872863" desde={1} dur={G2 - G1} pos="38% 50%" filtro={FILTRO} zoom={[1.12, 1.28]} /></Sequence>
      <Sequence from={f(G2)} durationInFrames={f(T_POS) - f(G2)}><Clip id="8479058" desde={4} dur={T_POS - G2} pos="62% 50%" filtro={FILTRO} zoom={[1.1, 1.3]} /></Sequence>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 35%, rgba(0,0,0,.7) 100%)' }} />
      <Sequence from={2} durationInFrames={f(G1) - 2} layout="none"><Cinta texto="Más de mil productos…" y={780} rot={-5} tam={104} /></Sequence>
      <Sequence from={f(G1) + 2} durationInFrames={f(G2) - f(G1) - 2} layout="none"><Cinta texto="¿Y los precios en un cuaderno?" y={760} rot={4} tam={92} lado={-1} /></Sequence>
      <Sequence from={f(G2) + 2} durationInFrames={f(T_POS) - f(G2) - 2} layout="none"><Cinta texto="¿Sumando a mano?" y={780} rot={-3} tam={120} /></Sequence>
    </AbsoluteFill>
  );
};

/** Fondo vivo detrás del monitor: la ferretería de verdad, desenfocada, con rayas de obra. */
const Fondo: React.FC = () => (
  <AbsoluteFill>
    <Clip id="4727768" desde={6} dur={T_OUT - T_POS + 0.5} pos="50% 50%" zoom={[1.25, 1.4]} filtro="blur(14px) brightness(.42) saturate(.8)" />
    <div style={{ position: 'absolute', left: -60, right: -60, top: 1515, height: 26, transform: 'rotate(-2deg)', background: `repeating-linear-gradient(-45deg, ${NEGRO} 0 22px, ${AMARILLO} 22px 44px)`, opacity: 0.85 }} />
  </AbsoluteFill>
);

// ───────────────────────── Cierre ─────────────────────────
const WhatsApp: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z" fill="#fff" />
    <path d="M8.6 7.3c.3-.3.7-.3.9 0l.9 1.6c.2.3.1.6-.1.9l-.5.6c.7 1.3 1.8 2.3 3.1 3l.6-.5c.3-.2.6-.3.9-.1l1.6.9c.3.2.3.6 0 .9-.8 1-2 1.3-3.2.9-3.1-1.1-5.2-3.4-5.7-6-.2-1 .2-1.8.6-2.5z" fill="#25D366" />
  </svg>
);
const Cierre: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const logo = spring({ frame: frame - 2, fps: FPS, config: { damping: 10, stiffness: 140, mass: 0.7 } });
  const nombre = spring({ frame: frame - f(0.3), fps: FPS, config: { damping: 13, stiffness: 160 } });
  const cta = spring({ frame: frame - f(2.1), fps: FPS, config: { damping: 9, stiffness: 170, mass: 0.7 } });
  const lista = (i: number) => spring({ frame: frame - f(1.2 + i * 0.18), fps: FPS, config: { damping: 14, stiffness: 200 } });
  const pulso = 1 + 0.03 * Math.sin(t * 5.5) * (t > 2.8 ? 1 : 0);
  const k = sacudida(frame, 2, 16);
  return (
    <AbsoluteFill style={{ background: ACERO, fontFamily: FONT, transform: `translate(${k.x}px, ${k.y}px)` }}>
      <Clip id="4292300" desde={1} dur={dur} pos="50% 50%" zoom={[1.15, 1.3]} filtro="brightness(.32) saturate(.7) blur(3px)" />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(19,19,19,.2), rgba(19,19,19,.85) 75%)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 330, display: 'flex', justifyContent: 'center' }}>
        <Img src={staticFile('anuncio/logo-mark.svg')} style={{ width: 300, transform: `scale(${logo}) rotate(${(1 - logo) * -40}deg)`, opacity: Math.min(1, logo * 1.5) }} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 640, textAlign: 'center', color: '#fff', fontWeight: 800, fontSize: 170, letterSpacing: -5, transform: `translateY(${(1 - nombre) * 50}px)`, opacity: Math.min(1, nombre * 1.5) }}>
        Greener
      </div>
      <Sequence from={f(0.75)} layout="none"><Cinta texto="Para tu ferretería" y={880} rot={-3} tam={112} /></Sequence>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1165, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        {['Busca y escanea', 'Vende por libra', 'Factura electrónica'].map((x, i) => (
          <div key={x} style={{ display: 'flex', alignItems: 'center', gap: 18, color: '#fff', fontSize: 56, fontWeight: 700, opacity: Math.min(1, lista(i) * 1.5), transform: `translateX(${(1 - lista(i)) * -80}px)` }}>
            <span style={{ width: 46, height: 46, borderRadius: 12, background: VERDE, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            {x}
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1500, display: 'flex', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '30px 60px 30px 44px', borderRadius: 999, background: '#25D366', color: '#fff', fontWeight: 800, fontSize: 66,
          boxShadow: '0 24px 60px rgba(37,211,102,.45), 0 0 0 7px rgba(255,255,255,.2)', transform: `scale(${(0.6 + 0.4 * cta) * pulso})`, opacity: Math.min(1, cta * 2) }}>
          <WhatsApp size={92} />
          <span>7011-2835</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ───────────────────────── Música con ducking ─────────────────────────
const INTERVALOS = VOCES.map((id) => [VINI[id], VINI[id] + D[id]] as const);
function volumenMusica(frame: number): number {
  const t = frame / FPS;
  let duck = 0;
  for (const [a, b] of INTERVALOS) duck = Math.max(duck, interpolate(t, [a - 0.2, a, b, b + 0.3], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const libre = 0.5;
  const v = libre - (libre - 0.13) * duck;
  return v * interpolate(t, [DURACION_FERRE - 0.9, DURACION_FERRE], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
}

const Efecto: React.FC<{ t: number; n: string; v: number; desde?: number }> = ({ t, n, v, desde = 0 }) => (
  <Sequence from={Math.max(0, f(t))} layout="none"><Audio src={SFX(n)} volume={v} trimBefore={f(desde)} /></Sequence>
);

export const AnuncioFerreteria: React.FC = () => {
  const sec = (desde: number, hasta: number) => ({ from: f(desde), durationInFrames: f(hasta) - f(desde) });
  return (
    <AbsoluteFill style={{ background: NEGRO, fontFamily: FONT }}>
      <Sequence {...sec(0, T_POS)}><Gancho /></Sequence>
      <Sequence {...sec(T_POS, T_OUT)}><Fondo /></Sequence>
      <Monitor />
      <Sequence {...sec(T_ESC, T_ESC_PANT)}><Lector /></Sequence>
      <Etiqueta texto="Busca" t0={T_BUSCA + 0.2} t1={T_ESC - 0.05} icono={ico.lupa} />
      <Etiqueta texto="Escanea" t0={T_ESC_PANT + 0.1} t1={T_LIB - 0.05} icono={ico.barras} />
      <Etiqueta texto="Por libra" t0={T_LIB + 0.2} t1={T_COB - 0.05} icono={ico.balanza} />
      <Etiqueta texto="Cobra y factura" t0={T_COB + 0.2} t1={T_OUT - 0.05} icono={ico.recibo} />
      <Calculo />
      <Sello />
      <Subtitulos />
      <Sequence {...sec(T_OUT, DURACION_FERRE)}><Cierre dur={DURACION_FERRE - T_OUT} /></Sequence>

      {/* ── Voz ── */}
      {VOCES.map((id) => (
        <Sequence key={id} from={f(VINI[id])} layout="none"><Audio src={staticFile(`voz/anuncio-ferreteria/${id}.${EXT}`)} volume={1} /></Sequence>
      ))}
      <Audio src={staticFile('anuncio-ferreteria/mi-gente.mp3')} volume={volumenMusica} />

      {/* ── Efectos ── */}
      <Efecto t={0.03} n="cinta" v={0.6} />
      <Efecto t={0.08} n="martillo" v={0.55} />
      <Efecto t={G1 + 0.03} n="cinta" v={0.6} />
      <Efecto t={G1 + 0.08} n="martillo-madera" v={0.6} />
      <Efecto t={G2 + 0.03} n="cinta" v={0.6} />
      <Efecto t={G2 + 0.08} n="martillo" v={0.55} />
      <Efecto t={T_POS - 0.12} n="metal-woosh" v={0.5} />
      <Efecto t={T_POS + 0.1} n="golpe-fabrica" v={0.35} />
      {[0, 1, 2, 3].map((i) => <Efecto key={`k${i}`} t={5.53 + i * 0.107} n="tecla" v={0.35} />)}
      <Efecto t={T_ESC - 0.1} n="woosh-rapido" v={0.4} />
      {/* Un solo bip: cuando el láser termina de pasar por el código de barras. */}
      <Efecto t={T_ESC + 0.7} n="bip" v={0.7} />
      <Efecto t={T_BIP} n="pop" v={0.45} />
      <Efecto t={T_ESC_PANT - 0.08} n="metal-woosh" v={0.35} />
      {TECLAS_LIBRA.map((t) => <Efecto key={`a${t}`} t={t - 0.02} n="tecla-atm" v={0.5} />)}
      <Efecto t={(TECLAS_LIBRA[TECLAS_LIBRA.length - 1] ?? T_LIB + 3) + 0.25} n="pop" v={0.5} />
      {TOQUES.filter((t) => !TECLAS_LIBRA.some((k) => Math.abs(k - t) < 0.01)).map((t) => <Efecto key={`t${t}`} t={t - 0.03} n="tecla" v={0.4} />)}
      <Efecto t={T_COBRADA + 0.05} n="monedas" v={0.55} />
      <Efecto t={T_GOLPE_SELLO - 0.02} n="martillo" v={0.75} />
      <Efecto t={T_GOLPE_SELLO} n="golpe-fabrica" v={0.35} />
      <Efecto t={T_OUT - 0.1} n="woosh-rapido" v={0.4} />
      <Efecto t={T_OUT + 0.06} n="golpe-fabrica" v={0.4} />
      <Efecto t={T_OUT + 0.75} n="cinta" v={0.55} />
      <Efecto t={T_OUT + 2.1} n="revelar" v={0.45} />
      {[0, 1, 2].map((i) => <Efecto key={`l${i}`} t={T_OUT + 1.2 + i * 0.18} n="pop" v={0.35} />)}
    </AbsoluteFill>
  );
};
