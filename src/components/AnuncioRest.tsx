import React from 'react';
import {
  AbsoluteFill, Easing, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame,
} from 'remotion';
import { loadFont } from '@remotion/google-fonts/CourierPrime';
import { FONT } from '../theme';
import rec from '../data/anuncio-restaurante/rec.json';

/**
 * Piezas del anuncio de restaurante (src/AnuncioRestaurante.tsx): tomas de stock con Ken Burns, tablet con la
 * grabación real (dedo y onda de cada toque), subtítulos quemados, pastillas, comanda, sello y cierre.
 * Todo el tiempo se expresa en segundos de la composición salvo donde se indica "local".
 */
export const FPS = 30;
export const LIMA = '#8BC94B';
export const NAVY = '#0E1B30';
export const NAVY2 = '#16284A';
export const ALERTA = '#E5322D';
export const f = (s: number) => Math.round(s * FPS);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const { fontFamily: MONO } = loadFont('normal', { weights: ['400', '700'], subsets: ['latin'] });

/** Contorno grueso + sombra: el texto se lee sobre cualquier toma. */
export const CONTORNO: React.CSSProperties = {
  WebkitTextStroke: '11px #0A1220', paintOrder: 'stroke fill', textShadow: '0 10px 26px rgba(0,0,0,.5)',
};

// ───────────────────────── Tomas de stock ─────────────────────────
export const Toma: React.FC<{
  clip: string; desde?: number; dur: number; kb?: [number, number]; filtro?: string; pos?: string; pan?: [number, number]; punch?: boolean;
}> = ({ clip, desde = 0, dur, kb = [1.04, 1.14], filtro, pos = '50% 50%', pan = [0, 0], punch = true }) => {
  const frame = useCurrentFrame();
  const p = Math.min(1, frame / Math.max(1, dur * FPS));
  // "Punch" de entrada: cada corte llega con un pequeño golpe de zoom que se asienta en 8 cuadros.
  const golpe = punch ? 0.09 * Math.pow(Math.max(0, 1 - frame / 8), 2) : 0;
  const s = (kb[0] + (kb[1] - kb[0]) * p) * (1 + golpe);
  const x = pan[0] + (pan[1] - pan[0]) * p;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#000', filter: filtro }}>
      <OffthreadVideo
        src={staticFile(`anuncio-rest/clips/${clip}.mp4`)} muted trimBefore={f(desde)}
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `translateX(${x}px) scale(${s})` }}
      />
    </AbsoluteFill>
  );
};

/** Destello blanco de 5 cuadros: marca un corte. */
export const Destello: React.FC<{ t: number }> = ({ t }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [f(t), f(t) + 5], [0.55, 0], clamp);
  if (frame < f(t) || o <= 0) return null;
  return <AbsoluteFill style={{ background: '#fff', opacity: o }} />;
};

// ───────────────────────── Subtítulos ─────────────────────────
export interface Sub { t0: number; t1: number; texto: string; res?: string }
const limpiar = (s: string) => s.toLowerCase().replace(/[.,¿?¡!:]/g, '');

const CONTORNO_SUB: React.CSSProperties = {
  WebkitTextStroke: '15px #060B14', paintOrder: 'stroke fill', textShadow: '0 8px 22px rgba(0,0,0,.65), 0 2px 4px rgba(0,0,0,.8)',
};
/** En los bloques con tablet los subtítulos suben para dejar sitio a la tarjeta-lupa de abajo. */
const EN_TABLET = (t: number) => (t >= 14.8 && t < 19.4) || (t >= 21.8 && t < 28.7) || (t >= 35.0 && t < 43.6) || (t >= 45.4 && t < 49.9);

export const Subtitulos: React.FC<{ subs: Sub[] }> = ({ subs }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const s = subs.find((x) => t >= x.t0 && t < x.t1);
  if (!s) return null;
  const local = frame - f(s.t0);
  const sp = spring({ frame: local, fps: FPS, config: { damping: 13, stiffness: 300, mass: 0.5 } });
  const tab = EN_TABLET(t);
  return (
    <div style={{
      position: 'absolute', left: tab ? 140 : 50, width: tab ? 800 : 980, top: tab ? 1150 : 1290, height: tab ? 150 : 190, display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: tab ? 66 : 74, lineHeight: 1.06, color: '#fff', letterSpacing: -0.5,
        transform: `scale(${0.86 + 0.14 * sp})`, opacity: Math.min(1, sp * 1.6), ...CONTORNO_SUB,
      }}>
        {s.texto.split(' ').map((p, i) => (
          <span key={i} style={{ marginRight: '0.22em', display: 'inline-block', color: s.res && limpiar(p) === limpiar(s.res) ? LIMA : '#fff' }}>{p}</span>
        ))}
      </div>
    </div>
  );
};

// ───────────────────────── Pastillas ─────────────────────────
export const Pastilla: React.FC<{
  texto: string; t0: number; t1: number; y: number; dx?: number; rot?: number; lado?: number; size?: number;
}> = ({ texto, t0, t1, y, dx = 0, rot = 0, lado = 0, size = 56 }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  if (t < t0 || t > t1) return null;
  const s = spring({ frame: frame - f(t0), fps: FPS, config: { damping: 12, stiffness: 190, mass: 0.6 } });
  const sale = interpolate(t, [t1 - 0.22, t1], [1, 0], clamp);
  const o = Math.min(1, s * 1.5) * sale;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, display: 'flex', justifyContent: 'center', transform: 'translateY(-50%)' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 22, padding: `${size * 0.26}px ${size * 0.6}px ${size * 0.26}px ${size * 0.3}px`, borderRadius: 999,
        background: '#fff', color: NAVY, fontFamily: FONT, fontWeight: 700, fontSize: size, letterSpacing: -0.5, whiteSpace: 'nowrap',
        boxShadow: '0 18px 44px rgba(0,0,0,.45), 0 0 0 5px rgba(139,201,75,.9)',
        transform: `translateX(${dx + lado * (1 - s) * 420}px) rotate(${rot}deg) scale(${(0.7 + 0.3 * s) * (0.9 + 0.1 * sale)})`, opacity: o,
      }}>
        <span style={{ width: size * 0.95, height: size * 0.95, borderRadius: '50%', background: '#3E9B35', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
          <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        {texto}
      </div>
    </div>
  );
};

// ───────────────────────── Tablet con la grabación real ─────────────────────────
const VIDEO = 'rec/anuncio-restaurante.mp4';
const VIEW = { w: 1280, h: 800 };
export const TAB = { sw: 950, sh: 712, bisel: 26, cx: 540, cy: 760 };
// La pantalla reacciona ~0.55 s después del clic registrado (latencia de la app y de la captura a 2x), como en Anuncio.tsx.
const LATENCIA = 0.55;
export const CLICS = (rec.clics as number[]).map((c) => c + LATENCIA);

export interface Tramo { d: number; h: number; s0: number; s1: number; dedo?: boolean }
export interface Cam { t: number; cx: number; cy: number; w: number }

const suave = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
function camEn(keys: Cam[], g: number) {
  let i = 0;
  for (let j = 0; j < keys.length; j++) if (keys[j].t <= g) i = j;
  const a = keys[i], b = keys[i + 1];
  if (!b) return a;
  const p = suave(Math.min(1, Math.max(0, (g - a.t) / Math.max(1e-6, b.t - a.t))));
  return { cx: a.cx + (b.cx - a.cx) * p, cy: a.cy + (b.cy - a.cy) * p, w: Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * p) };
}

function cursorEn(t: number): { x: number; y: number } {
  const c = rec.cursor;
  if (t <= c[0].t) return c[0];
  for (let i = 1; i < c.length; i++) {
    if (c[i].t >= t) {
      const a = c[i - 1], b = c[i];
      const p = (t - a.t) / Math.max(1e-6, b.t - a.t);
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    }
  }
  return c[c.length - 1];
}

/** Tiempos de salida (s) de los toques de una lista de tramos: para los "tap" del audio. */
export function toquesSalida(tramos: Tramo[]): number[] {
  return tramos.filter((t) => t.dedo !== false).flatMap((t) => {
    const rate = (t.s1 - t.s0) / (t.h - t.d);
    return CLICS.filter((c) => c >= t.s0 && c < t.s1).map((c) => t.d + (c - t.s0) / rate);
  });
}

const PantallaTramo: React.FC<{ tr: Tramo; cam: Cam[] }> = ({ tr, cam }) => {
  const frame = useCurrentFrame();
  const g = tr.d + frame / FPS;
  const s0 = Math.round(tr.s0 * FPS) / FPS;
  const rate = (tr.s1 - s0) / (tr.h - tr.d);
  const t = s0 + (frame / FPS) * rate;
  const c = camEn(cam, g);
  const w = Math.min(VIEW.w, c.w, (VIEW.h * TAB.sw) / TAB.sh);
  const h = (w * TAB.sh) / TAB.sw;
  const cx = Math.min(VIEW.w - w / 2, Math.max(w / 2, c.cx));
  const cy = Math.min(VIEW.h - h / 2, Math.max(h / 2, c.cy));
  const k = TAB.sw / w;
  const x0 = cx - w / 2, y0 = cy - h / 2;
  const cur = cursorEn(t);
  const dx = (cur.x - x0) * k, dy = (cur.y - y0) * k;
  // El dedo aparece cuando el cursor se acerca a un toque (≈1.3 s antes) y se va justo después.
  let op = 0;
  let presiona = false;
  for (const cl of CLICS) {
    const d = (cl - t) / rate;
    const o = Math.min(1, Math.max(0, (1.3 - d) / 0.2)) * Math.min(1, Math.max(0, (d + 0.45) / 0.15));
    op = Math.max(op, o);
    if (Math.abs(d) < 0.09) presiona = true;
  }
  const ondas = CLICS.filter((cl) => cl <= t && (t - cl) / rate < 0.45);
  return (
    <>
      <OffthreadVideo
        src={staticFile(VIDEO)} muted trimBefore={Math.round(s0 * FPS)} playbackRate={rate}
        style={{ position: 'absolute', left: -x0 * k, top: -y0 * k, width: VIEW.w * k, height: VIEW.h * k, maxWidth: 'none' }}
      />
      {tr.dedo !== false && ondas.map((cl) => {
        const p = (t - cl) / rate / 0.45;
        const o = cursorEn(cl);
        return (
          <div key={cl} style={{
            position: 'absolute', left: (o.x - x0) * k, top: (o.y - y0) * k, width: 104, height: 104, marginLeft: -52, marginTop: -52,
            borderRadius: '50%', border: `${6 * (1 - p) + 2}px solid ${LIMA}`, opacity: 1 - p, transform: `scale(${0.35 + p * 0.95})`,
          }} />
        );
      })}
      {tr.dedo !== false && op > 0 && (
        <div style={{
          position: 'absolute', left: dx, top: dy, width: 62, height: 62, marginLeft: -31, marginTop: -31, borderRadius: '50%', opacity: op,
          background: 'radial-gradient(circle at 38% 32%, rgba(255,255,255,.8), rgba(255,255,255,.3) 70%)',
          border: '3px solid rgba(255,255,255,.95)', boxShadow: '0 8px 20px rgba(14,27,48,.4), inset 0 0 0 2px rgba(14,27,48,.12)',
          transform: `scale(${presiona ? 0.8 : 1})`,
        }} />
      )}
    </>
  );
};

/**
 * Tablet dibujada (bisel oscuro, sombra, reflejo) con la grabación dentro. Entra con perspectiva 3D y se endereza;
 * después flota apenas para que nunca se sienta quieta. `children` va sobre la tablet y se mueve con ella (sello).
 * Todos los tiempos (tramos, cámara) son de la composición; el bloque dura de t0 a t1.
 */
export const Tablet: React.FC<{ t0: number; t1: number; tramos: Tramo[]; cam: Cam[]; children?: React.ReactNode }> = ({ t0, t1, tramos, cam, children }) => {
  return (
    <Sequence from={f(t0)} durationInFrames={f(t1) - f(t0)} layout="none">
      <TabletInterna t0={t0} dur={t1 - t0} tramos={tramos} cam={cam}>{children}</TabletInterna>
    </Sequence>
  );
};

const TabletInterna: React.FC<{ t0: number; dur: number; tramos: Tramo[]; cam: Cam[]; children?: React.ReactNode }> = ({ t0, dur, tramos, cam, children }) => {
  const frame = useCurrentFrame();
  const s = spring({ frame: frame + 1, fps: FPS, config: { damping: 15, stiffness: 95, mass: 0.9 } });
  // Salida: la tablet baja y se desvanece en los últimos 0.4 s y deja ver la toma de stock sola.
  const e = interpolate(frame / FPS, [dur - 0.4, dur], [0, 1], clamp);
  const flota = Math.sin(frame / 38) * 6;
  const gira = Math.sin(frame / 52) * 1.6;
  const ow = TAB.sw + TAB.bisel * 2, oh = TAB.sh + TAB.bisel * 2;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, perspective: 1900 }}>
      <div style={{
        position: 'absolute', left: TAB.cx - ow / 2, top: TAB.cy - oh / 2, width: ow, height: oh,
        transform: `translateY(${(1 - s) * 140 + flota + e * 200}px) rotateY(${(1 - s) * -26 + gira}deg) rotateX(${(1 - s) * 10}deg) scale(${0.9 + 0.1 * s - 0.06 * e})`,
        opacity: Math.min(1, s * 2.2) * (1 - e), transformStyle: 'preserve-3d',
      }}>
        <div style={{
          position: 'absolute', inset: 0, borderRadius: 58, background: 'linear-gradient(145deg, #3a3f48 0%, #14171c 45%, #0b0d10 100%)',
          boxShadow: '0 60px 110px rgba(0,0,0,.65), 0 0 0 2px #4a505a, inset 0 0 0 3px #0a0c0f',
        }} />
        <div style={{ position: 'absolute', left: 10, top: oh / 2 - 6, width: 12, height: 12, borderRadius: '50%', background: '#07090c', boxShadow: 'inset 0 0 0 2px #262b33' }} />
        <div style={{ position: 'absolute', left: TAB.bisel, top: TAB.bisel, width: TAB.sw, height: TAB.sh, borderRadius: 26, overflow: 'hidden', background: '#fff' }}>
          {tramos.map((tr, i) => (
            <Sequence key={i} from={f(tr.d - t0)} durationInFrames={f(tr.h) - f(tr.d)} layout="none">
              <PantallaTramo tr={tr} cam={cam} />
            </Sequence>
          ))}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(115deg, rgba(255,255,255,.13) 0%, rgba(255,255,255,0) 32%)', pointerEvents: 'none' }} />
        </div>
        {children}
      </div>
    </div>
  );
};

// ───────────────────────── Sello "Sellado por Hacienda" ─────────────────────────
export const Sello: React.FC<{ desde: number }> = ({ desde }) => {
  // `desde` = segundos locales del bloque en que cae el sello.
  const frame = useCurrentFrame();
  const l = frame - f(desde);
  if (l < 0) return null;
  const s = spring({ frame: l, fps: FPS, config: { damping: 8, stiffness: 200, mass: 0.7 } });
  const anillo = interpolate(l, [0, 22], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', right: -30, top: -92, width: 200, height: 200, transform: `rotate(-12deg) scale(${2.2 - 1.2 * s})`, opacity: Math.min(1, s * 2) }}>
      <div style={{ position: 'absolute', inset: -10 - anillo * 90, borderRadius: '50%', border: `${8 * (1 - anillo) + 1}px solid ${LIMA}`, opacity: 1 - anillo }} />
      <div style={{
        position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #7CCB4B, #3E9B35 70%)',
        border: '9px solid #fff', boxShadow: '0 24px 50px rgba(0,0,0,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width={104} height={104} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </div>
    </div>
  );
};

// ───────────────────────── Comanda de papel ─────────────────────────
const COMANDA_H = 660;
const LINEAS: { t: string; b?: boolean; res?: boolean; centro?: boolean }[] = [
  { t: 'GREENER', b: true, centro: true },
  { t: 'COMANDA · COCINA', centro: true },
  { t: '- - - - - - - - - - - -', centro: true },
  { t: 'MESA T4', b: true },
  { t: '- - - - - - - - - - - -', centro: true },
  { t: '3x Pupusa revuelta', b: true },
  { t: '   ** Sin cebolla', res: true },
  { t: '2x Horchata', b: true },
  { t: '1x Churrasco', b: true },
];
const TEETH = 16;
const ZIGZAG = `polygon(0 0, 100% 0, ${Array.from({ length: TEETH + 1 }, (_, i) => `${100 - (i * 100) / TEETH}% ${i % 2 === 0 ? '100%' : 'calc(100% - 16px)'}`).join(', ')})`;

/** Ticket térmico que sale de una impresora a saltos (como una impresora real). `desde` = segundos locales. */
export const Comanda: React.FC<{ desde: number; top?: number }> = ({ desde, top = 440 }) => {
  const frame = useCurrentFrame();
  const l = (frame - f(desde)) / FPS;
  if (l < 0) return null;
  const pasos = 14;
  const p = Math.min(1, Math.floor(Math.min(1, l / 1.35) * pasos) / pasos);
  const entra = spring({ frame: frame - f(desde), fps: FPS, config: { damping: 16, stiffness: 160 } });
  const tiembla = l > 1.4 ? Math.sin(l * 2.2) * 0.7 : 0;
  return (
    <div style={{ position: 'absolute', left: 140, top, width: 800, transformOrigin: '50% 0', transform: `translateY(${(1 - entra) * -60}px) rotate(${-2.4 + tiembla}deg) scale(1.12)`, opacity: Math.min(1, entra * 3) }}>
      <div style={{ position: 'relative', height: 58, borderRadius: 26, background: 'linear-gradient(180deg, #2a2f38, #0e1014)', boxShadow: '0 22px 40px rgba(0,0,0,.55)', zIndex: 2 }}>
        <div style={{ position: 'absolute', left: 36, right: 36, top: 24, height: 12, borderRadius: 8, background: '#020304', boxShadow: 'inset 0 3px 6px #000' }} />
        <div style={{ position: 'absolute', right: 26, top: 12, width: 14, height: 14, borderRadius: '50%', background: p < 1 ? LIMA : '#3E9B35', boxShadow: `0 0 14px ${LIMA}` }} />
      </div>
      <div style={{ position: 'relative', marginTop: -8, marginLeft: 50, width: 700, height: Math.max(8, p * COMANDA_H), overflow: 'hidden', zIndex: 1 }}>
        <div style={{
          position: 'absolute', left: 0, top: 0, width: 700, height: COMANDA_H, 
          background: 'linear-gradient(180deg, #FFFFFF 0%, #F6F3EA 100%)', clipPath: ZIGZAG, padding: '46px 40px 0 40px', boxSizing: 'border-box',
          fontFamily: MONO, fontSize: 44, color: '#1b1b1b', lineHeight: 1.42, whiteSpace: 'pre',
          filter: 'drop-shadow(0 18px 30px rgba(0,0,0,.45))',
        }}>
          {LINEAS.map((x, i) => (
            <div key={i} style={{
              fontWeight: x.b ? 700 : 400, textAlign: x.centro ? 'center' : 'left',
              background: x.res ? 'linear-gradient(transparent 12%, rgba(255,226,64,.75) 12%, rgba(255,226,64,.75) 90%, transparent 90%)' : undefined,
              display: x.res ? 'inline-block' : 'block',
            }}>{x.t}</div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ───────────────────────── Marca (solución) ─────────────────────────
export const Marca: React.FC<{ desde: number; y: number }> = ({ desde, y }) => {
  const frame = useCurrentFrame();
  const l = frame - f(desde);
  if (l < 0) return null;
  const s = spring({ frame: l, fps: FPS, config: { damping: 11, stiffness: 150, mass: 0.7 } });
  const barrido = interpolate(l, [6, 30], [-30, 130], clamp);
  const flash = interpolate(l, [0, 14], [0.9, 0], clamp);
  return (
    <>
      <div style={{ position: 'absolute', left: 0, top: y - 500, width: 1080, height: 1000, background: `radial-gradient(circle, rgba(255,255,255,${flash}) 0%, rgba(139,201,75,${flash * 0.5}) 30%, rgba(0,0,0,0) 62%)` }} />
      <div style={{
        position: 'absolute', left: 90, width: 900, top: y - 120, height: 240, borderRadius: 40, overflow: 'hidden',
        background: 'rgba(10,18,32,.84)', border: '3px solid rgba(139,201,75,.9)', boxShadow: '0 30px 80px rgba(0,0,0,.6)',
        display: 'flex', alignItems: 'center', gap: 44, padding: '0 56px', boxSizing: 'border-box',
        transform: `scale(${0.6 + 0.4 * s})`, opacity: Math.min(1, s * 2),
      }}>
        <Img src={staticFile('anuncio/logo-mark.svg')} style={{ width: 200, flex: 'none' }} />
        <div style={{ fontFamily: FONT, fontWeight: 700, color: '#fff', lineHeight: 1 }}>
          <div style={{ fontSize: 112, letterSpacing: -2 }}>Greener</div>
          <div style={{ fontSize: 60, color: LIMA, letterSpacing: -0.5, marginTop: 8 }}>Restaurantes</div>
        </div>
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${barrido}%`, width: 150, transform: 'skewX(-20deg)', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.55), rgba(255,255,255,0))' }} />
      </div>
    </>
  );
};

// ───────────────────────── Texto que golpea (hook y dolor) ─────────────────────────
/** Una palabra que entra con escala grande y rebote. `desde` = segundos locales. */
export const Palabra: React.FC<{ texto: string; desde: number; size: number; color?: string; rot?: number }> = ({ texto, desde, size, color = '#fff', rot = 0 }) => {
  const frame = useCurrentFrame();
  const l = frame - f(desde);
  if (l < 0) return null;
  const s = spring({ frame: l, fps: FPS, config: { damping: 9, stiffness: 240, mass: 0.55 } });
  const tiembla = l < 9 ? Math.sin(l * 4.1) * (9 - l) * 1.4 : 0;
  return (
    <div style={{
      fontFamily: FONT, fontWeight: 700, fontSize: size, lineHeight: 0.98, color, letterSpacing: -3, textAlign: 'center',
      transform: `translateX(${tiembla}px) rotate(${rot * s}deg) scale(${2.5 - 1.5 * s})`, opacity: Math.min(1, s * 3), ...CONTORNO,
    }}>{texto}</div>
  );
};

/** Cartel rojo de alerta con palabras en mayúsculas que golpea la pantalla. `desde` = segundos locales. */
export const Golpe: React.FC<{ lineas: string[]; desde: number; rot: number; y: number }> = ({ lineas, desde, rot, y }) => {
  const frame = useCurrentFrame();
  const l = frame - f(desde);
  if (l < 0) return null;
  const s = spring({ frame: l, fps: FPS, config: { damping: 10, stiffness: 320, mass: 0.5 } });
  const tx = l < 10 ? Math.sin(l * 3.7) * (10 - l) * 1.6 : 0;
  const ty = l < 10 ? Math.cos(l * 4.3) * (10 - l) * 1.2 : 0;
  const flash = interpolate(l, [0, 4], [0.45, 0], clamp);
  return (
    <>
      <AbsoluteFill style={{ background: ALERTA, opacity: flash, mixBlendMode: 'screen' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: y, display: 'flex', justifyContent: 'center', transform: 'translateY(-50%)' }}>
        <div style={{
          background: ALERTA, color: '#fff', fontFamily: FONT, fontWeight: 700, fontSize: 138, lineHeight: 1.0, letterSpacing: -2, textAlign: 'center',
          padding: '34px 56px 40px', borderRadius: 18, border: '7px solid #fff', boxShadow: '18px 18px 0 #0A1220, 0 40px 90px rgba(0,0,0,.55)',
          transform: `translate(${tx}px, ${ty}px) rotate(${rot * s}deg) scale(${2.4 - 1.4 * s})`, opacity: Math.min(1, s * 3), textTransform: 'uppercase',
        }}>
          {lineas.map((x, i) => <div key={i}>{x}</div>)}
        </div>
      </div>
    </>
  );
};

// ───────────────────────── Tarjeta-lupa ─────────────────────────
export const LUPA = { x: 50, y: 1310, w: 980, h: 220 };

/**
 * Recorte ampliado de la grabación (a 2x, nítido) bajo la tablet: borde lima, sombra y una línea guía hacia la tablet.
 * El rect (centro cx,cy y ancho w, en px CSS de la grabación) conserva la proporción de la tarjeta. `src0` y `rate` son
 * la posición y velocidad en la grabación; con `rate` bajo es casi un cuadro fijo (el detalle no cambia mientras se lee).
 */
export const Lupa: React.FC<{ t0: number; t1: number; src0: number; rate?: number; cx: number; cy: number; w: number }> = (p) => (
  <Sequence from={f(p.t0)} durationInFrames={f(p.t1) - f(p.t0) + 1} layout="none"><LupaInterna {...p} /></Sequence>
);

const LupaInterna: React.FC<{ t0: number; t1: number; src0: number; rate?: number; cx: number; cy: number; w: number }> = ({ t0, t1, src0, rate = 0.3, cx, cy, w }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const s = spring({ frame, fps: FPS, config: { damping: 11, stiffness: 180, mass: 0.7 } });
  const sale = interpolate(t, [t1 - t0 - 0.2, t1 - t0], [1, 0], clamp);
  const h = (w * LUPA.h) / LUPA.w;
  const k = LUPA.w / w;
  const x = Math.min(VIEW.w - w / 2, Math.max(w / 2, cx));
  const y = Math.min(VIEW.h - h / 2, Math.max(h / 2, cy));
  const tabletAbajo = TAB.cy + TAB.sh / 2 + TAB.bisel;
  return (
    <div style={{ opacity: Math.min(1, s * 2) * sale }}>
      <div style={{ position: 'absolute', left: 96, top: tabletAbajo - 6, width: 8, height: LUPA.y - tabletAbajo + 20, borderRadius: 4, background: LIMA, boxShadow: '0 0 14px rgba(139,201,75,.7)' }} />
      <div style={{ position: 'absolute', left: 90, top: tabletAbajo - 14, width: 20, height: 20, borderRadius: '50%', background: LIMA, border: '4px solid #fff' }} />
      <div style={{
        position: 'absolute', left: LUPA.x, top: LUPA.y, width: LUPA.w, height: LUPA.h, borderRadius: 36, overflow: 'hidden', background: '#fff',
        boxShadow: '0 28px 70px rgba(0,0,0,.6)', transform: `translateY(${(1 - s) * 50}px) scale(${(0.72 + 0.28 * s) * (0.92 + 0.08 * sale)})`, transformOrigin: '10% 0',
      }}>
        <OffthreadVideo
          src={staticFile(VIDEO)} muted trimBefore={Math.round(src0 * FPS)} playbackRate={rate}
          style={{ position: 'absolute', left: -(x - w / 2) * k, top: -(y - h / 2) * k, width: VIEW.w * k, height: VIEW.h * k, maxWidth: 'none' }}
        />
        <div style={{ position: 'absolute', inset: 0, borderRadius: 36, border: `7px solid ${LIMA}` }} />
      </div>
    </div>
  );
};

/** Toma de stock que sigue viva detrás de la tablet: nítida cuando está sola; con la tablet encima, blur ≤ 5 px y oscurecido ≤ 28 %. Tiempos locales. */
export const FondoVivo: React.FC<{ clip: string; desde: number; dur: number; tIn?: number; tOut?: number; kb?: [number, number]; pos?: string }> = ({ clip, desde, dur, tIn = 99, tOut = 99, kb = [1.05, 1.16], pos }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const b = interpolate(t, [tIn, tIn + 0.5, tOut - 0.1, tOut + 0.3], [0, 5, 5, 0], clamp);
  const br = interpolate(t, [tIn, tIn + 0.5, tOut - 0.1, tOut + 0.3], [1, 0.72, 0.72, 1], clamp);
  return (
    <AbsoluteFill>
      <Toma clip={clip} desde={desde} dur={dur} kb={kb} pos={pos} filtro={`blur(${b}px) brightness(${br})`} punch={false} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.28) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 62%, rgba(0,0,0,.34) 100%)' }} />
    </AbsoluteFill>
  );
};
