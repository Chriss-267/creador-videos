import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { FONT } from './theme';
import voz from './data/anuncio-restaurante/voz.json';
import {
  Comanda, Destello, FPS, FondoVivo, Golpe, LIMA, Lupa, Marca, NAVY, NAVY2, Palabra, Pastilla, Sello, Sub, Subtitulos, Toma, Tablet, f,
  toquesSalida, type Cam, type Tramo,
} from './components/AnuncioRest';

/**
 * Anuncio de restaurante para Meta (9:16, ~65 s): tomas reales de stock + la grabación real de Greener en una tablet.
 * Ritmo "toma sola → tablet encima de la toma → toma sola": la tablet entra sobre la toma de stock, que sigue viva
 * alrededor, y se va. La grabación va a velocidad real (≤ 1.2x) y se CORTA en vez de acelerarse. La voz (Azure, una
 * pista por parte) tiene respiros de 0.6–1.5 s; los anuncios arrancan sin sonido, así que cada frase va quemada.
 * Render: scripts/render-anuncio-restaurante.mjs.
 *
 *   0–3.8 hook · 3.8–9 dolor · 9–12.6 solución · 12.6–19.6 mapa (stock + tablet) · 19.6–29 orden + «Enviar a cocina»
 *   29–33.6 comanda · 33.6–43.6 cobro · 43.6–49.9 factura · 49.9–56.6 extras · 56.6–65.2 cierre
 */
export const DURACION_REST = 65.2;
export const TAMANO_REST = { w: 1080, h: 1920 };

const T = { dolor: 3.8, solucion: 9.0, mapa: 12.6, cocina: 29.0, comandaFin: 33.6, extras: 49.9, outro: 56.6, fin: DURACION_REST };
// Inicio de cada voz (s de la composición): el respiro entre una y otra queda a la vista del montaje.
const VINI: Record<string, number> = {
  intro: 0.05, dolor: 3.9, solucion: 9.1, mapa: 13.9, orden: 22.1, cocina: 27.5, cobro: 34.4, factura: 44.6, extras: 50.6, outro: 56.95,
};
const vini = (id: string) => VINI[id];
const duracionVoz = (id: string): number =>
  id === 'intro' ? voz.intro.duracion : id === 'outro' ? voz.outro.duracion : (voz.partes as Record<string, { duracion: number }>)[id].duracion;
const VOCES = ['intro', 'dolor', 'solucion', 'mapa', 'orden', 'cocina', 'cobro', 'factura', 'extras', 'outro'] as const;

// ───────────────────────── Subtítulos: [desde, hasta, texto, resaltada] relativos al inicio de la voz ─────────────────────────
type Chunk = [number, number, string, string?];
const CHUNKS: Record<string, Chunk[]> = {
  intro: [[0, 0.95, '¿Tu restaurante'], [0.95, 2.0, 'todavía toma pedidos'], [2.0, 3.1, 'en papelitos?', 'papelitos']],
  dolor: [[0, 1.4, 'Pedidos que se pierden,', 'pierden'], [1.4, 2.8, 'mesas esperando,', 'esperando'], [2.8, 3.5, 'y una caja'], [3.5, 4.75, 'que al final no cuadra.', 'cuadra']],
  solucion: [[0, 0.8, 'Con Greener,', 'Greener'], [0.8, 1.95, 'todo tu restaurante'], [1.95, 3.1, 'corre desde una tablet.', 'tablet']],
  mapa: [[0, 1.55, 'Mira tus mesas en vivo:', 'vivo'], [1.55, 2.25, 'libres,'], [2.25, 3.1, 'ocupadas,'], [3.1, 4.25, 'y quién las atiende.']],
  orden: [[0, 1.5, 'Toma la orden en segundos,', 'segundos'], [1.5, 2.95, 'con extras e indicaciones'], [2.95, 3.86, 'para cocina.', 'cocina']],
  cocina: [[0, 0.85, 'Un toque,'], [0.85, 1.95, 'y la comanda sale'], [1.95, 3.6, 'en cocina o en barra.', 'comanda'], [3.7, 4.55, 'Sin gritos,'], [4.55, 5.4, 'ni errores.', 'errores.']],
  cobro: [[0, 1.3, 'Divide la cuenta,', 'Divide'], [1.3, 2.45, 'aplica cortesías'], [2.45, 3.45, 'con control,'], [3.45, 4.15, 'y cobra en'], [4.15, 5.4, 'una sola pantalla.']],
  factura: [[0, 1.15, 'Factura electrónica'], [1.15, 2.3, 'lista para Hacienda,', 'Hacienda,'], [2.3, 3.34, 'en cada venta.']],
  extras: [[0, 0.75, 'Para llevar,', 'llevar,'], [0.75, 1.85, 'cierre de caja'], [1.85, 3.3, 'y varias sucursales,'], [3.3, 4.75, 'desde cualquier equipo.']],
};

const SUBS: Sub[] = Object.keys(CHUNKS).flatMap((id) =>
  CHUNKS[id].map(([a, b, texto, res]) => ({ t0: vini(id) + a, t1: vini(id) + b, texto, res })));

// ───────────────────────── Tablet: tramos de la grabación (s de la composición → s de la grabación) ─────────────────────────
// Todos a velocidad real o casi (≤ 1.2x). Cada bloque se corta en tramos cortos y completos en vez de acelerarse.
const TRAMOS_1: Tramo[] = [
  { d: 14.8, h: 19.35, s0: 0.5, s1: 5.05 },   // mapa: toque en la mesa T4 y panel (se corta antes de abrir la cuenta: la grabación salta ahí)
];
const CAM_1: Cam[] = [
  { t: 14.8, cx: 640, cy: 400, w: 1066 }, { t: 15.5, cx: 640, cy: 380, w: 800 }, { t: 16.7, cx: 640, cy: 380, w: 800 }, { t: 17.4, cx: 880, cy: 300, w: 760 },
];
const TRAMOS_2: Tramo[] = [
  { d: 21.8, h: 24.5, s0: 7.9, s1: 10.6 },    // orden: dos toques en el catálogo y el ticket
  { d: 24.5, h: 27.0, s0: 16.5, s1: 19.0 },   // modal de indicación para cocina
  { d: 27.0, h: 28.7, s0: 23.2, s1: 24.75 },  // el ticket con la indicación y el toque en «Enviar a cocina»
];
const CAM_2: Cam[] = [
  { t: 21.8, cx: 640, cy: 400, w: 1066 }, { t: 22.4, cx: 600, cy: 340, w: 800 }, { t: 23.9, cx: 600, cy: 340, w: 800 }, { t: 24.4, cx: 880, cy: 300, w: 760 },
  { t: 24.5, cx: 880, cy: 300, w: 760 }, { t: 25.0, cx: 640, cy: 400, w: 800 }, { t: 27.0, cx: 640, cy: 400, w: 800 },
  { t: 27.0, cx: 900, cy: 330, w: 760 }, { t: 27.8, cx: 900, cy: 330, w: 760 }, { t: 28.0, cx: 960, cy: 540, w: 640 }, { t: 28.7, cx: 960, cy: 540, w: 640 },
];
const TRAMOS_3: Tramo[] = [
  { d: 35.0, h: 36.6, s0: 29.9, s1: 31.5 },   // elegir los platillos a cobrar
  { d: 36.6, h: 39.1, s0: 37.4, s1: 40.4 },   // cortesía: motivo
  { d: 39.1, h: 40.6, s0: 46.5, s1: 48.3 },   // con la cortesía aplicada: toque en «Cobrar»
  { d: 40.6, h: 43.55, s0: 49.9, s1: 53.0 },  // pago y «Venta cobrada»
];
const CAM_3: Cam[] = [
  { t: 35.0, cx: 640, cy: 400, w: 1066 }, { t: 35.6, cx: 470, cy: 330, w: 780 }, { t: 36.6, cx: 470, cy: 330, w: 780 },
  { t: 36.6, cx: 640, cy: 400, w: 800 }, { t: 39.1, cx: 640, cy: 400, w: 800 },
  { t: 39.1, cx: 900, cy: 520, w: 760 }, { t: 40.6, cx: 900, cy: 520, w: 760 },
  { t: 40.6, cx: 840, cy: 400, w: 800 }, { t: 42.2, cx: 840, cy: 400, w: 800 }, { t: 42.6, cx: 640, cy: 400, w: 800 }, { t: 43.55, cx: 640, cy: 400, w: 800 },
];
const TRAMOS_4: Tramo[] = [
  { d: 45.4, h: 49.9, s0: 60.5, s1: 63.3, dedo: false }, // factura sellada (pantalla quieta: va más lenta que la real)
];
const CAM_4: Cam[] = [
  { t: 45.4, cx: 640, cy: 400, w: 1066 }, { t: 46.4, cx: 640, cy: 400, w: 1066 }, { t: 47.2, cx: 600, cy: 520, w: 800 }, { t: 49.9, cx: 600, cy: 520, w: 780 },
];
const SELLO_T = 47.4;

// Solo 3 tarjetas-lupa (centro y ancho en px CSS de la grabación; src0 = segundo de la grabación que muestran).
const LUPAS = [
  { t0: 27.0, t1: 28.1, src0: 23.0, cx: 1067, cy: 177, w: 410 },  // «3× Pupusa revuelta · Sin cebolla» (la indicación a cocina)
  { t0: 39.2, t1: 40.5, src0: 46.0, cx: 470, cy: 437, w: 720 },   // chip «Cortesía · −$3.34» con el precio tachado
  { t0: 47.5, t1: 49.7, src0: 61.5, cx: 520, cy: 722, w: 520 },   // «Sellado por Hacienda»
];

// ───────────────────────── Pastillas ─────────────────────────
const Y_PAST = 318;
const PASTILLAS = [
  { texto: 'Mesas en vivo', t0: 15.0, t1: 19.0, y: Y_PAST, rot: -2 },
  { texto: 'Fotos del menú', t0: 22.2, t1: 24.3, y: Y_PAST, rot: 2 },
  { texto: 'Indicaciones a cocina', t0: 24.7, t1: 27.0, y: Y_PAST, rot: -2, size: 52 },
  { texto: 'Dividir la cuenta', t0: 35.3, t1: 36.5, y: Y_PAST, rot: 2 },
  { texto: 'Cortesías con control', t0: 36.8, t1: 39.0, y: Y_PAST, rot: -2, size: 52 },
  { texto: 'Cobra en una pantalla', t0: 39.3, t1: 43.0, y: Y_PAST, rot: 2, size: 52 },
  { texto: 'Factura electrónica', t0: 45.9, t1: 49.7, y: Y_PAST, rot: -2 },
  // Extras: escalonadas, entran por los lados.
  { texto: 'Para llevar', t0: 50.8, t1: 56.5, y: 560, dx: -40, rot: -3, lado: -1 },
  { texto: 'Varias formas de pago', t0: 51.35, t1: 56.5, y: 710, dx: 40, rot: 2, lado: 1, size: 54 },
  { texto: 'Cierre de caja', t0: 52.05, t1: 56.5, y: 860, dx: -30, rot: -2, lado: -1 },
  { texto: 'Varias sucursales', t0: 52.7, t1: 56.5, y: 1010, dx: 40, rot: 3, lado: 1 },
  { texto: 'En la nube', t0: 54.1, t1: 56.5, y: 1160, dx: -20, rot: -2, lado: -1 },
];
// Cortes con destello, y entradas de tablet (whoosh).
const CORTES = [T.dolor, T.solucion, T.mapa, 19.6, T.cocina, 30.4, 31.7, T.comandaFin, 43.55, 49.9, T.outro];
const ENTRADAS_TABLET = [14.8, 21.8, 35.0, 45.4];

// ───────────────────────── Escenas ─────────────────────────
const Cielo: React.FC<{ alfa?: number }> = ({ alfa = 0.5 }) => (
  <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,${alfa}) 0%, rgba(0,0,0,${alfa * 0.35}) 38%, rgba(0,0,0,${alfa}) 100%)` }} />
);

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const push = interpolate(frame, [0, f(3.8)], [1, 1.07], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <Sequence from={0} durationInFrames={f(1.9)}><Toma clip="38967859" desde={0.2} dur={1.9} kb={[1.05, 1.22]} punch={false} pos="35% 50%" /></Sequence>
      <Sequence from={f(1.9)} durationInFrames={f(1.9)}><Toma clip="39890727" desde={0.3} dur={1.9} kb={[1.06, 1.2]} pan={[0, -26]} /></Sequence>
      <Cielo alfa={0.62} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', transform: `scale(${push})`, paddingBottom: 100 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <Palabra texto="¿Todavía" desde={0} size={196} rot={-3} />
          <Palabra texto="con" desde={0.55} size={140} />
          <Palabra texto="papelitos?" desde={1.2} size={184} color={LIMA} rot={3} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const FRIO = 'saturate(.5) contrast(1.12) brightness(.78)';
const Dolor: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={0} durationInFrames={f(1.5)}><Toma clip="7924514" desde={2.6} dur={1.5} filtro={FRIO} kb={[1.05, 1.2]} /></Sequence>
    <Sequence from={f(1.5)} durationInFrames={f(1.45)}><Toma clip="6913257" desde={6.9} dur={1.45} filtro={FRIO} kb={[1.1, 1.2]} pos="30% 50%" /></Sequence>
    <Sequence from={f(2.95)} durationInFrames={f(2.25)}><Toma clip="8870318" desde={3.0} dur={2.25} filtro={FRIO} kb={[1.04, 1.16]} pos="50% 40%" /></Sequence>
    <AbsoluteFill style={{ background: 'rgba(24,44,96,.34)', mixBlendMode: 'multiply' }} />
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 38%, rgba(0,0,0,.62) 100%)' }} />
    <Sequence from={f(0.1)} durationInFrames={f(1.45)} layout="none"><Golpe lineas={['Pedidos', 'perdidos']} desde={0} rot={-4} y={860} /></Sequence>
    <Sequence from={f(1.6)} durationInFrames={f(1.5)} layout="none"><Golpe lineas={['Mesas', 'esperando']} desde={0} rot={3} y={860} /></Sequence>
    <Sequence from={f(3.05)} durationInFrames={f(2.15)} layout="none"><Golpe lineas={['Caja que', 'no cuadra']} desde={0} rot={-3} y={860} /></Sequence>
  </AbsoluteFill>
);

const Solucion: React.FC = () => (
  <AbsoluteFill>
    <Toma clip="6602221" desde={0.6} dur={3.6} kb={[1.05, 1.2]} pos="50% 40%" />
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 62%, rgba(0,0,0,.6) 100%)' }} />
    <Marca desde={0.85} y={1040} />
  </AbsoluteFill>
);

const Cocina: React.FC = () => {
  const dur = T.comandaFin - T.cocina;
  const FILTRO = 'brightness(.66) saturate(1) blur(2px)';
  return (
    <AbsoluteFill>
      <Sequence from={0} durationInFrames={f(1.4)}><Toma clip="4253352" desde={2.0} dur={1.4} filtro={FILTRO} kb={[1.05, 1.15]} /></Sequence>
      <Sequence from={f(1.4)} durationInFrames={f(1.3)}><Toma clip="27136436" desde={2.0} dur={1.3} filtro={FILTRO} kb={[1.05, 1.16]} /></Sequence>
      <Sequence from={f(2.7)} durationInFrames={f(dur - 2.7)}><Toma clip="7008573" desde={1.5} dur={dur - 2.7} filtro={FILTRO} kb={[1.05, 1.15]} /></Sequence>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.3), rgba(0,0,0,.05) 40%, rgba(0,0,0,.35))' }} />
      <Comanda desde={0.1} />
      {Array.from({ length: 14 }, (_, i) => (
        <Sequence key={i} from={f(0.1 + (i * 1.35) / 14)} layout="none"><Audio src={staticFile('sfx/tap.mp3')} volume={0.16} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};

const Extras: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={0} durationInFrames={f(3.3)}><Toma clip="6248206" desde={5.5} dur={3.3} kb={[1.05, 1.17]} pos="60% 50%" /></Sequence>
    <Sequence from={f(3.3)} durationInFrames={f(3.4)}><Toma clip="6406039" desde={8.0} dur={3.4} kb={[1.06, 1.16]} /></Sequence>
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(8,14,26,.62) 0%, rgba(8,14,26,.4) 50%, rgba(8,14,26,.65) 100%)' }} />
  </AbsoluteFill>
);

/** Ícono de WhatsApp: burbuja blanca con el auricular en verde. */
const WhatsApp: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z" fill="#fff" />
    <path d="M8.6 7.3c.3-.3.7-.3.9 0l.9 1.6c.2.3.1.6-.1.9l-.5.6c.7 1.3 1.8 2.3 3.1 3l.6-.5c.3-.2.6-.3.9-.1l1.6.9c.3.2.3.6 0 .9-.8 1-2 1.3-3.2.9-3.1-1.1-5.2-3.4-5.7-6-.2-1 .2-1.800.6-2.500z" fill="#25D366" />
  </svg>
);

const Cierre: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const fin = Math.min(t, 6.4); // el último tramo queda quieto
  const logo = spring({ frame: frame + 1, fps: FPS, config: { damping: 11, stiffness: 120, mass: 0.7 } });
  const nombre = spring({ frame: frame - f(0.35), fps: FPS, config: { damping: 13, stiffness: 150 } });
  const l1 = spring({ frame: frame - f(0.95), fps: FPS, config: { damping: 12, stiffness: 160 } });
  const l2 = spring({ frame: frame - f(1.95), fps: FPS, config: { damping: 10, stiffness: 190 } });
  const cta = spring({ frame: frame - f(2.7), fps: FPS, config: { damping: 9, stiffness: 170, mass: 0.7 } });
  const pulso = 1 + 0.025 * Math.sin(Math.min(t, 6.2) * 5) * (t > 3.4 ? 1 : 0);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 38%, ${NAVY2} 0%, ${NAVY} 72%)`, fontFamily: FONT }}>
      <div style={{ position: 'absolute', left: -200, top: 150 + fin * 4, width: 900, height: 900, borderRadius: '50%', background: 'radial-gradient(circle, rgba(107,179,62,.30), rgba(107,179,62,0) 65%)' }} />
      <div style={{ position: 'absolute', right: -260, top: 900 - fin * 5, width: 900, height: 900, borderRadius: '50%', background: 'radial-gradient(circle, rgba(62,155,53,.22), rgba(62,155,53,0) 65%)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 330, display: 'flex', justifyContent: 'center' }}>
        <Img src={staticFile('anuncio/logo-mark.svg')} style={{ width: 340, transform: `scale(${logo})`, opacity: Math.min(1, logo * 1.5) }} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 650, textAlign: 'center', color: '#fff', fontWeight: 700, fontSize: 168, letterSpacing: -4, transform: `translateY(${(1 - nombre) * 40}px)`, opacity: Math.min(1, nombre * 1.5) }}>
        Greener
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 880, textAlign: 'center', fontWeight: 700, color: '#fff', lineHeight: 1.04 }}>
        <div style={{ fontSize: 86, letterSpacing: -1.5, transform: `translateY(${(1 - l1) * 30}px)`, opacity: Math.min(1, l1 * 1.5) }}>Tu restaurante,</div>
        <div style={{ fontSize: 104, letterSpacing: -2, color: LIMA, transform: `scale(${0.6 + 0.4 * l2})`, opacity: Math.min(1, l2 * 2) }}>en orden.</div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1240, display: 'flex', justifyContent: 'center' }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 30, padding: '32px 62px 32px 46px', borderRadius: 999, background: '#25D366', color: '#fff',
          fontWeight: 700, fontSize: 64, letterSpacing: -0.5, boxShadow: '0 24px 60px rgba(37,211,102,.4), 0 0 0 7px rgba(255,255,255,.18)',
          transform: `scale(${(0.6 + 0.4 * cta) * pulso})`, opacity: Math.min(1, cta * 2),
        }}>
          <WhatsApp size={92} />
          <span>Escríbenos <span style={{ opacity: 0.8 }}>·</span> 7011-2835</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ───────────────────────── Audio ─────────────────────────
const INTERVALOS = VOCES.map((id) => [vini(id), vini(id) + duracionVoz(id)] as const);
const FIN_VOZ = INTERVALOS[INTERVALOS.length - 1][1];
function volumenMusica(frame: number): number {
  const t = frame / FPS;
  // Baja bajo la voz (ducking, rampa de 0.2 s) y sube al cierre cuando la voz termina.
  let duck = 0;
  for (const [a, b] of INTERVALOS) duck = Math.max(duck, interpolate(t, [a - 0.2, a, b, b + 0.35], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  // En los respiros entre voces la música sube un poco: las tomas y la música llevan el ritmo.
  const libre = 0.4;
  const base = t > FIN_VOZ ? interpolate(t, [FIN_VOZ, FIN_VOZ + 0.8], [libre, 0.55], { extrapolateRight: 'clamp' }) : libre;
  const v = base - (libre - 0.11) * duck;
  return Math.max(0, v) * interpolate(t, [DURACION_REST - 0.9, DURACION_REST], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
}

export const AnuncioRestaurante: React.FC = () => {
  const toques = [...toquesSalida(TRAMOS_1), ...toquesSalida(TRAMOS_2), ...toquesSalida(TRAMOS_3)];
  const sec = (desde: number, hasta: number) => ({ from: f(desde), durationInFrames: f(hasta) - f(desde) });
  return (
    <AbsoluteFill style={{ background: NAVY, fontFamily: FONT }}>
      {/* ── Escenas ── */}
      <Sequence {...sec(0, T.dolor)}><Hook /></Sequence>
      <Sequence {...sec(T.dolor, T.solucion)}><Dolor /></Sequence>
      <Sequence {...sec(T.solucion, T.mapa)}><Solucion /></Sequence>
      {/* Tomas de stock que siguen vivas detrás de cada tablet */}
      <Sequence {...sec(12.6, 19.6)}><FondoVivo clip="6602247" desde={1.0} dur={7.0} tIn={2.2} tOut={6.8} pos="50% 45%" /></Sequence>
      <Sequence {...sec(19.6, 29.0)}><FondoVivo clip="6248206" desde={0.3} dur={9.4} tIn={2.2} tOut={9.4} pos="55% 50%" /></Sequence>
      <Sequence {...sec(T.comandaFin, 43.55)}><FondoVivo clip="6406039" desde={0.5} dur={9.95} tIn={1.4} tOut={9.95} /></Sequence>
      <Sequence {...sec(43.55, T.extras)}><FondoVivo clip="6602247" desde={6.0} dur={6.35} tIn={1.85} tOut={6.35} pos="50% 45%" /></Sequence>
      <Tablet t0={14.8} t1={19.35} tramos={TRAMOS_1} cam={CAM_1} />
      <Tablet t0={21.8} t1={28.7} tramos={TRAMOS_2} cam={CAM_2} />
      <Sequence {...sec(T.cocina, T.comandaFin)}><Cocina /></Sequence>
      <Tablet t0={35.0} t1={43.55} tramos={TRAMOS_3} cam={CAM_3} />
      <Tablet t0={45.4} t1={T.extras} tramos={TRAMOS_4} cam={CAM_4}>
        <Sequence from={f(SELLO_T - 45.4)} layout="none"><Sello desde={0} /></Sequence>
      </Tablet>
      <Sequence {...sec(T.extras, T.outro)}><Extras /></Sequence>
      <Sequence {...sec(T.outro, T.fin)}><Cierre /></Sequence>

      {/* ── Sobre todo: pastillas, lupas, subtítulos, destellos ── */}
      {PASTILLAS.map((p) => <Pastilla key={p.texto} {...p} />)}
      {LUPAS.map((l) => <Lupa key={l.t0} {...l} />)}
      <Subtitulos subs={SUBS} />
      {CORTES.map((t) => <Destello key={t} t={t} />)}

      {/* ── Voz ── */}
      {VOCES.map((id) => (
        <Sequence key={id} from={f(vini(id))} layout="none"><Audio src={staticFile(`voz/anuncio-restaurante/${id}.mp3`)} volume={1} /></Sequence>
      ))}
      {/* ── Música con ducking ── */}
      <Audio src={staticFile('music/solucion-driving-ambition.mp3')} volume={volumenMusica} />
      {/* ── Efectos ── */}
      {[T.dolor, T.solucion, 19.6, T.comandaFin, T.extras, T.outro, ...ENTRADAS_TABLET].map((t) => (
        <Sequence key={`w${t}`} from={Math.max(0, f(t) - 3)} layout="none"><Audio src={staticFile('sfx/whoosh2.mp3')} volume={0.28} /></Sequence>
      ))}
      <Sequence from={f(T.cocina) - 3} layout="none"><Audio src={staticFile('sfx/whoosh.mp3')} volume={0.4} /></Sequence>
      {[T.dolor + 0.1, T.dolor + 1.6, T.dolor + 3.05].map((t) => (
        <Sequence key={`g${t}`} from={f(t)} layout="none"><Audio src={staticFile('sfx/pop.mp3')} volume={0.55} /></Sequence>
      ))}
      <Sequence from={f(T.solucion + 0.85)} layout="none"><Audio src={staticFile('sfx/brillo.mp3')} volume={0.4} /></Sequence>
      {PASTILLAS.map((p) => (
        <Sequence key={`p${p.texto}`} from={f(p.t0)} layout="none"><Audio src={staticFile('sfx/pop.mp3')} volume={0.32} /></Sequence>
      ))}
      {toques.map((t) => (
        <Sequence key={`t${t}`} from={Math.max(0, f(t) - 1)} layout="none"><Audio src={staticFile('sfx/tap.mp3')} volume={0.45} /></Sequence>
      ))}
      <Sequence from={f(SELLO_T)} layout="none"><Audio src={staticFile('sfx/exito.mp3')} volume={0.45} /></Sequence>
      <Sequence from={f(T.outro + 2.7)} layout="none"><Audio src={staticFile('sfx/pop.mp3')} volume={0.5} /></Sequence>
      <Sequence from={f(T.outro)} layout="none"><Audio src={staticFile('sfx/brillo.mp3')} volume={0.3} /></Sequence>
    </AbsoluteFill>
  );
};
