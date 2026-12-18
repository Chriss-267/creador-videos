import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { FONT } from './theme';
import voz from './data/anuncio-mesas/voz.json';
import { Destello, FPS, Golpe, LIMA, NAVY, NAVY2, Pastilla, f, type Cam, type Tramo } from './components/AnuncioRest';
import {
  FondoVivoM, LupaM, SubtitulosM, TabletM, TomaM, toquesSalidaM, type SubM,
} from './components/AnuncioMesasPiezas';

/**
 * Anuncio corto de MESAS para Meta (9:16, ~24 s). Una sola promesa: ver el salón en vivo y saber
 * quién atiende cada mesa y desde qué hora. Sin persona a cámara, sin facturación ni caja.
 *
 *   0–4 s   gancho mudo (los anuncios arrancan sin sonido): papel y cocina, texto quemado
 *   4–7.5   el mapa de mesas en la tablet, libres y ocupadas
 *   7.5–13  toque en una mesa ocupada → mesero, hora y cuenta
 *   13–17   toque en una mesa libre → «Abrir cuenta nueva»
 *   17–24   cierre con logo y WhatsApp
 *
 * Los tiempos salen de src/data/anuncio-mesas/voz.json: si se regenera la voz con Azure
 * (node scripts/tts.mjs azure --modulo=anuncio-mesas) el montaje se reacomoda solo.
 * Render: npx remotion render AnuncioMesas-9x16 out/greener-anuncio-mesas.mp4
 */
export const TAMANO_MESAS = { w: 1080, h: 1920 };

const D = {
  intro: voz.intro.duracion,
  ocupada: voz.partes.ocupada.duracion,
  libre: voz.partes.libre.duracion,
  outro: voz.outro.duracion,
};
/** Extensión del archivo de voz: wav con el motor de Windows (borrador), mp3 con Azure. */
const EXT = voz.motor === 'windows' ? 'wav' : 'mp3';

// ───────────────────────── Línea de tiempo (s) ─────────────────────────
const G1 = 2.2;                       // corte dentro del gancho
const T_MAPA = 4.0;                   // entra la tablet y arranca la voz
const T_OCUPADA = T_MAPA + 0.2 + D.intro + 0.3;
const T_LIBRE = T_OCUPADA + 0.15 + D.ocupada + 0.3;
const T_OUTRO = T_LIBRE + 0.1 + D.libre + 0.3;
export const DURACION_MESAS = Math.round((T_OUTRO + 0.2 + D.outro + 0.5) * FPS) / FPS;

const VINI: Record<string, number> = {
  intro: T_MAPA + 0.2, ocupada: T_OCUPADA + 0.15, libre: T_LIBRE + 0.1, outro: T_OUTRO + 0.2,
};
const VOCES = ['intro', 'ocupada', 'libre', 'outro'] as const;
const duracionVoz = (id: string) => (D as Record<string, number>)[id];

// ───────────────────────── Subtítulos quemados ─────────────────────────
type Chunk = [number, number, string, string?];
const CHUNKS: Record<string, Chunk[]> = {
  intro: [[0, 1.45, 'Tus mesas en vivo:', 'vivo:'], [1.45, 2.3, 'libres'], [2.3, 3.2, 'y ocupadas.', 'ocupadas.']],
  ocupada: [[0, 1.2, 'Toca una mesa'], [1.2, 2.5, 'y mira quién la atiende,', 'quién'], [2.5, 3.5, 'desde qué hora,', 'hora,'], [3.5, 4.95, 'y cómo va la cuenta.', 'cuenta.']],
  libre: [[0, 1.15, 'Se desocupa,'], [1.15, 2.6, 'abres cuenta nueva,', 'nueva,'], [2.6, 3.7, 'y sigues.']],
};
const SUBS: SubM[] = Object.keys(CHUNKS).flatMap((id) =>
  CHUNKS[id].map(([a, b, texto, res]) => ({ t0: VINI[id] + a, t1: VINI[id] + b, texto, res })));

// ───────────────────────── Tablet: tramos (s de la composición → s de la grabación) ─────────────────────────
// Grabación public/rec/anuncio-mesas.mp4 (15.5 s): mapa 0.4 · toque mesa ocupada 4.5 · toque mesa libre 8.7.
const TRAMOS: Tramo[] = [
  { d: T_MAPA, h: T_OCUPADA, s0: 0.45, s1: 3.55 },      // el salón quieto: el plano que vende
  { d: T_OCUPADA, h: T_LIBRE, s0: 3.55, s1: 7.25 },     // toque en T10 y panel con el mesero, la hora y la cuenta
  { d: T_LIBRE, h: T_OUTRO, s0: 7.25, s1: 10.85 },      // toque en T1 (libre) y «Abrir cuenta nueva»
];
// Cámara dentro de la pantalla (cx, cy en px CSS de 1280x800; w = ancho visible).
const CAM: Cam[] = [
  { t: T_MAPA, cx: 640, cy: 400, w: 1067 },
  { t: T_OCUPADA, cx: 620, cy: 400, w: 980 },
  { t: T_OCUPADA + 1.05, cx: 430, cy: 540, w: 860 },    // se acerca a la mesa antes del toque
  { t: T_OCUPADA + 2.1, cx: 430, cy: 540, w: 860 },
  { t: T_OCUPADA + 2.8, cx: 850, cy: 330, w: 860 },     // el panel que se abrió a la derecha
  { t: T_LIBRE, cx: 850, cy: 330, w: 820 },
  { t: T_LIBRE + 1.1, cx: 430, cy: 420, w: 860 },       // vuelve al salón para el toque en la mesa libre
  { t: T_LIBRE + 2.1, cx: 430, cy: 420, w: 860 },
  { t: T_LIBRE + 2.7, cx: 850, cy: 322, w: 820 },       // «Libre · Abrir cuenta nueva»
  { t: T_OUTRO, cx: 850, cy: 322, w: 780 },
];

// Lupa sobre «#8 · Mario Hernández · 16:05 · $7.85»: el detalle que sostiene la promesa.
const LUPAS = [{ t0: T_OCUPADA + 2.3, t1: T_LIBRE - 0.2, src0: 5.6, cx: 1095, cy: 210, w: 370 }];

const Y_PAST = 300;
const PASTILLAS = [
  { texto: 'Mesas en vivo', t0: T_MAPA + 0.5, t1: T_OCUPADA - 0.1, y: Y_PAST, rot: -2 },
  { texto: 'Quién atiende y desde qué hora', t0: T_OCUPADA + 1.4, t1: T_LIBRE - 0.1, y: Y_PAST, rot: 2, size: 46 },
  { texto: 'Abrir cuenta nueva', t0: T_LIBRE + 1.5, t1: T_OUTRO - 0.1, y: Y_PAST, rot: -2, size: 52 },
];
const CORTES = [G1, T_MAPA, T_OUTRO];

// ───────────────────────── Gancho (mudo) ─────────────────────────
const FRIO = 'saturate(.55) contrast(1.12) brightness(.74)';
const Gancho: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={0} durationInFrames={f(G1)}>
      <TomaM clip="3981540" desde={3.2} dur={G1} filtro={FRIO} kb={[1.06, 1.2]} pos="72% 50%" punch={false} />
    </Sequence>
    <Sequence from={f(G1)} durationInFrames={f(T_MAPA) - f(G1)}>
      <TomaM clip="41342008" desde={3.5} dur={T_MAPA - G1} filtro={FRIO} kb={[1.08, 1.2]} pos="45% 50%" />
    </Sequence>
    <AbsoluteFill style={{ background: 'rgba(24,44,96,.3)', mixBlendMode: 'multiply' }} />
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 36%, rgba(0,0,0,.64) 100%)' }} />
    <Sequence from={f(0.1)} durationInFrames={f(G1) - f(0.1)} layout="none">
      <Golpe lineas={['¿Qué mesa', 'está libre?']} desde={0} rot={-3} y={880} />
    </Sequence>
    <Sequence from={f(G1 + 0.05)} durationInFrames={f(T_MAPA) - f(G1 + 0.05)} layout="none">
      <Golpe lineas={['¿Quién', 'la atiende?']} desde={0} rot={3} y={880} />
    </Sequence>
  </AbsoluteFill>
);

// ───────────────────────── Cierre ─────────────────────────
const WhatsApp: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z" fill="#fff" />
    <path d="M8.6 7.3c.3-.3.7-.3.9 0l.9 1.6c.2.3.1.6-.1.9l-.5.6c.7 1.3 1.8 2.3 3.1 3l.6-.5c.3-.2.6-.3.9-.1l1.6.9c.3.2.3.6 0 .9-.8 1-2 1.3-3.2.9-3.1-1.1-5.2-3.4-5.7-6-.2-1 .2-1.800.6-2.500z" fill="#25D366" />
  </svg>
);

const Cierre: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const fin = Math.min(t, dur - 0.4);
  const logo = spring({ frame: frame + 1, fps: FPS, config: { damping: 11, stiffness: 120, mass: 0.7 } });
  const nombre = spring({ frame: frame - f(0.35), fps: FPS, config: { damping: 13, stiffness: 150 } });
  const l1 = spring({ frame: frame - f(0.95), fps: FPS, config: { damping: 12, stiffness: 160 } });
  const l2 = spring({ frame: frame - f(1.75), fps: FPS, config: { damping: 10, stiffness: 190 } });
  const cta = spring({ frame: frame - f(2.5), fps: FPS, config: { damping: 9, stiffness: 170, mass: 0.7 } });
  const pulso = 1 + 0.025 * Math.sin(Math.min(t, dur - 0.5) * 5) * (t > 3.2 ? 1 : 0);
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
        <div style={{ fontSize: 86, letterSpacing: -1.5, transform: `translateY(${(1 - l1) * 30}px)`, opacity: Math.min(1, l1 * 1.5) }}>Tus mesas,</div>
        <div style={{ fontSize: 104, letterSpacing: -2, color: LIMA, transform: `scale(${0.6 + 0.4 * l2})`, opacity: Math.min(1, l2 * 2) }}>en vivo.</div>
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

// ───────────────────────── Música con ducking ─────────────────────────
const INTERVALOS = VOCES.map((id) => [VINI[id], VINI[id] + duracionVoz(id)] as const);
const FIN_VOZ = INTERVALOS[INTERVALOS.length - 1][1];
function volumenMusica(frame: number): number {
  const t = frame / FPS;
  let duck = 0;
  for (const [a, b] of INTERVALOS) duck = Math.max(duck, interpolate(t, [a - 0.2, a, b, b + 0.35], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const libre = 0.42;
  const base = t > FIN_VOZ ? interpolate(t, [FIN_VOZ, FIN_VOZ + 0.6], [libre, 0.55], { extrapolateRight: 'clamp' }) : libre;
  const v = base - (libre - 0.11) * duck;
  return Math.max(0, v) * interpolate(t, [DURACION_MESAS - 0.8, DURACION_MESAS], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
}

export const AnuncioMesas: React.FC = () => {
  const toques = toquesSalidaM(TRAMOS);
  const sec = (desde: number, hasta: number) => ({ from: f(desde), durationInFrames: f(hasta) - f(desde) });
  return (
    <AbsoluteFill style={{ background: NAVY, fontFamily: FONT }}>
      <Sequence {...sec(0, T_MAPA)}><Gancho /></Sequence>
      {/* La toma sigue viva alrededor de la tablet: el papel no desaparece, lo reemplaza la pantalla. */}
      <Sequence {...sec(T_MAPA - 0.4, T_OUTRO)}>
        <FondoVivoM clip="3970140" desde={1.2} dur={T_OUTRO - T_MAPA + 0.4} tIn={0.3} tOut={T_OUTRO - T_MAPA + 0.4} pos="50% 45%" />
      </Sequence>
      <TabletM t0={T_MAPA} t1={T_OUTRO} tramos={TRAMOS} cam={CAM} />
      <Sequence {...sec(T_OUTRO, DURACION_MESAS)}><Cierre dur={DURACION_MESAS - T_OUTRO} /></Sequence>

      {PASTILLAS.map((p) => <Pastilla key={p.texto} {...p} />)}
      {LUPAS.map((l) => <LupaM key={l.t0} {...l} />)}
      <SubtitulosM subs={SUBS} rangosTablet={[[T_MAPA, T_OUTRO]]} />
      {CORTES.map((t) => <Destello key={t} t={t} />)}

      {/* ── Voz ── */}
      {VOCES.map((id) => (
        <Sequence key={id} from={f(VINI[id])} layout="none"><Audio src={staticFile(`voz/anuncio-mesas/${id}.${EXT}`)} volume={1} /></Sequence>
      ))}
      <Audio src={staticFile('music/solucion-driving-ambition.mp3')} volume={volumenMusica} />

      {/* ── Efectos ── */}
      {[G1, T_MAPA, T_OUTRO].map((t) => (
        <Sequence key={`w${t}`} from={Math.max(0, f(t) - 3)} layout="none"><Audio src={staticFile('sfx/whoosh2.mp3')} volume={0.28} /></Sequence>
      ))}
      {[0.1, G1 + 0.05].map((t) => (
        <Sequence key={`g${t}`} from={f(t)} layout="none"><Audio src={staticFile('sfx/pop.mp3')} volume={0.55} /></Sequence>
      ))}
      {PASTILLAS.map((p) => (
        <Sequence key={`p${p.texto}`} from={f(p.t0)} layout="none"><Audio src={staticFile('sfx/pop.mp3')} volume={0.32} /></Sequence>
      ))}
      {toques.map((t) => (
        <Sequence key={`t${t}`} from={Math.max(0, f(t) - 1)} layout="none"><Audio src={staticFile('sfx/tap.mp3')} volume={0.45} /></Sequence>
      ))}
      <Sequence from={f(T_OUTRO)} layout="none"><Audio src={staticFile('sfx/brillo.mp3')} volume={0.3} /></Sequence>
      <Sequence from={f(T_OUTRO + 2.5)} layout="none"><Audio src={staticFile('sfx/pop.mp3')} volume={0.5} /></Sequence>
    </AbsoluteFill>
  );
};
