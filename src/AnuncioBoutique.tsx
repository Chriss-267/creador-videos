import React from 'react';
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, Easing,
} from 'remotion';
import { loadFont as cargarBodoni } from '@remotion/google-fonts/BodoniModa';
import { loadFont as cargarParisienne } from '@remotion/google-fonts/Parisienne';
import { FONT } from './theme';
import voz from './data/anuncio-boutique/voz.json';
import rec from './data/anuncio-boutique/rec.json';

/**
 * Anuncio de BOUTIQUE para Meta (9:16, ~29 s). Estilo propio (revista de moda, fondo crema): burbujas de chat con lo
 * que la clienta pregunta todo el día, etiquetas colgantes, flash de cámara, sello dorado.
 *
 *   0–3.6 s   gancho mudo: «¿La tenés en talla M?» · «Déjeme ver en bodega…» · «¿Y con el descuento, cuánto queda?»
 *   3.6–8     buscar «blusa»: cada talla con lo que queda (S 2 · M 1 · L agotada)
 *   8–11      escanear la etiqueta del jeans
 *   11–15.4   10 % de descuento a toda la venta
 *   15.4–19.8 pago mixto: $20 efectivo + tarjeta
 *   19.8–23.4 venta cobrada → factura sellada
 *   23.4–fin  cierre: Greener para tu boutique, WhatsApp
 *
 * Grabación: GREENER_VIEW=1280x800@2 node scripts/grabar-boutique.mjs --modulo=anuncio-boutique
 * Render: node scripts/render-anuncio-boutique.mjs
 */
const { fontFamily: BODONI } = cargarBodoni('italic', { weights: ['600', '800'], subsets: ['latin', 'latin-ext'] });
const { fontFamily: BODONI_R } = cargarBodoni('normal', { weights: ['600', '800'], subsets: ['latin', 'latin-ext'] });
const { fontFamily: SCRIPT } = cargarParisienne('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] });

export const FPS = 30;
export const TAMANO_BOUT = { w: 1080, h: 1920 };
const f = (s: number) => Math.round(s * FPS);
const VIDEO = 'rec/anuncio-boutique.mp4';
const CLIP = (id: string) => staticFile(`anuncio-boutique/clips/${id}.mp4`);
const SFX = (n: string) => staticFile(`anuncio-boutique/sfx/${n}.mp3`);

const CREMA = '#F6EFE6';
const TINTA = '#141414';
const FUCSIA = '#D6336C';
const ROSA = '#F4C6D3';
const ORO = '#C8A253';
const ORO_OSC = '#9C7A32';

const D = {
  intro: voz.intro.duracion, escanea: voz.partes.escanea.duracion, descuento: voz.partes.descuento.duracion,
  pago: voz.partes.pago.duracion, cobra: voz.partes.cobra.duracion, outro: voz.outro.duracion,
};

// ───────────────────────── Línea de tiempo (s) ─────────────────────────
const G1 = 1.2, G2 = 2.4;
const T_POS = 3.6;
const T_BUSCA = 4.1;
const T_ESC = 8.0;
const T_ESC_PANT = 8.9;
const T_DESC = Math.max(11.1, 8.1 + D.escanea + 0.15);
const T_PAGO = Math.max(T_DESC + 4.3, T_DESC + 0.15 + D.descuento + 0.2);
const T_COBRADA = T_PAGO + 4.4;
const T_SELLO = T_COBRADA + 1.0;
const T_OUT = Math.max(T_SELLO + 1.9, T_COBRADA + 0.05 + D.cobra + 0.5);
export const DURACION_BOUT = Math.round((T_OUT + 0.3 + D.outro + 0.9) * FPS) / FPS;

const VINI = { intro: T_BUSCA + 0.1, escanea: T_ESC + 0.1, descuento: T_DESC + 0.15, pago: T_PAGO + 0.15, cobra: T_COBRADA + 0.05, outro: T_OUT + 0.3 };
type IdVoz = keyof typeof VINI;
const VOCES: IdVoz[] = ['intro', 'escanea', 'descuento', 'pago', 'cobra', 'outro'];

// ───────────────────────── Pantalla: tramos (composición → grabación) ─────────────────────────
interface Tramo { d: number; h: number; s0: number; s1: number }
const TRAMOS: Tramo[] = [
  { d: T_POS, h: T_BUSCA, s0: 1.6, s1: 2.4 },                 // la boutique en la rejilla
  { d: T_BUSCA, h: T_ESC, s0: 3.3, s1: 8.25 },                // «blusa» → tallas → toque en la M
  { d: T_ESC_PANT, h: T_DESC, s0: 9.45, s1: 11.25 },          // el jeans escaneado cae en la cuenta
  { d: T_DESC, h: T_PAGO, s0: 11.6, s1: 16.5 },               // Desc. → 10 % → Aplicar
  { d: T_PAGO, h: T_COBRADA, s0: 17.2, s1: 25.2 },            // cobrar: $20 efectivo + débito
  { d: T_COBRADA, h: T_SELLO, s0: 26.9, s1: 28.3 },           // venta cobrada
  { d: T_SELLO, h: T_OUT, s0: 33.4, s1: 33.4 + (T_OUT - T_SELLO) },  // factura sellada
];
const compAGrab = (t: number) => {
  const tr = TRAMOS.find((x) => t >= x.d && t < x.h);
  return tr ? tr.s0 + ((t - tr.d) * (tr.s1 - tr.s0)) / (tr.h - tr.d) : null;
};
const grabAComp = (s: number) => {
  const tr = TRAMOS.find((x) => s >= x.s0 && s <= x.s1);
  return tr ? tr.d + ((s - tr.s0) * (tr.h - tr.d)) / (tr.s1 - tr.s0) : null;
};
const LAG = 0.55;   // el screencast llega ~0.55 s después del evento
const TOQUES = (rec.clics as number[]).map((c) => grabAComp(c + LAG) ?? grabAComp(c)).filter((x): x is number => x !== null);
const T_TALLAS = grabAComp(5.1) ?? 5.5;             // ya se ven las tres tallas
const T_JEANS = grabAComp(9.95) ?? T_ESC_PANT + 0.4;
const T_APLICADO = grabAComp(15.6) ?? T_PAGO - 0.8;
const T_MIXTO = grabAComp(22.75) ?? T_COBRADA - 1.4;

interface Cam { t: number; cx: number; cy: number; w: number }
const CAM: Cam[] = [
  { t: T_POS, cx: 965, cy: 420, w: 640 },
  { t: T_BUSCA + 0.2, cx: 965, cy: 400, w: 640 },
  { t: T_BUSCA + 0.6, cx: 960, cy: 250, w: 620 },             // buscador y las tallas
  { t: T_ESC - 0.3, cx: 960, cy: 250, w: 620 },
  { t: T_ESC - 0.05, cx: 360, cy: 230, w: 640 },              // la cuenta con la blusa M
    { t: T_ESC_PANT, cx: 360, cy: 240, w: 600 },
  { t: T_DESC, cx: 360, cy: 360, w: 680 },                    // cuenta + total + Desc.
  { t: T_DESC + 0.9, cx: 400, cy: 420, w: 700 },
  { t: T_DESC + 1.25, cx: 640, cy: 400, w: 680 },             // diálogo de descuento
  { t: T_APLICADO - 0.15, cx: 640, cy: 400, w: 680 },
  { t: T_APLICADO + 0.25, cx: 330, cy: 420, w: 620 },         // total ya con el 10 %
  { t: T_PAGO, cx: 330, cy: 430, w: 640 },
  { t: T_PAGO + 0.55, cx: 640, cy: 390, w: 1080 },            // el cobro completo
  { t: T_PAGO + 0.95, cx: 640, cy: 390, w: 1080 },
  { t: T_PAGO + 1.25, cx: 900, cy: 330, w: 740 },             // efectivo + teclado: 2 0
  { t: T_MIXTO - 1.05, cx: 900, cy: 330, w: 740 },
  { t: T_MIXTO - 0.65, cx: 640, cy: 300, w: 960 },            // toque en Tarjeta débito
  { t: T_COBRADA - 0.6, cx: 700, cy: 360, w: 980 },
  { t: T_COBRADA, cx: 640, cy: 400, w: 620 },
  { t: T_SELLO - 0.05, cx: 640, cy: 400, w: 600 },
  { t: T_SELLO, cx: 760, cy: 440, w: 860 },
  { t: T_OUT, cx: 760, cy: 440, w: 820 },
];
const camEn = (t: number): Cam => {
  const i = CAM.findIndex((c) => c.t > t);
  if (i === -1) return CAM[CAM.length - 1];
  if (i === 0) return CAM[0];
  const a = CAM[i - 1], b = CAM[i];
  const p = Easing.inOut(Easing.cubic)(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  return { t, cx: a.cx + (b.cx - a.cx) * p, cy: a.cy + (b.cy - a.cy) * p, w: a.w + (b.w - a.w) * p };
};

const MON = { x: 50, y: 380, w: 980, h: 1080 };

// ───────────────────────── Subtítulos ─────────────────────────
const CLAVES = /^(blusa,?|talla\.?|etiqueta\??|escaneas,?|diez|ciento,?|efectivo|tarjeta\??|calculadora\.?|factura|electrónica|sellada|hacienda\.?)$/i;
const TEXTOS: Record<string, string> = {
  intro: 'Escribes «blusa», y ves cuántas quedan de cada talla.',
  escanea: '¿Trae etiqueta? La escaneas, y ya está en la cuenta.',
  descuento: '¿Temporada de descuentos? Diez por ciento, con un toque.',
  pago: '¿Una parte en efectivo y el resto con tarjeta? Sin calculadora.',
  cobra: 'Y la factura electrónica sale sellada por Hacienda.',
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
const SUBS = (['intro', 'escanea', 'descuento', 'pago', 'cobra'] as IdVoz[]).flatMap(trozos);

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

/** Flash de cámara: blanco que se apaga en ~0.3 s. */
const Flash: React.FC<{ en: number }> = ({ en }) => {
  const t = useCurrentFrame() / FPS;
  const op = interpolate(t, [en - 0.04, en, en + 0.32], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (op <= 0) return null;
  return <AbsoluteFill style={{ background: '#fff', opacity: op }} />;
};

/** Burbuja de chat: la clienta (blanca, izquierda) o la tienda (rosa, derecha). */
const Burbuja: React.FC<{ texto: string; quien: 'clienta' | 'tienda'; y: number; tam?: number }> = ({ texto, quien, y, tam = 84 }) => {
  const frame = useCurrentFrame();
  const e = spring({ frame, fps: FPS, config: { damping: 11, stiffness: 230, mass: 0.55 } });
  const flota = Math.sin(frame / 9) * 4;
  const izq = quien === 'clienta';
  return (
    <div style={{ position: 'absolute', top: y + flota, left: izq ? 60 : undefined, right: izq ? undefined : 60, maxWidth: 900,
      transformOrigin: izq ? '0% 100%' : '100% 100%', transform: `scale(${e})`, opacity: Math.min(1, e * 2) }}>
      <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 34, color: '#fff', textShadow: '0 2px 10px rgba(0,0,0,.6)', marginBottom: 10, textAlign: izq ? 'left' : 'right', letterSpacing: 1 }}>
        {izq ? 'Clienta' : 'Tú'}
      </div>
      <div style={{ position: 'relative', background: izq ? '#fff' : ROSA, color: TINTA, borderRadius: 46, padding: '30px 46px', fontFamily: FONT, fontWeight: 800,
        fontSize: tam, lineHeight: 1.08, letterSpacing: -1.5, boxShadow: '0 26px 60px rgba(0,0,0,.45)' }}>
        {texto}
        <svg width="54" height="44" viewBox="0 0 54 44" style={{ position: 'absolute', bottom: -18, [izq ? 'left' : 'right']: 10, transform: izq ? undefined : 'scaleX(-1)' }}>
          <path d="M0 44 C 18 34, 26 18, 24 0 L 54 0 C 52 22, 34 40, 0 44 Z" fill={izq ? '#fff' : ROSA} />
        </svg>
      </div>
    </div>
  );
};

/** Etiqueta colgante de ropa (con hilo) que nombra cada paso. */
const Colgante: React.FC<{ texto: string; t0: number; t1: number }> = ({ texto, t0, t1 }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < t0 || t > t1) return null;
  const e = spring({ frame: frame - f(t0), fps: FPS, config: { damping: 7, stiffness: 120, mass: 0.7 } });
  const sale = interpolate(t, [t1 - 0.2, t1], [1, 0], { extrapolateLeft: 'clamp' });
  const vaiven = Math.sin((t - t0) * 4) * 7 * Math.max(0, 1 - (t - t0) / 1.4);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, display: 'flex', justifyContent: 'center', opacity: sale }}>
      <div style={{ transformOrigin: '50% 0', transform: `translateY(${(e - 1) * 260}px) rotate(${vaiven}deg)`, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ width: 4, height: 150, background: `linear-gradient(${ORO}, ${ORO_OSC})` }} />
        <div style={{ position: 'relative', background: CREMA, color: TINTA, padding: '46px 64px 26px', fontFamily: BODONI, fontWeight: 800, fontSize: 86, lineHeight: 1,
          clipPath: 'polygon(18% 0, 82% 0, 100% 16%, 100% 100%, 0 100%, 0 16%)', boxShadow: '0 20px 40px rgba(0,0,0,.35)', whiteSpace: 'nowrap',
          border: `3px solid ${TINTA}` }}>
          <div style={{ position: 'absolute', left: '50%', top: 14, width: 22, height: 22, marginLeft: -11, borderRadius: '50%', background: '#fff', border: `4px solid ${ORO}` }} />
          {texto}
        </div>
      </div>
    </div>
  );
};

/** La pantalla grabada con cámara, dedo, toques y lo que se marca encima (en px CSS de la grabación). */
const Monitor: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (!TRAMOS.some((x) => t >= x.d && t < x.h)) return null;
  const cam = camEn(t);
  const s = MON.w / cam.w;
  const left = MON.w / 2 - cam.cx * s;
  const top = MON.h / 2 - cam.cy * s;
  const entra = spring({ frame: frame - f(T_POS), fps: FPS, config: { damping: 15, stiffness: 160, mass: 0.7 } });
  const entraEsc = spring({ frame: frame - f(T_ESC_PANT), fps: FPS, config: { damping: 15, stiffness: 180, mass: 0.6 } });
  const esc = t < T_ESC ? 0.82 + 0.18 * entra : t >= T_ESC_PANT && t < T_ESC_PANT + 0.6 ? 0.9 + 0.1 * entraEsc : 1;
  const sg = compAGrab(t);
  const cur = sg === null ? null : cursorEn(sg - LAG);
  const toque = TOQUES.filter((x) => t >= x && t < x + 0.5).pop();
  const P = (x: number, y: number) => ({ x: left + x * s, y: top + y * s });
  return (
    <div style={{ position: 'absolute', left: MON.x, top: MON.y, width: MON.w, height: MON.h, transform: `scale(${esc})`, borderRadius: 28, overflow: 'hidden', background: '#fff',
      boxShadow: `0 0 0 6px #fff, 0 0 0 9px ${ORO}, 0 40px 80px rgba(60,30,20,.35)` }}>
      {TRAMOS.map((tr) => (
        <Sequence key={tr.d} from={f(tr.d)} durationInFrames={f(tr.h) - f(tr.d)} layout="none">
          <OffthreadVideo src={staticFile(VIDEO)} muted trimBefore={Math.round(tr.s0 * FPS)}
            playbackRate={Math.max(0.05, (tr.s1 - tr.s0) / (tr.h - tr.d))}
            style={{ position: 'absolute', left, top, width: 1280 * s, height: 800 * s, maxWidth: 'none' }} />
        </Sequence>
      ))}
      <Tallas P={P} s={s} />
      {cur && <Dedo x={left + cur.x * s} y={top + cur.y * s} abajo={!!toque && t - toque < 0.15} />}
      {toque !== undefined && cur && <Onda x={left + cur.x * s} y={top + cur.y * s} p={(t - toque) / 0.5} />}
    </div>
  );
};

/** Sobre las tres tarjetas de la blusa: cuántas quedan de cada talla. */
const TALLAS = [
  { x: 681, txt: 'S · quedan 2', c: TINTA, d: 0 },
  { x: 978, txt: 'M · queda 1', c: FUCSIA, d: 0.18 },
  { x: 1126, txt: 'L · agotada', c: '#8a8a8a', d: 0.36 },
];
const Tallas: React.FC<{ P: (x: number, y: number) => { x: number; y: number }; s: number }> = ({ P, s }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < T_TALLAS || t > T_ESC - 0.7) return null;
  return (
    <>
      {TALLAS.map((k) => {
        const e = spring({ frame: frame - f(T_TALLAS + k.d), fps: FPS, config: { damping: 10, stiffness: 220, mass: 0.5 } });
        const a = P(k.x, 201);
        const w = 138 * s;
        return (
          <div key={k.x} style={{ position: 'absolute', left: a.x - 6, top: a.y - 6, width: w + 12, height: w + 12, borderRadius: 14, border: `6px solid ${k.c}`, opacity: Math.min(1, e * 2) }}>
            <div style={{ position: 'absolute', left: '50%', top: w + 18, transform: `translateX(-50%) scale(${e})`, whiteSpace: 'nowrap', background: k.c, color: '#fff',
              fontFamily: FONT, fontWeight: 800, fontSize: 34, padding: '8px 18px', borderRadius: 999, boxShadow: '0 8px 18px rgba(0,0,0,.3)' }}>{k.txt}</div>
          </div>
        );
      })}
    </>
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
      fill="#fff" stroke={FUCSIA} strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
);
const Onda: React.FC<{ x: number; y: number; p: number }> = ({ x, y, p }) => (
  <>
    <div style={{ position: 'absolute', left: x, top: y, width: 130, height: 130, marginLeft: -65, marginTop: -65, borderRadius: '50%',
      background: `radial-gradient(circle, ${ROSA}aa 0 40%, transparent 41%)`, transform: `scale(${0.3 + p})`, opacity: 1 - p }} />
    <div style={{ position: 'absolute', left: x, top: y, width: 150, height: 150, marginLeft: -75, marginTop: -75, borderRadius: '50%',
      border: `5px solid ${FUCSIA}`, transform: `scale(${0.4 + p * 1.1})`, opacity: 1 - p }} />
  </>
);

/** Escena del escáner: el jeans doblado y su etiqueta colgante con el código; un barrido y un solo bip. */
const JEANS = { barcode: '7418203000285' };   // BO-JEAN28 de scripts/demo-boutique.mjs
const T_BARRIDO = 0.3;   // dentro de la escena
const Escaner: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const tag = spring({ frame: frame - 2, fps: FPS, config: { damping: 9, stiffness: 150, mass: 0.6 } });
  const lz = interpolate(t, [T_BARRIDO, T_BARRIDO + 0.4], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ok = t > T_BARRIDO + 0.42;
  const barras = '1010011101100101110110100100111010110001011101001101100101001110101';
  return (
    <AbsoluteFill>
      <Clip id="6961718" desde={3} dur={T_ESC_PANT - T_ESC} pos="60% 50%" zoom={[1.15, 1.25]} filtro="brightness(.8) saturate(.9)" />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 30%, rgba(0,0,0,.5) 100%)' }} />
      <div style={{ position: 'absolute', left: 250, top: 520, width: 580, transformOrigin: '50% -120px', transform: `rotate(${(1 - tag) * 25 - 4}deg) scale(${0.6 + 0.4 * tag})` }}>
        <div style={{ position: 'absolute', left: '50%', top: -160, width: 3, height: 175, background: '#e8e2d6' }} />
        <div style={{ background: CREMA, borderRadius: 18, padding: '58px 44px 30px', boxShadow: '0 30px 70px rgba(0,0,0,.5)', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: '50%', top: 18, width: 26, height: 26, marginLeft: -13, borderRadius: '50%', background: '#cfc6b8' }} />
          <div style={{ fontFamily: BODONI_R, fontWeight: 800, fontSize: 40, letterSpacing: 10, textAlign: 'center', color: TINTA }}>ISABELLA</div>
          <div style={{ fontFamily: FONT, fontWeight: 600, fontSize: 40, textAlign: 'center', color: TINTA, marginTop: 14 }}>Jeans tiro alto</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', margin: '14px 6px 18px' }}>
            <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 46, color: TINTA }}>Talla 28</span>
            <span style={{ fontFamily: BODONI, fontWeight: 800, fontSize: 64, color: FUCSIA }}>$34.95</span>
          </div>
          <div style={{ display: 'flex', height: 150 }}>
            {[...barras].map((b, i) => <div key={i} style={{ flex: 1, background: b === '1' ? TINTA : 'transparent' }} />)}
          </div>
          <div style={{ textAlign: 'center', fontFamily: 'monospace', fontSize: 38, letterSpacing: 8, color: TINTA, marginTop: 6 }}>{JEANS.barcode}</div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 230 + lz * 200, height: 6, background: '#ff2d55', boxShadow: '0 0 24px 10px rgba(255,45,85,.55)', opacity: lz > 0 && lz < 1 ? 1 : 0 }} />
          <AbsoluteFill style={{ background: 'rgba(46,158,68,.16)', opacity: ok ? 1 : 0 }} />
        </div>
        {ok && (
          <div style={{ position: 'absolute', right: -40, top: -40, width: 130, height: 130, borderRadius: '50%', background: '#2E9E44', display: 'flex', alignItems: 'center', justifyContent: 'center',
            transform: `scale(${spring({ frame: frame - f(T_BARRIDO + 0.42), fps: FPS, config: { damping: 9, stiffness: 240 } })})`, boxShadow: '0 12px 30px rgba(0,0,0,.4)' }}>
            <svg width="76" height="76" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

/** Precio antes y después del 10 %. */
const Rebaja: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const t0 = T_APLICADO + 0.1;
  if (t < t0 || t > T_PAGO + 0.4) return null;
  const a = spring({ frame: frame - f(t0), fps: FPS, config: { damping: 12, stiffness: 200 } });
  const raya = interpolate(t, [t0 + 0.25, t0 + 0.5], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const b = spring({ frame: frame - f(t0 + 0.5), fps: FPS, config: { damping: 8, stiffness: 220, mass: 0.6 } });
  const sale = interpolate(t, [T_PAGO + 0.2, T_PAGO + 0.4], [1, 0], { extrapolateLeft: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1170, display: 'flex', justifyContent: 'center', opacity: sale }}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 34, background: '#fff', borderRadius: 30, padding: '26px 50px', boxShadow: '0 24px 60px rgba(0,0,0,.3)',
        transform: `translateY(${(1 - a) * 80}px)`, opacity: Math.min(1, a * 2) }}>
        <span style={{ position: 'relative', fontFamily: BODONI_R, fontWeight: 600, fontSize: 78, color: '#9a9a9a' }}>
          $59.90
          <span style={{ position: 'absolute', left: -6, top: '52%', height: 7, width: `${raya * 106}%`, background: FUCSIA, transform: 'rotate(-8deg)' }} />
        </span>
        <span style={{ fontFamily: BODONI, fontWeight: 800, fontSize: 112, color: TINTA, transform: `scale(${b})`, display: 'inline-block' }}>$53.91</span>
        <div style={{ position: 'absolute', right: -50, top: -70, width: 150, height: 150, borderRadius: '50%', background: FUCSIA, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: FONT, fontWeight: 800, fontSize: 52, transform: `rotate(14deg) scale(${b})`, boxShadow: '0 12px 30px rgba(214,51,108,.5)' }}>−10%</div>
      </div>
    </div>
  );
};

/** Pago mixto: dos fichas que se suman. */
const Mixto: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const t0 = T_MIXTO + 0.05;
  if (t < t0 || t > T_COBRADA - 0.05) return null;
  const p = (i: number) => spring({ frame: frame - f(t0 + i * 0.15), fps: FPS, config: { damping: 10, stiffness: 220, mass: 0.5 } });
  const ficha = (i: number, titulo: string, monto: string, fondo: string, color: string) => (
    <div style={{ background: fondo, color, borderRadius: 26, padding: '14px 22px', textAlign: 'center', transform: `translateY(${(1 - p(i)) * 70}px) scale(${0.6 + 0.4 * p(i)})`, opacity: Math.min(1, p(i) * 2),
      boxShadow: '0 18px 40px rgba(0,0,0,.3)' }}>
      <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 30 }}>{titulo}</div>
      <div style={{ fontFamily: BODONI, fontWeight: 800, fontSize: 58, lineHeight: 1.05 }}>{monto}</div>
    </div>
  );
  const signo = (i: number, x: string) => <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 56, color: TINTA, opacity: Math.min(1, p(i) * 2) }}>{x}</span>;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1190, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12 }}>
      {ficha(0, 'Efectivo', '$20.00', '#fff', TINTA)}
      {signo(1, '+')}
      {ficha(1, 'Tarjeta', '$33.91', TINTA, '#fff')}
      {signo(2, '=')}
      {ficha(2, 'Total', '$53.91', FUCSIA, '#fff')}
    </div>
  );
};

/** Sello dorado de «factura sellada». */
const T_GOLPE = T_SELLO + 0.35;
const SelloOro: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < T_GOLPE - 0.25 || t > T_OUT) return null;
  const e = spring({ frame: frame - f(T_GOLPE - 0.25), fps: FPS, config: { damping: 10, stiffness: 160, mass: 0.7 } });
  const giro = (1 - e) * -160;
  const brillo = interpolate(t, [T_GOLPE, T_GOLPE + 0.7], [-60, 160], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const dientes = 36;
  const puntos = Array.from({ length: dientes * 2 }, (_, i) => {
    const a = (i / (dientes * 2)) * Math.PI * 2;
    const r = i % 2 ? 46 : 50;
    return `${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`;
  }).join(' ');
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 830, display: 'flex', justifyContent: 'center' }}>
      <div style={{ position: 'relative', width: 520, height: 520, transform: `scale(${e}) rotate(${giro}deg)` }}>
        <svg width="520" height="520" viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 20px 30px rgba(0,0,0,.4))' }}>
          <defs>
            <linearGradient id="oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F3DC9A" /><stop offset=".5" stopColor={ORO} /><stop offset="1" stopColor={ORO_OSC} /></linearGradient>
          </defs>
          <polygon points={puntos} fill="url(#oro)" />
          <circle cx="50" cy="50" r="40" fill="none" stroke="#fff6dc" strokeWidth=".8" strokeDasharray="1.5 1.5" />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', textAlign: 'center', textShadow: '0 2px 4px rgba(90,60,10,.6)' }}>
          <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 36, letterSpacing: 3 }}>FACTURA ELECTRÓNICA</div>
          <svg width="130" height="130" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ margin: '6px 0' }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          <div style={{ fontFamily: BODONI, fontWeight: 800, fontSize: 74, lineHeight: 1 }}>Sellada</div>
          <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 30, marginTop: 8 }}>por Hacienda</div>
        </div>
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden', pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: -100, bottom: -100, width: 90, left: `${brillo}%`, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.65), transparent)', transform: 'rotate(20deg)' }} />
        </div>
      </div>
    </div>
  );
};

/** Subtítulos tipo revista: palabras sobre fondo blanco, las clave en fucsia. */
const Subtitulos: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const s = SUBS.find((x) => t >= x.t0 && t < x.t1);
  if (!s) return null;
  const e = spring({ frame: frame - f(s.t0), fps: FPS, config: { damping: 13, stiffness: 260, mass: 0.5 } });
  return (
    <div style={{ position: 'absolute', left: 40, right: 40, top: 1580, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 14, transform: `translateY(${(1 - e) * 24}px)`, opacity: Math.min(1, e * 2) }}>
      {s.palabras.map((p, i) => {
        const clave = CLAVES.test(p.replace(/[«»¿]/g, ''));
        return (
          <span key={i} style={{ background: clave ? FUCSIA : '#fff', color: clave ? '#fff' : TINTA, fontFamily: FONT, fontWeight: 800, fontSize: 70, lineHeight: 1.1,
            padding: '6px 18px 10px', borderRadius: 14, letterSpacing: -1, boxShadow: '0 10px 24px rgba(0,0,0,.18)' }}>{p}</span>
        );
      })}
    </div>
  );
};

// ───────────────────────── Gancho (mudo) ─────────────────────────
const Gancho: React.FC = () => {
  const FILTRO = 'saturate(.85) contrast(1.05) brightness(.82)';
  return (
    <AbsoluteFill style={{ background: TINTA }}>
      <Sequence durationInFrames={f(G1)}><Clip id="8311919" desde={2.5} dur={G1} pos="50% 50%" filtro={FILTRO} zoom={[1.25, 1.4]} /></Sequence>
      <Sequence from={f(G1)} durationInFrames={f(G2) - f(G1)}><Clip id="7018664" desde={2} dur={G2 - G1} pos="50% 50%" filtro={FILTRO} zoom={[1.05, 1.3]} /></Sequence>
      <Sequence from={f(G2)} durationInFrames={f(T_POS) - f(G2)}><Clip id="9594846" desde={7} dur={T_POS - G2} pos="35% 50%" filtro={FILTRO} zoom={[1.1, 1.2]} /></Sequence>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.25), rgba(0,0,0,0) 35%, rgba(0,0,0,.35))' }} />
      <Sequence from={3} durationInFrames={f(G1) - 3} layout="none"><Burbuja texto="¿La tenés en talla M?" quien="clienta" y={1180} tam={92} /></Sequence>
      <Sequence from={f(G1) + 3} durationInFrames={f(G2) - f(G1) - 3} layout="none"><Burbuja texto="Déjeme ver en bodega…" quien="tienda" y={1180} tam={86} /></Sequence>
      <Sequence from={f(G2) + 3} durationInFrames={f(T_POS) - f(G2) - 3} layout="none"><Burbuja texto="¿Y con el descuento, cuánto queda?" quien="clienta" y={1120} tam={80} /></Sequence>
    </AbsoluteFill>
  );
};

/** Fondo detrás del monitor: la boutique desenfocada con velo crema y el nombre en tipo revista. */
const Fondo: React.FC = () => {
  const frame = useCurrentFrame();
  const e = spring({ frame, fps: FPS, config: { damping: 16, stiffness: 120 } });
  return (
    <AbsoluteFill style={{ background: CREMA }}>
      <Clip id="8306450" desde={1} dur={T_OUT - T_POS + 0.5} pos="50% 50%" zoom={[1.2, 1.35]} filtro="blur(16px) brightness(1.05) saturate(.7)" />
      <AbsoluteFill style={{ background: `linear-gradient(180deg, ${CREMA}e6, ${CREMA}99 45%, ${CREMA}e6)` }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1490, textAlign: 'center', fontFamily: BODONI, fontWeight: 600, fontSize: 40, letterSpacing: 18, color: ORO_OSC, opacity: e }}>
        BOUTIQUE · ISABELLA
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
  const arco = spring({ frame, fps: FPS, config: { damping: 15, stiffness: 120 } });
  const logo = spring({ frame: frame - f(0.25), fps: FPS, config: { damping: 10, stiffness: 140, mass: 0.7 } });
  const nombre = spring({ frame: frame - f(0.45), fps: FPS, config: { damping: 13, stiffness: 160 } });
  const script = interpolate(t, [0.8, 1.5], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const cta = spring({ frame: frame - f(2.2), fps: FPS, config: { damping: 9, stiffness: 170, mass: 0.7 } });
  const lista = (i: number) => spring({ frame: frame - f(1.4 + i * 0.18), fps: FPS, config: { damping: 14, stiffness: 200 } });
  const pulso = 1 + 0.03 * Math.sin(t * 5.5) * (t > 2.9 ? 1 : 0);
  return (
    <AbsoluteFill style={{ background: CREMA, fontFamily: FONT }}>
      {/* Espejo en arco con la boutique */}
      <div style={{ position: 'absolute', left: 190, top: 110, width: 700, height: 640, borderRadius: '350px 350px 24px 24px', overflow: 'hidden', border: `8px solid ${ORO}`,
        transform: `translateY(${(1 - arco) * -120}px)`, opacity: arco, boxShadow: '0 30px 60px rgba(90,60,20,.3)' }}>
        <Clip id="7680436" desde={2} dur={dur} pos="50% 50%" zoom={[1.1, 1.22]} filtro="brightness(1.02) saturate(.9)" />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 650, display: 'flex', justifyContent: 'center' }}>
        <div style={{ width: 190, height: 190, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 16px 40px rgba(0,0,0,.2)',
          transform: `scale(${logo})` }}>
          <Img src={staticFile('anuncio/logo-mark.svg')} style={{ width: 130 }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 850, textAlign: 'center', color: TINTA, fontFamily: BODONI_R, fontWeight: 800, fontSize: 168, letterSpacing: -3,
        transform: `translateY(${(1 - nombre) * 50}px)`, opacity: Math.min(1, nombre * 1.5) }}>
        Greener
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1040, textAlign: 'center', fontFamily: SCRIPT, fontSize: 124, color: FUCSIA,
        clipPath: `inset(0 ${100 - script}% 0 0)` }}>
        para tu boutique
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1250, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        {['Existencias por talla', 'Descuentos y pago mixto', 'Factura electrónica'].map((x, i) => (
          <div key={x} style={{ display: 'flex', alignItems: 'center', gap: 18, color: TINTA, fontSize: 52, fontWeight: 700, opacity: Math.min(1, lista(i) * 1.5), transform: `translateX(${(1 - lista(i)) * -80}px)` }}>
            <span style={{ width: 44, height: 44, borderRadius: '50%', background: FUCSIA, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            {x}
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1560, display: 'flex', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '28px 60px 28px 44px', borderRadius: 999, background: '#25D366', color: '#fff', fontWeight: 800, fontSize: 66,
          boxShadow: '0 24px 60px rgba(37,211,102,.4)', transform: `scale(${(0.6 + 0.4 * cta) * pulso})`, opacity: Math.min(1, cta * 2) }}>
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
  const libre = 0.55;
  const v = libre - (libre - 0.14) * duck;
  return v * interpolate(t, [DURACION_BOUT - 0.9, DURACION_BOUT], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
}

const Efecto: React.FC<{ t: number; n: string; v: number }> = ({ t, n, v }) => (
  <Sequence from={Math.max(0, f(t))} layout="none"><Audio src={SFX(n)} volume={v} /></Sequence>
);

export const AnuncioBoutique: React.FC = () => {
  const sec = (desde: number, hasta: number) => ({ from: f(desde), durationInFrames: f(hasta) - f(desde) });
  const toquesSueltos = TOQUES.filter((t) => t < T_COBRADA);
  return (
    <AbsoluteFill style={{ background: CREMA, fontFamily: FONT }}>
      <Sequence {...sec(0, T_POS)}><Gancho /></Sequence>
      <Sequence {...sec(T_POS, T_OUT)}><Fondo /></Sequence>
      <Monitor />
      <Sequence {...sec(T_ESC, T_ESC_PANT)}><Escaner /></Sequence>
      <Colgante texto="Por talla" t0={T_BUSCA + 0.15} t1={T_ESC - 0.05} />
      <Colgante texto="Escanea" t0={T_ESC_PANT + 0.05} t1={T_DESC - 0.05} />
      <Colgante texto="−10 %" t0={T_DESC + 0.15} t1={T_PAGO - 0.05} />
      <Colgante texto="Pago mixto" t0={T_PAGO + 0.15} t1={T_COBRADA - 0.05} />
      <Colgante texto="Factura" t0={T_COBRADA + 0.1} t1={T_OUT - 0.05} />
      <Rebaja />
      <Mixto />
      <SelloOro />
      <Subtitulos />
      <Flash en={G1} />
      <Flash en={G2} />
      <Flash en={T_POS} />
      <Flash en={T_ESC} />
      <Flash en={T_OUT} />
      <Sequence {...sec(T_OUT, DURACION_BOUT)}><Cierre dur={DURACION_BOUT - T_OUT} /></Sequence>

      {/* ── Voz ── */}
      {VOCES.map((id) => (
        <Sequence key={id} from={f(VINI[id])} layout="none"><Audio src={staticFile(`voz/anuncio-boutique/${id}.mp3`)} volume={1} /></Sequence>
      ))}
      <Audio src={staticFile('anuncio-boutique/cat-walk.mp3')} volume={volumenMusica} />

      {/* ── Efectos ── */}
      <Efecto t={0.08} n="burbuja" v={0.6} />
      <Efecto t={G1 - 0.02} n="obturador2" v={0.55} />
      <Efecto t={G1 + 0.1} n="burbuja2" v={0.6} />
      <Efecto t={G2 - 0.02} n="obturador2" v={0.55} />
      <Efecto t={G2 + 0.1} n="burbuja" v={0.6} />
      <Efecto t={T_POS - 0.04} n="obturador" v={0.6} />
      <Efecto t={T_POS + 0.05} n="whoosh" v={0.35} />
      <Efecto t={T_BUSCA + 0.15} n="papel" v={0.45} />
      {[0, 1, 2].map((i) => <Efecto key={`b${i}`} t={T_TALLAS + i * 0.18} n="toque" v={0.5} />)}
      <Efecto t={T_ESC - 0.04} n="obturador2" v={0.5} />
      <Efecto t={T_ESC + 0.05} n="tela" v={0.5} />
      {/* Un solo bip: cuando el barrido termina de pasar por el código */}
      <Efecto t={T_ESC + T_BARRIDO + 0.4} n="escaner" v={0.7} />
      <Efecto t={T_ESC_PANT - 0.05} n="swish" v={0.4} />
      <Efecto t={T_ESC_PANT + 0.1} n="papel" v={0.45} />
      <Efecto t={T_DESC + 0.2} n="papel" v={0.45} />
      <Efecto t={T_APLICADO + 0.6} n="brillo" v={0.5} />
      <Efecto t={T_PAGO + 0.2} n="papel" v={0.45} />
      <Efecto t={T_MIXTO + 0.05} n="toque" v={0.5} />
      <Efecto t={T_MIXTO + 0.35} n="toque" v={0.5} />
      {toquesSueltos.map((t) => <Efecto key={`t${t}`} t={t - 0.03} n="toque" v={0.4} />)}
      <Efecto t={T_COBRADA + 0.05} n="campana" v={0.5} />
      <Efecto t={T_GOLPE - 0.1} n="whoosh" v={0.35} />
      <Efecto t={T_GOLPE + 0.1} n="correcto" v={0.5} />
      <Efecto t={T_OUT - 0.04} n="obturador" v={0.55} />
      <Efecto t={T_OUT + 0.1} n="tacones" v={0.4} />
      <Efecto t={T_OUT + 0.8} n="revelar" v={0.45} />
      {[0, 1, 2].map((i) => <Efecto key={`l${i}`} t={T_OUT + 1.4 + i * 0.18} n="toque" v={0.35} />)}
      <Efecto t={T_OUT + 2.2} n="burbuja2" v={0.5} />
    </AbsoluteFill>
  );
};
