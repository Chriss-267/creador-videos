import React from 'react';
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, Easing,
} from 'remotion';
import { loadFont as cargarTiza } from '@remotion/google-fonts/CaveatBrush';
import { FONT } from './theme';
import voz from './data/anuncio-restaurante2/voz.json';
import rec from './data/anuncio-restaurante2/rec.json';

/**
 * 2.º anuncio de RESTAURANTE para Meta (9:16, ~31 s): «cuenta separada». Estilo propio de pizarra de bistró: letra
 * de tiza, fondo de pizarra, campanilla de cocina, ticket que se rompe en dos y sello de goma rojo.
 *
 *   0–3.6 s   gancho mudo escrito con tiza: «¿Era SIN cebolla?» · «¿Nos trae la cuenta separada?» · «¿Y la propina?»
 *   3.6–9.2   mapa → mesa T4 → platillos con foto
 *   9.2–13.4  «sin cebolla» → enviar a cocina (campanilla)
 *   13.4–18   cobro: quita lo del otro; propina 10 % automática → ticket partido en dos
 *   18–23     cobra → venta cobrada → factura sellada (sello de goma)
 *   23–fin    cierre: Greener para tu restaurante, WhatsApp
 *
 * Grabación: GREENER_VIEW=1280x800@2 node scripts/grabar-restaurante2.mjs --modulo=anuncio-restaurante2
 * Render: node scripts/render-anuncio-restaurante2.mjs
 */
const { fontFamily: TIZA } = cargarTiza('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] });

export const FPS = 30;
export const TAMANO_REST2 = { w: 1080, h: 1920 };
const f = (s: number) => Math.round(s * FPS);
const VIDEO = 'rec/anuncio-restaurante2.mp4';
const CLIP = (id: string) => staticFile(`anuncio-rest2/clips/${id}.mp4`);
const SFX = (n: string) => staticFile(`anuncio-rest2/sfx/${n}.mp3`);

const PIZARRA = '#1E2622';
const PIZARRA2 = '#2A3530';
const TIZA_C = '#F4F1E8';
const TOMATE = '#E4572E';
const MOSTAZA = '#F2B33D';
const PAPEL = '#FFF8EC';
const MADERA = '#8A5A35';

const D = {
  intro: voz.intro.duracion, cocina: voz.partes.cocina.duracion, separar: voz.partes.separar.duracion,
  cobra: voz.partes.cobra.duracion, outro: voz.outro.duracion,
};

// ───────────────────────── Línea de tiempo (s) ─────────────────────────
const G1 = 1.2, G2 = 2.4;
const T_POS = 3.6;
const T_ORDEN = 5.4;
const T_IND = Math.max(9.2, T_POS + 0.1 + D.intro + 0.3);
const T_ENV = T_IND + 2.4;
const T_SEP = Math.max(T_ENV + 2.6, T_IND + 0.1 + D.cocina + 0.15);
const T_PAGO = Math.max(T_SEP + 4.6, T_SEP + 0.1 + D.separar + 0.3);
const T_SELLO = T_PAGO + 2.6;
const T_OUT = Math.max(T_SELLO + 2.4, T_PAGO + 0.1 + D.cobra + 0.4);
export const DURACION_REST2 = Math.round((T_OUT + 0.3 + D.outro + 0.9) * FPS) / FPS;

const VINI = { intro: T_POS + 0.15, cocina: T_IND + 0.1, separar: T_SEP + 0.1, cobra: T_PAGO + 0.1, outro: T_OUT + 0.3 };
type IdVoz = keyof typeof VINI;
const VOCES: IdVoz[] = ['intro', 'cocina', 'separar', 'cobra', 'outro'];

// ───────────────────────── Pantalla: tramos (composición → grabación) ─────────────────────────
interface Tramo { d: number; h: number; s0: number; s1: number }
const TRAMOS: Tramo[] = [
  { d: T_POS, h: T_ORDEN, s0: 1.3, s1: 4.9 },          // mapa → T4 → abrir cuenta
  { d: T_ORDEN, h: T_IND, s0: 7.9, s1: 15.9 },         // 4 platillos con foto
  { d: T_IND, h: T_ENV, s0: 17.3, s1: 23.0 },          // «Sin cebolla»
  { d: T_ENV, h: T_SEP, s0: 23.4, s1: 26.45 },         // enviar a cocina → mapa con T4 ocupada
  { d: T_SEP, h: T_PAGO, s0: 31.1, s1: 38.1 },         // quitar churrasco y cerveza; propina; Factura
  { d: T_PAGO, h: T_SELLO, s0: 38.4, s1: 45.2 },       // cobrar → venta cobrada
  { d: T_SELLO, h: T_OUT, s0: 52.0, s1: 52.0 + (T_OUT - T_SELLO) },  // factura sellada
];
const compAGrab = (t: number) => {
  const tr = TRAMOS.find((x) => t >= x.d && t < x.h);
  return tr ? tr.s0 + ((t - tr.d) * (tr.s1 - tr.s0)) / (tr.h - tr.d) : null;
};
const grabAComp = (s: number) => {
  const tr = TRAMOS.find((x) => s >= x.s0 && s <= x.s1);
  return tr ? tr.d + ((s - tr.s0) * (tr.h - tr.d)) / (tr.s1 - tr.s0) : null;
};
const LAG = 0.55;
const TOQUES = (rec.clics as number[]).map((c) => grabAComp(c + LAG) ?? grabAComp(c)).filter((x): x is number => x !== null);
const T_PANEL = grabAComp(2.5) ?? 4.2;           // panel de la mesa abierto
const T_CHIP = grabAComp(20.9) ?? T_IND + 1.4;   // «Sin cebolla» marcado
const T_MAPA = grabAComp(25.9) ?? T_ENV + 1.4;   // vuelve el mapa con T4 ocupada
const T_QUITA2 = grabAComp(35.0) ?? T_SEP + 2.6; // ya se quitó lo del otro
const T_COBRADA = grabAComp(44.3) ?? T_SELLO - 0.4;

interface Cam { t: number; cx: number; cy: number; w: number }
const CAM: Cam[] = [
  { t: T_POS, cx: 640, cy: 420, w: 900 },
  { t: T_PANEL - 0.25, cx: 640, cy: 400, w: 820 },
  { t: T_PANEL + 0.2, cx: 1000, cy: 260, w: 640 },              // panel de T4 con «Abrir cuenta nueva»
  { t: T_ORDEN - 0.01, cx: 1000, cy: 260, w: 640 },
  { t: T_ORDEN, cx: 760, cy: 400, w: 960 },                     // catálogo con fotos + cuenta
  { t: T_IND - 0.9, cx: 760, cy: 400, w: 960 },
  { t: T_IND - 0.3, cx: 1060, cy: 250, w: 560 },                // la cuenta con 4 platillos
  { t: T_IND + 0.25, cx: 1060, cy: 250, w: 560 },
  { t: T_IND + 0.6, cx: 640, cy: 380, w: 600 },                 // modal de la hamburguesa
  { t: T_ENV - 0.15, cx: 640, cy: 390, w: 620 },
  { t: T_ENV + 0.1, cx: 1060, cy: 520, w: 600 },                // «Enviar a cocina»
  { t: T_MAPA - 0.05, cx: 1060, cy: 540, w: 600 },
  { t: T_MAPA + 0.05, cx: 640, cy: 420, w: 1000 },              // mapa con T4 roja
  { t: T_SEP - 0.01, cx: 640, cy: 420, w: 1000 },
  { t: T_SEP, cx: 440, cy: 330, w: 720 },                       // platillos a cobrar
  { t: T_QUITA2 + 0.2, cx: 440, cy: 340, w: 720 },
  { t: T_QUITA2 + 0.8, cx: 760, cy: 470, w: 1040 },             // propina + total $9.02
  { t: T_PAGO - 0.9, cx: 760, cy: 470, w: 1040 },
  { t: T_PAGO - 0.5, cx: 1040, cy: 400, w: 560 },               // Documento: Factura
  { t: T_PAGO, cx: 1040, cy: 420, w: 560 },
  { t: T_PAGO + 0.3, cx: 640, cy: 400, w: 1060 },               // diálogo de cobro
  { t: T_COBRADA - 0.2, cx: 640, cy: 400, w: 1060 },
  { t: T_COBRADA + 0.1, cx: 640, cy: 330, w: 560 },             // venta cobrada
  { t: T_SELLO - 0.01, cx: 640, cy: 330, w: 560 },
  { t: T_SELLO, cx: 560, cy: 520, w: 860 },                     // factura con «Sellado por Hacienda»
  { t: T_OUT, cx: 560, cy: 560, w: 800 },
];
const camEn = (t: number): Cam => {
  const i = CAM.findIndex((c) => c.t > t);
  if (i === -1) return CAM[CAM.length - 1];
  if (i === 0) return CAM[0];
  const a = CAM[i - 1], b = CAM[i];
  const p = Easing.inOut(Easing.cubic)(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  return { t, cx: a.cx + (b.cx - a.cx) * p, cy: a.cy + (b.cy - a.cy) * p, w: a.w + (b.w - a.w) * p };
};

const MON = { x: 50, y: 400, w: 980, h: 1060 };

// ───────────────────────── Subtítulos ─────────────────────────
const CLAVES = /^(mesa,?|foto\.?|libreta\.?|cebolla\??|cocina\.?|separada\??|propina|sola\.?|factura|electrónica|sellada|hacienda\.?)$/i;
const TEXTOS: Record<string, string> = {
  intro: 'Tocas la mesa, y la orden entra con foto. Sin libreta.',
  cocina: '¿Sin cebolla? Se lo anotas, y la comanda llega clarita a cocina.',
  separar: '¿Cuenta separada? Quitas lo del otro, y la propina se calcula sola.',
  cobra: 'Cobras, y la factura electrónica sale sellada por Hacienda.',
};
interface Trozo { t0: number; t1: number; palabras: string[] }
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
const SUBS = (['intro', 'cocina', 'separar', 'cobra'] as IdVoz[]).flatMap(trozos);

// ───────────────────────── Piezas ─────────────────────────
const Clip: React.FC<{ id: string; desde: number; dur: number; pos?: string; zoom?: [number, number]; filtro?: string }> = ({ id, desde, dur, pos = '50% 50%', zoom = [1.04, 1.14], filtro }) => {
  const frame = useCurrentFrame();
  const z = interpolate(frame, [0, f(dur)], zoom);
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <OffthreadVideo src={CLIP(id)} muted trimBefore={f(desde)}
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `scale(${z})`, filter: filtro }} />
    </AbsoluteFill>
  );
};

/** Textura de tiza: polvo blanco irregular (ruido SVG) para pizarras y letras. */
const Polvo: React.FC<{ op?: number; id: string }> = ({ op = 0.12, id }) => (
  <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: op, mixBlendMode: 'screen', pointerEvents: 'none' }}>
    <filter id={id}><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.6 -0.75" /></filter>
    <rect width="100%" height="100%" filter={`url(#${id})`} />
  </svg>
);

/** Texto escrito con tiza: se revela de izquierda a derecha, como si se fuera escribiendo. */
const Escrito: React.FC<{ texto: string; desde: number; dur?: number; tam: number; color?: string; estilo?: React.CSSProperties }> = ({ texto, desde, dur = 0.6, tam, color = TIZA_C, estilo }) => {
  const t = useCurrentFrame() / FPS;
  const p = interpolate(t, [desde, desde + dur], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.quad) });
  return (
    <span style={{ display: 'inline-block', fontFamily: TIZA, fontSize: tam, color, lineHeight: 1.02, clipPath: `inset(-20% ${100 - p}% -20% -5%)`,
      textShadow: `0 0 2px ${color}88, 0 0 10px rgba(255,255,255,.12)`, ...estilo }}>{texto}</span>
  );
};

/** Raya de tiza (subrayado o círculo a mano). */
const Raya: React.FC<{ d: string; desde: number; dur?: number; color?: string; ancho?: number; w: number; h: number; vb: string }> = ({ d, desde, dur = 0.35, color = MOSTAZA, ancho = 6, w, h, vb }) => {
  const t = useCurrentFrame() / FPS;
  const p = interpolate(t, [desde, desde + dur], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <svg width={w} height={h} viewBox={vb} style={{ overflow: 'visible' }}>
      <path d={d} fill="none" stroke={color} strokeWidth={ancho} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={p} style={{ filter: `drop-shadow(0 0 3px ${color}66)` }} />
    </svg>
  );
};

/** Pizarrita del gancho: marco de madera, fondo de pizarra y la pregunta escrita con tiza. */
const Pizarrita: React.FC<{ linea1: string; linea2?: string; y: number; desde?: number; rot?: number }> = ({ linea1, linea2, y, desde = 0.02, rot = -2 }) => {
  const frame = useCurrentFrame();
  const e = spring({ frame: frame - f(desde) + 2, fps: FPS, config: { damping: 11, stiffness: 170, mass: 0.6 } });
  return (
    <div style={{ position: 'absolute', left: 70, right: 70, top: y, transform: `translateY(${(1 - e) * 140}px) rotate(${rot}deg)`, opacity: Math.min(1, e * 2) }}>
      <div style={{ position: 'relative', background: PIZARRA, border: `16px solid ${MADERA}`, borderRadius: 14, padding: '34px 40px 40px', textAlign: 'center',
        boxShadow: '0 30px 60px rgba(0,0,0,.55), inset 0 0 60px rgba(0,0,0,.55)', overflow: 'hidden' }}>
        <Polvo id={`pz${y}${linea1.length}`} op={0.16} />
        <div><Escrito texto={linea1} desde={desde} dur={0.28} tam={104} /></div>
        {linea2 && <div><Escrito texto={linea2} desde={desde + 0.26} dur={0.3} tam={104} color={MOSTAZA} /></div>}
      </div>
    </div>
  );
};

/** Rótulo del paso: escrito con tiza arriba del monitor, con número en círculo y subrayado. */
const Rotulo: React.FC<{ n: string; texto: string; t0: number; t1: number }> = ({ n, texto, t0, t1 }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < t0 || t > t1) return null;
  const e = spring({ frame: frame - f(t0), fps: FPS, config: { damping: 12, stiffness: 200, mass: 0.5 } });
  const sale = interpolate(t, [t1 - 0.18, t1], [1, 0], { extrapolateLeft: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 150, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 26, opacity: sale }}>
      <div style={{ width: 104, height: 104, borderRadius: '50%', border: `6px solid ${MOSTAZA}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: TIZA, fontSize: 76, color: MOSTAZA, transform: `scale(${e}) rotate(${(1 - e) * -90}deg)` }}>{n}</div>
      <div style={{ position: 'relative' }}>
        <Escrito texto={texto} desde={t0 + 0.08} dur={0.42} tam={116} />
        <div style={{ position: 'absolute', left: 0, bottom: -26 }}>
          <Raya d="M4 14 C 120 2, 260 22, 420 8" desde={t0 + 0.45} w={430} h={24} vb="0 0 430 24" />
        </div>
      </div>
    </div>
  );
};

/** La pantalla grabada con cámara, dedo, toques y lo que se marca encima. */
const Monitor: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (!TRAMOS.some((x) => t >= x.d && t < x.h)) return null;
  const cam = camEn(t);
  const s = MON.w / cam.w;
  const left = MON.w / 2 - cam.cx * s;
  const top = MON.h / 2 - cam.cy * s;
  const entra = spring({ frame: frame - f(T_POS), fps: FPS, config: { damping: 14, stiffness: 150, mass: 0.7 } });
  const esc = t < T_ORDEN ? 0.8 + 0.2 * entra : 1;
  const sg = compAGrab(t);
  const cur = sg === null ? null : cursorEn(sg - LAG);
  const toque = TOQUES.filter((x) => t >= x && t < x + 0.5).pop();
  const P = (x: number, y: number) => ({ x: left + x * s, y: top + y * s });
  return (
    <div style={{ position: 'absolute', left: MON.x, top: MON.y, width: MON.w, height: MON.h, transform: `scale(${esc}) rotate(${(1 - entra) * -3}deg)`, borderRadius: 26, overflow: 'hidden', background: '#fff',
      boxShadow: `0 0 0 10px ${PAPEL}, 0 0 0 14px ${MADERA}, 0 40px 90px rgba(0,0,0,.6)` }}>
      {TRAMOS.map((tr) => (
        <Sequence key={tr.d} from={f(tr.d)} durationInFrames={f(tr.h) - f(tr.d)} layout="none">
          <OffthreadVideo src={staticFile(VIDEO)} muted trimBefore={Math.round(tr.s0 * FPS)}
            playbackRate={Math.max(0.05, (tr.s1 - tr.s0) / (tr.h - tr.d))}
            style={{ position: 'absolute', left, top, width: 1280 * s, height: 800 * s, maxWidth: 'none' }} />
        </Sequence>
      ))}
      <CirculoTiza P={P} s={s} />
      {cur && <Dedo x={left + cur.x * s} y={top + cur.y * s} abajo={!!toque && t - toque < 0.15} />}
      {toque !== undefined && cur && <Onda x={left + cur.x * s} y={top + cur.y * s} p={(t - toque) / 0.5} />}
    </div>
  );
};

/** Círculo de tiza alrededor del chip «Sin cebolla» (px CSS de la grabación: 442,370 87×36). */
const CirculoTiza: React.FC<{ P: (x: number, y: number) => { x: number; y: number }; s: number }> = ({ P, s }) => {
  const t = useCurrentFrame() / FPS;
  if (t < T_CHIP || t > T_ENV - 0.1) return null;
  const a = P(442 - 22, 370 - 18);
  const w = (87 + 44) * s, h = (36 + 36) * s;
  return (
    <div style={{ position: 'absolute', left: a.x, top: a.y, width: w, height: h }}>
      <Raya d="M50 4 C 90 0, 100 30, 96 52 C 90 98, 10 100, 4 60 C 0 20, 40 2, 70 6" desde={T_CHIP} dur={0.4} color={TOMATE} ancho={4.5} w={w} h={h} vb="0 0 100 100" />
    </div>
  );
};

const cursorEn = (s: number) => {
  const c = rec.cursor as { t: number; x: number; y: number }[];
  const i = c.findIndex((p) => p.t > s);
  if (i === -1) return c[c.length - 1];
  if (i === 0) return c[0];
  const a = c[i - 1], b = c[i];
  const p = (s - a.t) / (b.t - a.t || 1);
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
};

const Dedo: React.FC<{ x: number; y: number; abajo: boolean }> = ({ x, y, abajo }) => (
  <svg width="88" height="106" viewBox="0 0 46 55" style={{ position: 'absolute', left: x - 17, top: y - 6, transform: `scale(${abajo ? 0.88 : 1})`, transformOrigin: '18px 6px', filter: 'drop-shadow(0 8px 10px rgba(0,0,0,.35))' }}>
    <path d="M14 4c0-2.2 1.8-4 4-4s4 1.8 4 4v17l3-.6c2-.4 3.8.8 4.2 2.6l.2.9 2.6-.4c2-.3 3.7 1 4 2.9l.1.7 2.2-.2c2-.2 3.7 1.3 3.8 3.3l.4 9.6c.3 6.9-4.6 12.8-11.4 13.7l-4.6.6c-4.4.6-8.8-1.3-11.4-4.9L4.3 37.7c-1.2-1.7-.8-4 .9-5.2 1.6-1.1 3.8-.8 5 .7L14 38z"
      fill="#fff" stroke={TOMATE} strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
);
const Onda: React.FC<{ x: number; y: number; p: number }> = ({ x, y, p }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: 140, height: 140, marginLeft: -70, marginTop: -70, borderRadius: '50%',
    border: `6px dashed ${MOSTAZA}`, transform: `scale(${0.35 + p * 1.1}) rotate(${p * 90}deg)`, opacity: 1 - p }} />
);

/** Campanilla de cocina: «¡Comanda a cocina!» cuando se envía la orden. */
const Campanilla: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const t0 = (TOQUES.find((x) => x > T_ENV - 0.05 && x < T_SEP) ?? T_ENV + 1) + 0.05;
  if (t < t0 || t > T_SEP - 0.02) return null;
  const e = spring({ frame: frame - f(t0), fps: FPS, config: { damping: 9, stiffness: 200, mass: 0.6 } });
  const golpe = interpolate(t, [t0 + 0.18, t0 + 0.26, t0 + 0.4], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ondas = interpolate(t, [t0 + 0.25, t0 + 0.9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const sale = interpolate(t, [T_SEP - 0.2, T_SEP - 0.02], [1, 0], { extrapolateLeft: 'clamp' });
  return (
    <AbsoluteFill style={{ opacity: sale }}>
      <AbsoluteFill style={{ background: 'rgba(15,20,17,.55)', opacity: Math.min(1, e) }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 640, display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${0.5 + 0.5 * e})` }}>
        <div style={{ position: 'relative', width: 420, height: 330 }}>
          {[0, 1].map((i) => (
            <div key={i} style={{ position: 'absolute', left: 210 - (190 + i * 70) * (0.6 + ondas * 0.6), top: 150 - (130 + i * 50) * (0.6 + ondas * 0.6),
              width: (380 + i * 140) * (0.6 + ondas * 0.6), height: (260 + i * 100) * (0.6 + ondas * 0.6), borderRadius: '50%', border: `6px solid ${MOSTAZA}`, opacity: (1 - ondas) * 0.9 }} />
          ))}
          <svg width="420" height="330" viewBox="0 0 120 94" style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 18px 24px rgba(0,0,0,.5))' }}>
            <defs><linearGradient id="camp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFF0B8" /><stop offset=".45" stopColor={MOSTAZA} /><stop offset="1" stopColor="#9C6A10" /></linearGradient></defs>
            <rect x="58" y={8 + golpe * 5} width="4" height="10" rx="2" fill="#5a4a2a" />
            <ellipse cx="60" cy={8 + golpe * 5} rx="7" ry="3.4" fill="#3b3226" />
            <path d="M18 74 C 18 40, 36 22, 60 22 C 84 22, 102 40, 102 74 Z" fill="url(#camp)" />
            <path d="M30 60 C 32 44, 42 34, 54 31" fill="none" stroke="#fff8" strokeWidth="3" strokeLinecap="round" />
            <rect x="8" y="74" width="104" height="10" rx="5" fill="#2b2b2b" />
          </svg>
        </div>
        <div style={{ marginTop: 10, background: PAPEL, color: PIZARRA, borderRadius: 18, padding: '14px 40px 18px', boxShadow: '0 20px 40px rgba(0,0,0,.45)', transform: 'rotate(-2deg)' }}>
          <span style={{ fontFamily: TIZA, fontSize: 96, color: TOMATE }}>¡Comanda a cocina!</span>
        </div>
        <div style={{ marginTop: 18, fontFamily: FONT, fontWeight: 800, fontSize: 46, color: '#fff', textShadow: '0 3px 10px rgba(0,0,0,.6)' }}>Mesa T4 · hamburguesa <span style={{ color: MOSTAZA }}>sin cebolla</span></div>
      </div>
    </AbsoluteFill>
  );
};

/** El ticket de la mesa se parte en dos: lo tuyo (con la propina) y lo del otro. */
const Partido: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const t0 = T_QUITA2 + 0.35;
  if (t < t0 || t > T_PAGO - 0.5) return null;
  const e = spring({ frame: frame - f(t0), fps: FPS, config: { damping: 13, stiffness: 190, mass: 0.6 } });
  const rompe = spring({ frame: frame - f(t0 + 0.55), fps: FPS, config: { damping: 12, stiffness: 120, mass: 0.8 } });
  const sale = interpolate(t, [T_PAGO - 0.7, T_PAGO - 0.5], [1, 0], { extrapolateLeft: 'clamp' });
  const corte = 'polygon(0 0, 100% 0, 100% 100%, 0 100%)';
  const fila = (a: string, b: string, fuerte = false, color = PIZARRA) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: '"Courier New", monospace', fontWeight: fuerte ? 800 : 600, fontSize: fuerte ? 40 : 32, color, lineHeight: 1.35 }}>
      <span>{a}</span><span>{b}</span>
    </div>
  );
  const zig = (lado: 'der' | 'izq') => {
    const pts = Array.from({ length: 15 }, (_, i) => `${lado === 'der' ? (i % 2 ? 100 : 94) : (i % 2 ? 0 : 6)}% ${(i / 14) * 100}%`);
    return lado === 'der' ? `polygon(0 0, ${pts.join(', ')}, 0 100%)` : `polygon(${pts.join(', ')}, 100% 100%, 100% 0)`;
  };
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1040, display: 'flex', justifyContent: 'center', opacity: sale * Math.min(1, e * 2), transform: `translateY(${(1 - e) * 120}px)` }}>
      <div style={{ position: 'relative', display: 'flex', clipPath: corte }}>
        <div style={{ width: 470, background: PAPEL, padding: '26px 40px 30px 30px', clipPath: zig('der'), transform: `translateX(${-rompe * 34}px) rotate(${-rompe * 4}deg)`, boxShadow: '0 20px 40px rgba(0,0,0,.4)' }}>
          <div style={{ fontFamily: TIZA, fontSize: 60, color: TOMATE, marginBottom: 6 }}>Tú</div>
          {fila('Hamburguesa', '6.22')}
          {fila('Limonada', '1.98')}
          {fila('Propina 10%', '0.82', false, '#1d7a3a')}
          <div style={{ borderTop: `3px dashed ${PIZARRA}55`, margin: '10px 0 6px' }} />
          {fila('TOTAL', '$9.02', true)}
        </div>
        <div style={{ width: 400, background: '#F1E8D6', padding: '26px 30px 30px 44px', clipPath: zig('izq'), transform: `translateX(${rompe * 34}px) rotate(${rompe * 5}deg)`, boxShadow: '0 20px 40px rgba(0,0,0,.4)' }}>
          <div style={{ fontFamily: TIZA, fontSize: 60, color: '#6b6b6b', marginBottom: 6 }}>Tu amigo</div>
          {fila('Churrasco', '15.26', false, '#6b6b6b')}
          {fila('Cerveza', '2.83', false, '#6b6b6b')}
          <div style={{ borderTop: '3px dashed #6b6b6b55', margin: '10px 0 6px' }} />
          {fila('Paga', 'después', true, '#6b6b6b')}
        </div>
      </div>
      <div style={{ position: 'absolute', left: 120, top: -70, width: 170, height: 170, borderRadius: '50%', background: MOSTAZA, color: PIZARRA, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        transform: `rotate(-12deg) scale(${spring({ frame: frame - f(t0 + 0.8), fps: FPS, config: { damping: 8, stiffness: 220, mass: 0.5 } })})`, boxShadow: '0 12px 28px rgba(0,0,0,.4)' }}>
        <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 30, lineHeight: 1 }}>Propina</span>
        <span style={{ fontFamily: TIZA, fontSize: 64, lineHeight: 1 }}>sola</span>
      </div>
    </div>
  );
};

/** Sello de goma rojo: «SELLADA · HACIENDA», cae y deja tinta. */
const T_GOLPE = T_SELLO + 0.45;
const SelloGoma: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < T_GOLPE - 0.3 || t > T_OUT) return null;
  const baja = interpolate(t, [T_GOLPE - 0.3, T_GOLPE], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) });
  const rebote = spring({ frame: frame - f(T_GOLPE), fps: FPS, config: { damping: 8, stiffness: 300, mass: 0.4 } });
  const esc = t < T_GOLPE ? 2.6 - 1.6 * baja : 1 + (1 - rebote) * 0.08;
  const temblor = t > T_GOLPE && t < T_GOLPE + 0.18 ? Math.sin(t * 160) * 6 : 0;
  return (
    <AbsoluteFill style={{ transform: `translate(${temblor}px, ${-temblor}px)` }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 820, display: 'flex', justifyContent: 'center' }}>
        <div style={{ position: 'relative', transform: `rotate(-9deg) scale(${esc})`, opacity: Math.min(1, baja * 1.5), border: `14px solid ${TOMATE}`, borderRadius: 26, padding: '22px 56px 26px',
          color: TOMATE, textAlign: 'center', background: 'rgba(255,248,236,.88)', boxShadow: t >= T_GOLPE ? '0 14px 30px rgba(0,0,0,.35)' : '0 60px 80px rgba(0,0,0,.35)', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 8, border: `4px solid ${TOMATE}`, borderRadius: 14 }} />
          <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 40, letterSpacing: 8 }}>FACTURA ELECTRÓNICA</div>
          <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: 150, lineHeight: 1, letterSpacing: 4 }}>SELLADA</div>
          <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 40, letterSpacing: 6 }}>✓ POR HACIENDA</div>
          {/* tinta irregular */}
          <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, mixBlendMode: 'screen', opacity: 0.55 }}>
            <filter id="tinta"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="9" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.2 -1.25" /></filter>
            <rect width="100%" height="100%" filter="url(#tinta)" />
          </svg>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Subtítulos en tiras de papel; las palabras clave en tomate. */
const Subtitulos: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const s = SUBS.find((x) => t >= x.t0 && t < x.t1);
  if (!s) return null;
  const e = spring({ frame: frame - f(s.t0), fps: FPS, config: { damping: 13, stiffness: 260, mass: 0.5 } });
  return (
    <div style={{ position: 'absolute', left: 40, right: 40, top: 1585, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 14, transform: `translateY(${(1 - e) * 24}px)`, opacity: Math.min(1, e * 2) }}>
      {s.palabras.map((p, i) => {
        const clave = CLAVES.test(p.replace(/[«»¿]/g, ''));
        return (
          <span key={i} style={{ background: clave ? TOMATE : PAPEL, color: clave ? '#fff' : PIZARRA, fontFamily: FONT, fontWeight: 800, fontSize: 70, lineHeight: 1.1,
            padding: '6px 18px 10px', borderRadius: 6, letterSpacing: -1, transform: `rotate(${(i % 2 ? 1 : -1) * 1.2}deg)`, boxShadow: '0 10px 24px rgba(0,0,0,.35)' }}>{p}</span>
        );
      })}
    </div>
  );
};

// ───────────────────────── Gancho (mudo) ─────────────────────────
const Gancho: React.FC = () => {
  const FILTRO = 'saturate(1.05) contrast(1.05) brightness(.8)';
  return (
    <AbsoluteFill style={{ background: PIZARRA }}>
      <Sequence durationInFrames={f(G1)}><Clip id="34697259" desde={0.3} dur={G1} pos="50% 60%" filtro={FILTRO} zoom={[1.15, 1.3]} /></Sequence>
      <Sequence from={f(G1)} durationInFrames={f(G2) - f(G1)}><Clip id="6327631" desde={3} dur={G2 - G1} pos="45% 50%" filtro={FILTRO} zoom={[1.25, 1.35]} /></Sequence>
      <Sequence from={f(G2)} durationInFrames={f(T_POS) - f(G2)}><Clip id="7669652" desde={8.2} dur={T_POS - G2} pos="55% 50%" filtro={FILTRO} zoom={[1.1, 1.2]} /></Sequence>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.3), rgba(0,0,0,0) 40%, rgba(0,0,0,.45))' }} />
      <Sequence durationInFrames={f(G1)} layout="none"><Pizarrita linea1="¿Era" linea2="SIN cebolla?" y={1120} rot={-2.5} /></Sequence>
      <Sequence from={f(G1)} durationInFrames={f(G2) - f(G1)} layout="none"><Pizarrita linea1="¿Nos trae la" linea2="cuenta separada?" y={1120} rot={2} /></Sequence>
      <Sequence from={f(G2)} durationInFrames={f(T_POS) - f(G2)} layout="none"><Pizarrita linea1="¿Y la propina," linea2="cuánto es?" y={1120} rot={-1.5} /></Sequence>
    </AbsoluteFill>
  );
};

/** Corte en pizarra: borrón de tiza que barre la pantalla entre el gancho y el POS. */
const Borron: React.FC<{ en: number }> = ({ en }) => {
  const t = useCurrentFrame() / FPS;
  const p = interpolate(t, [en - 0.22, en + 0.22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
  if (p <= 0 || p >= 1) return null;
  const x = -1200 + p * 2400;
  return (
    <div style={{ position: 'absolute', top: -200, bottom: -200, left: x, width: 1300, transform: 'skewX(-14deg)', background: `linear-gradient(90deg, transparent, ${PIZARRA2} 18%, ${PIZARRA} 50%, ${PIZARRA2} 82%, transparent)` }}>
      <Polvo id={`bo${en}`} op={0.22} />
    </div>
  );
};

/** Fondo detrás del monitor: el bar de noche desenfocado, velo de pizarra y polvo de tiza. */
const Fondo: React.FC = () => {
  const frame = useCurrentFrame();
  const e = spring({ frame, fps: FPS, config: { damping: 16, stiffness: 120 } });
  return (
    <AbsoluteFill style={{ background: PIZARRA }}>
      <Clip id="37909133" desde={0.5} dur={T_OUT - T_POS + 0.5} pos="50% 40%" zoom={[1.25, 1.4]} filtro="blur(18px) brightness(.9) saturate(1.1)" />
      <AbsoluteFill style={{ background: `linear-gradient(180deg, ${PIZARRA}f0, ${PIZARRA}b3 45%, ${PIZARRA}f2)` }} />
      <Polvo id="fondo" op={0.08} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1488, textAlign: 'center', opacity: e }}>
        <span style={{ fontFamily: TIZA, fontSize: 52, color: `${TIZA_C}bb`, letterSpacing: 4 }}>— Restaurante El Roble · mesa T4 —</span>
      </div>
    </AbsoluteFill>
  );
};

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
  const plato = spring({ frame, fps: FPS, config: { damping: 14, stiffness: 110 } });
  const logo = spring({ frame: frame - f(0.3), fps: FPS, config: { damping: 10, stiffness: 140, mass: 0.7 } });
  const nombre = spring({ frame: frame - f(0.5), fps: FPS, config: { damping: 13, stiffness: 160 } });
  const cta = spring({ frame: frame - f(2.3), fps: FPS, config: { damping: 9, stiffness: 170, mass: 0.7 } });
  const lista = (i: number) => spring({ frame: frame - f(1.5 + i * 0.2), fps: FPS, config: { damping: 14, stiffness: 200 } });
  const pulso = 1 + 0.03 * Math.sin(t * 5.5) * (t > 3 ? 1 : 0);
  return (
    <AbsoluteFill style={{ background: PIZARRA, fontFamily: FONT }}>
      <Polvo id="cierre" op={0.1} />
      {/* Plato con la mesa de amigos */}
      <div style={{ position: 'absolute', left: 215, top: 90, width: 650, height: 650, borderRadius: '50%', background: '#fff', padding: 34, boxSizing: 'border-box',
        transform: `scale(${0.6 + 0.4 * plato}) rotate(${(1 - plato) * -40}deg)`, opacity: plato, boxShadow: '0 30px 70px rgba(0,0,0,.55), inset 0 0 0 6px #e9e2d6' }}>
        <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden' }}>
          <Clip id="3256852" desde={1} dur={dur} pos="45% 40%" zoom={[1.1, 1.2]} filtro="brightness(1.02) saturate(1.05)" />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 660, display: 'flex', justifyContent: 'center' }}>
        <div style={{ width: 170, height: 170, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 16px 40px rgba(0,0,0,.4)',
          transform: `scale(${logo})` }}>
          <Img src={staticFile('anuncio/logo-mark.svg')} style={{ width: 115 }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 840, textAlign: 'center', color: '#fff', fontWeight: 800, fontSize: 160, letterSpacing: -4,
        transform: `translateY(${(1 - nombre) * 50}px)`, opacity: Math.min(1, nombre * 1.5) }}>
        Greener
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1030, textAlign: 'center' }}>
        <Escrito texto="para tu restaurante" desde={0.85} dur={0.7} tam={118} color={MOSTAZA} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1230, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        {['Comandas a cocina', 'Cuenta separada y propina', 'Factura electrónica'].map((x, i) => (
          <div key={x} style={{ display: 'flex', alignItems: 'center', gap: 18, color: TIZA_C, fontSize: 52, fontWeight: 700, opacity: Math.min(1, lista(i) * 1.5), transform: `translateX(${(1 - lista(i)) * -80}px)` }}>
            <span style={{ width: 46, height: 46, borderRadius: '50%', background: TOMATE, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            {x}
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1560, display: 'flex', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '28px 60px 28px 44px', borderRadius: 999, background: '#25D366', color: '#fff', fontWeight: 800, fontSize: 66,
          boxShadow: '0 24px 60px rgba(37,211,102,.35)', transform: `scale(${(0.6 + 0.4 * cta) * pulso})`, opacity: Math.min(1, cta * 2) }}>
          <WhatsApp size={90} />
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
  return v * interpolate(t, [DURACION_REST2 - 0.9, DURACION_REST2], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
}

const Efecto: React.FC<{ t: number; n: string; v: number; dur?: number }> = ({ t, n, v, dur }) => (
  <Sequence from={Math.max(0, f(t))} durationInFrames={dur ? f(dur) : undefined} layout="none"><Audio src={SFX(n)} volume={v} /></Sequence>
);

export const AnuncioRestaurante2: React.FC = () => {
  const sec = (desde: number, hasta: number) => ({ from: f(desde), durationInFrames: f(hasta) - f(desde) });
  const toquesSueltos = TOQUES.filter((t) => t < T_SELLO);
  const T_CAMP = (TOQUES.find((x) => x > T_ENV - 0.05 && x < T_SEP) ?? T_ENV + 1) + 0.05;
  return (
    <AbsoluteFill style={{ background: PIZARRA, fontFamily: FONT }}>
      <Sequence {...sec(0, T_POS)}><Gancho /></Sequence>
      <Sequence {...sec(T_POS, T_OUT)}><Fondo /></Sequence>
      <Monitor />
      <Rotulo n="1" texto="La orden" t0={T_POS + 0.2} t1={T_IND - 0.05} />
      <Rotulo n="2" texto="A cocina" t0={T_IND + 0.1} t1={T_SEP - 0.05} />
      <Rotulo n="3" texto="Separada" t0={T_SEP + 0.1} t1={T_PAGO - 0.05} />
      <Rotulo n="4" texto="Factura" t0={T_PAGO + 0.1} t1={T_OUT - 0.05} />
      <Campanilla />
      <Partido />
      <SelloGoma />
      <Subtitulos />
      <Borron en={T_POS} />
      <Borron en={T_OUT} />
      <Sequence {...sec(T_OUT, DURACION_REST2)}><Cierre dur={DURACION_REST2 - T_OUT} /></Sequence>

      {/* ── Voz ── */}
      {VOCES.map((id) => (
        <Sequence key={id} from={f(VINI[id])} layout="none"><Audio src={staticFile(`voz/anuncio-restaurante2/${id}.mp3`)} volume={1} /></Sequence>
      ))}
      <Audio src={staticFile('anuncio-rest2/hungry.mp3')} volume={volumenMusica} />

      {/* ── Efectos ── */}
      <Efecto t={0} n="parrilla" v={0.45} dur={G1} />
      <Efecto t={0.15} n="tiza" v={0.5} dur={0.8} />
      <Efecto t={G1} n="ambiente" v={0.35} dur={G2 - G1} />
      <Efecto t={G1 + 0.15} n="tiza" v={0.5} dur={0.8} />
      <Efecto t={G2 + 0.15} n="tiza" v={0.5} dur={0.8} />
      <Efecto t={T_POS - 0.2} n="whoosh" v={0.4} />
      <Efecto t={T_POS + 0.3} n="linea" v={0.4} />
      <Efecto t={T_IND + 0.2} n="linea" v={0.4} />
      <Efecto t={T_CHIP} n="garabato" v={0.45} />
      <Efecto t={T_CAMP + 0.2} n="campanilla" v={0.65} />
      <Efecto t={T_SEP + 0.2} n="linea" v={0.4} />
      <Efecto t={T_QUITA2 + 0.35} n="plato" v={0.4} />
      <Efecto t={T_QUITA2 + 0.85} n="papel" v={0.6} />
      <Efecto t={T_QUITA2 + 1.15} n="horno" v={0.45} />
      <Efecto t={T_PAGO + 0.2} n="linea" v={0.4} />
      {toquesSueltos.map((t) => <Efecto key={`t${t}`} t={t - 0.03} n="toque" v={0.4} />)}
      <Efecto t={T_COBRADA} n="brillo" v={0.45} />
      <Efecto t={T_GOLPE - 0.02} n="impacto" v={0.55} dur={1.2} />
      <Efecto t={T_GOLPE} n="cajon" v={0.5} />
      <Efecto t={T_OUT - 0.2} n="whoosh" v={0.4} />
      <Efecto t={T_OUT + 0.1} n="plato" v={0.45} />
      <Efecto t={T_OUT + 0.9} n="tiza" v={0.45} dur={0.8} />
      {[0, 1, 2].map((i) => <Efecto key={`l${i}`} t={T_OUT + 1.5 + i * 0.2} n="pop" v={0.35} />)}
      <Efecto t={T_OUT + 2.3} n="copas" v={0.5} />
    </AbsoluteFill>
  );
};
