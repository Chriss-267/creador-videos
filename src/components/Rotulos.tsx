import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, FONT } from '../theme';

/**
 * Rótulo de capítulo abajo a la izquierda ("Filtros", "Crear un cliente"…): entra, se queda y sale.
 * `arriba`: en los videos de campaña va arriba a la izquierda, porque abajo están los subtítulos grabados.
 */
export const Capitulo: React.FC<{ texto: string; dur: number; arriba?: boolean }> = ({ texto, dur, arriba = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entra = spring({ frame, fps, config: { damping: 16, stiffness: 140 } });
  const sale = interpolate(frame, [(dur - 0.4) * fps, dur * fps], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) });
  const x = (1 - entra) * -60 - sale * 40;
  return (
    <AbsoluteFill style={{ justifyContent: arriba ? 'flex-start' : 'flex-end', alignItems: 'flex-start', padding: arriba ? '120px 0 0 64px' : '0 0 64px 64px', pointerEvents: 'none' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 16, transform: `translateX(${x}px)`, opacity: entra * (1 - sale),
        background: 'rgba(20,32,26,0.88)', borderRadius: 14, padding: '14px 26px 14px 18px',
        boxShadow: '0 10px 30px rgba(0,0,0,0.25)', fontFamily: FONT,
      }}>
        <div style={{ width: 8, height: 40, borderRadius: 4, background: C.verde }} />
        <div style={{ fontSize: 40, fontWeight: 600, color: '#fff' }}>{texto}</div>
      </div>
    </AbsoluteFill>
  );
};

/** Atajo de teclado que se acaba de usar ("Ctrl + B"), en teclas abajo al centro. */
export const Atajo: React.FC<{ label: string }> = ({ label }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = interpolate(frame, [0, 0.12 * fps, 1.3 * fps, 1.6 * fps], [0, 1, 1, 0], { extrapolateRight: 'clamp' });
  const pop = spring({ frame, fps, config: { damping: 11, stiffness: 180 } });
  const partes = label.split('+').map((p) => p.trim());
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 70, pointerEvents: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, opacity: op, transform: `scale(${0.85 + pop * 0.15})`, fontFamily: FONT }}>
        {partes.map((p, i) => (
          <React.Fragment key={p}>
            {i > 0 && <span style={{ fontSize: 40, fontWeight: 700, color: C.tinta, textShadow: '0 0 12px #fff' }}>+</span>}
            <span style={{
              fontSize: 40, fontWeight: 700, color: '#fff', background: C.tinta, borderRadius: 14, padding: '12px 26px',
              borderBottom: `5px solid ${C.verde}`, boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
            }}>{p}</span>
          </React.Fragment>
        ))}
      </div>
    </AbsoluteFill>
  );
};
