import React from 'react';
import { AbsoluteFill, Easing, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { H, W } from '../theme';
import type { ModuloVideo, Rec, Timing } from '../modulos';

type Seg = Timing['segmentos'][number];
const TRANSICION = 0.8; // s que tarda la cámara en pasar del encuadre de una parte al de la siguiente

// Posición del cursor (px CSS de la página) en un segundo de la grabación, interpolada.
const cursorAt = (rec: Rec, ts: number) => {
  const c = rec.cursor;
  if (!c.length) return { x: rec.viewport.width / 2, y: rec.viewport.height / 2 };
  if (ts <= c[0].t) return c[0];
  for (let i = 1; i < c.length; i++) {
    if (c[i].t >= ts) {
      const p = (ts - c[i - 1].t) / (c[i].t - c[i - 1].t || 1);
      return { x: c[i - 1].x + (c[i].x - c[i - 1].x) * p, y: c[i - 1].y + (c[i].y - c[i - 1].y) * p };
    }
  }
  return c[c.length - 1];
};

// La cámara sigue un promedio del cursor (un poco hacia atrás y un poco hacia adelante): se mueve con
// calma, se anticipa a donde va el cursor y no tiembla con cada movimiento chico.
const camaraSigue = (rec: Rec, ts: number) => {
  let x = 0, y = 0, n = 0;
  for (let o = -0.9; o <= 0.31; o += 0.15) { const p = cursorAt(rec, ts + o); x += p.x; y += p.y; n++; }
  return { x: x / n, y: y / n };
};

// El foco de la parte (si lo hay) pisa el eje que fija; el otro sigue al cursor.
const encuadre = (rec: Rec, s: Seg, ts: number) => ({ z: s.zoom, ...camaraSigue(rec, ts), ...(s.foco ?? {}) });

/**
 * El recorrido grabado, tramo por tramo (cada uno a su velocidad), con una cámara que hace zoom
 * donde hay que leer y sigue al cursor. El encuadre se calcula en px de la página y se pasa a px del video.
 *
 * `ventana` (formato vertical): la grabación es apaisada, así que en un video 9:16 se muestra un RECORTE de
 * `ancho`×`alto` que sigue a la cámara; `zoom` multiplica el de cada parte (menos de 1 = se ve más pantalla).
 */
export const Pantalla: React.FC<{ modulo: ModuloVideo; ventana?: { ancho: number; alto: number; zoom: number } }> = ({ modulo, ventana }) => {
  const { timing, rec } = modulo;
  const INTRO = timing.intro.dur;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = INTRO + frame / fps; // segundo del video final

  const i = Math.max(0, timing.segmentos.findIndex((s) => T >= s.desde && T < s.desde + s.dur));
  const s = timing.segmentos[i];
  const tSeg = T - s.desde;
  const ts = s.srcDesde + tSeg * s.vel;
  let cam = encuadre(rec, s, ts);
  // Al empezar una parte, la cámara viene del encuadre en que terminó la anterior.
  const prev = timing.segmentos[i - 1];
  if (prev && tSeg < TRANSICION) {
    const desde = encuadre(rec, prev, prev.srcHasta);
    const k = Easing.inOut(Easing.cubic)(tSeg / TRANSICION);
    cam = { z: desde.z + (cam.z - desde.z) * k, x: desde.x + (cam.x - desde.x) * k, y: desde.y + (cam.y - desde.y) * k };
  }
  const esc = rec.escala;
  // px del video de salida por px de la grabación, y cuánto de la grabación cabe en la ventana.
  const boxW = ventana?.ancho ?? W, boxH = ventana?.alto ?? H;
  const z = cam.z * (ventana?.zoom ?? 1);
  const vw = boxW / z, vh = boxH / z;
  const left = Math.min(Math.max(cam.x * esc - vw / 2, 0), W - vw);
  const top = Math.min(Math.max(cam.y * esc - vh / 2, 0), H - vh);

  return (
    <AbsoluteFill style={{ backgroundColor: '#fff', overflow: 'hidden', width: boxW, height: boxH }}>
      <AbsoluteFill style={{ transformOrigin: '0 0', transform: `scale(${z}) translate(${-left}px, ${-top}px)` }}>
        {timing.segmentos.map((seg) => (
          <Sequence
            key={seg.id}
            from={Math.round((seg.desde - INTRO) * fps)}
            durationInFrames={Math.round((seg.desde + seg.dur) * fps) - Math.round(seg.desde * fps)}
          >
            <OffthreadVideo
              src={staticFile(`rec/${modulo.grabacion ?? modulo.id}.mp4`)}
              trimBefore={Math.round(seg.srcDesde * fps)}
              playbackRate={seg.vel}
              muted
              style={{ width: W, height: H }}
            />
          </Sequence>
        ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

