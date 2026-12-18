import React from 'react';
import {
  AbsoluteFill, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame,
} from 'remotion';
import { FONT } from '../theme';
import { FPS, LIMA, TAB, f, type Cam, type Tramo } from './AnuncioRest';
import rec from '../data/anuncio-mesas/rec.json';

/**
 * Piezas del anuncio corto de mesas (src/AnuncioMesas.tsx). Son las mismas del anuncio de 65 s
 * (components/AnuncioRest.tsx) pero apuntando a SU grabación y a SUS clips: aquel archivo tiene
 * la grabación del restaurante quemada en constantes de módulo (VIDEO, rec, carpeta de clips) y
 * no se puede parametrizar sin tocarlo, así que aquí viven las copias que sí son de mesas.
 * Lo que no depende de la grabación (colores, f, CONTORNO, Pastilla, Golpe, Palabra, Marca…) se
 * importa de allá y no se duplica.
 */
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const VIDEO = 'rec/anuncio-mesas.mp4';
const VIEW = { w: 1280, h: 800 };
/** La pantalla reacciona ~0.55 s después del clic registrado (latencia de la app y de la captura a 2x). */
const LATENCIA = 0.55;
export const CLICS = (rec.clics as number[]).map((c) => c + LATENCIA);

// ───────────────────────── Tomas de stock (clips nuevos, carpeta anuncio-mesas) ─────────────────────────
export const TomaM: React.FC<{
  clip: string; desde?: number; dur: number; kb?: [number, number]; filtro?: string; pos?: string; pan?: [number, number]; punch?: boolean;
}> = ({ clip, desde = 0, dur, kb = [1.04, 1.14], filtro, pos = '50% 50%', pan = [0, 0], punch = true }) => {
  const frame = useCurrentFrame();
  const p = Math.min(1, frame / Math.max(1, dur * FPS));
  const golpe = punch ? 0.09 * Math.pow(Math.max(0, 1 - frame / 8), 2) : 0;
  const s = (kb[0] + (kb[1] - kb[0]) * p) * (1 + golpe);
  const x = pan[0] + (pan[1] - pan[0]) * p;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#000', filter: filtro }}>
      <OffthreadVideo
        src={staticFile(`anuncio-mesas/clips/${clip}.mp4`)} muted trimBefore={f(desde)}
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `translateX(${x}px) scale(${s})` }}
      />
    </AbsoluteFill>
  );
};

/** Toma que sigue viva detrás de la tablet: nítida sola, con blur suave mientras la tablet está encima. */
export const FondoVivoM: React.FC<{ clip: string; desde: number; dur: number; tIn?: number; tOut?: number; kb?: [number, number]; pos?: string }> = ({ clip, desde, dur, tIn = 99, tOut = 99, kb = [1.05, 1.16], pos }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const b = interpolate(t, [tIn, tIn + 0.5, tOut - 0.1, tOut + 0.3], [0, 5, 5, 0], clamp);
  const br = interpolate(t, [tIn, tIn + 0.5, tOut - 0.1, tOut + 0.3], [1, 0.7, 0.7, 1], clamp);
  return (
    <AbsoluteFill>
      <TomaM clip={clip} desde={desde} dur={dur} kb={kb} pos={pos} filtro={`blur(${b}px) brightness(${br})`} punch={false} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.3) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 60%, rgba(0,0,0,.38) 100%)' }} />
    </AbsoluteFill>
  );
};

// ───────────────────────── Subtítulos ─────────────────────────
export interface SubM { t0: number; t1: number; texto: string; res?: string }
const limpiar = (s: string) => s.toLowerCase().replace(/[.,¿?¡!:]/g, '');
const CONTORNO_SUB: React.CSSProperties = {
  WebkitTextStroke: '15px #060B14', paintOrder: 'stroke fill', textShadow: '0 8px 22px rgba(0,0,0,.65), 0 2px 4px rgba(0,0,0,.8)',
};

/** `rangosTablet`: tramos (s) en los que la tablet ocupa la pantalla; ahí el subtítulo sube y se angosta. */
export const SubtitulosM: React.FC<{ subs: SubM[]; rangosTablet: [number, number][] }> = ({ subs, rangosTablet }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const s = subs.find((x) => t >= x.t0 && t < x.t1);
  if (!s) return null;
  const local = frame - f(s.t0);
  const sp = spring({ frame: local, fps: FPS, config: { damping: 13, stiffness: 300, mass: 0.5 } });
  const tab = rangosTablet.some(([a, b]) => t >= a && t < b);
  return (
    <div style={{
      position: 'absolute', left: tab ? 140 : 50, width: tab ? 800 : 980, top: tab ? 1150 : 1290,
      height: tab ? 150 : 190, display: 'flex', alignItems: 'center', justifyContent: 'center',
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

// ───────────────────────── Tablet con la grabación de mesas ─────────────────────────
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

/** Tiempos de salida (s) de los toques de una lista de tramos: para los «tap» del audio. */
export function toquesSalidaM(tramos: Tramo[]): number[] {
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

const TabletInterna: React.FC<{ t0: number; dur: number; tramos: Tramo[]; cam: Cam[]; children?: React.ReactNode }> = ({ t0, dur, tramos, cam, children }) => {
  const frame = useCurrentFrame();
  const s = spring({ frame: frame + 1, fps: FPS, config: { damping: 15, stiffness: 95, mass: 0.9 } });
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

export const TabletM: React.FC<{ t0: number; t1: number; tramos: Tramo[]; cam: Cam[]; children?: React.ReactNode }> = ({ t0, t1, tramos, cam, children }) => (
  <Sequence from={f(t0)} durationInFrames={f(t1) - f(t0)} layout="none">
    <TabletInterna t0={t0} dur={t1 - t0} tramos={tramos} cam={cam}>{children}</TabletInterna>
  </Sequence>
);

// ───────────────────────── Tarjeta-lupa sobre la grabación de mesas ─────────────────────────
const LUPA = { x: 50, y: 1310, w: 980, h: 220 };

export const LupaM: React.FC<{ t0: number; t1: number; src0: number; rate?: number; cx: number; cy: number; w: number }> = (p) => (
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
