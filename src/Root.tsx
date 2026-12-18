import React from 'react';
import { Composition } from 'remotion';
import { Main } from './Main';
import { H, W } from './theme';
import { MODULOS } from './modulos';
import { AnuncioRestaurante, DURACION_REST, TAMANO_REST } from './AnuncioRestaurante';
import { AnuncioMesas, DURACION_MESAS, TAMANO_MESAS } from './AnuncioMesas';
import { AnuncioFerreteria, DURACION_FERRE, TAMANO_FERRE } from './AnuncioFerreteria';
import { AnuncioBoutique, DURACION_BOUT, TAMANO_BOUT } from './AnuncioBoutique';
import { AnuncioRestaurante2, DURACION_REST2, TAMANO_REST2 } from './AnuncioRestaurante2';
import { Anuncio, DURACION, FPS, TAMANOS, type Formato } from './Anuncio';

// Anuncio de 18 s "De tocar a sellado" en los tres formatos de Meta (render: scripts/render-anuncio.mjs).
const ANUNCIOS: { id: string; formato: Formato }[] = [
  { id: 'Anuncio-9x16', formato: '9x16' }, { id: 'Anuncio-4x5', formato: '4x5' }, { id: 'Anuncio-1x1', formato: '1x1' },
];

// Una composición por módulo (id = título sin espacios ni tildes): intro con logo, recorrido grabado con voz,
// capítulos y cierre. Render: npx remotion render <Id> out/greener-<modulo>.mp4
const idDe = (titulo: string) => titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '');

export const Root: React.FC = () => (
  <>
    {ANUNCIOS.map((a) => (
      <Composition key={a.id} id={a.id} component={Anuncio} defaultProps={{ formato: a.formato }}
        durationInFrames={DURACION * FPS} fps={FPS} width={TAMANOS[a.formato].w} height={TAMANOS[a.formato].h} />
    ))}
    <Composition id="AnuncioRest-9x16" component={AnuncioRestaurante}
      durationInFrames={Math.round(DURACION_REST * FPS)} fps={FPS} width={TAMANO_REST.w} height={TAMANO_REST.h} />
    <Composition id="AnuncioMesas-9x16" component={AnuncioMesas}
      durationInFrames={Math.round(DURACION_MESAS * FPS)} fps={FPS} width={TAMANO_MESAS.w} height={TAMANO_MESAS.h} />
    <Composition id="AnuncioFerreteria-9x16" component={AnuncioFerreteria}
      durationInFrames={Math.round(DURACION_FERRE * FPS)} fps={FPS} width={TAMANO_FERRE.w} height={TAMANO_FERRE.h} />
    <Composition id="AnuncioBoutique-9x16" component={AnuncioBoutique}
      durationInFrames={Math.round(DURACION_BOUT * FPS)} fps={FPS} width={TAMANO_BOUT.w} height={TAMANO_BOUT.h} />
    <Composition id="AnuncioRestaurante2-9x16" component={AnuncioRestaurante2}
      durationInFrames={Math.round(DURACION_REST2 * FPS)} fps={FPS} width={TAMANO_REST2.w} height={TAMANO_REST2.h} />
    {MODULOS.map((m) => (
      <Composition
        key={m.id} id={idDe(m.titulo)} component={Main} defaultProps={{ modulo: m.id }}
        durationInFrames={m.timing.frames} fps={m.timing.fps}
        width={m.formato === 'vertical' ? H : W} height={m.formato === 'vertical' ? W : H}
      />
    ))}
  </>
);
