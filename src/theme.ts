import { loadFont } from '@remotion/google-fonts/Outfit';

// Outfit = la tipografía de la interfaz de Greener: intro, capítulos y atajos se ven del mismo sistema.
export const { fontFamily: FONT } = loadFont('normal', { weights: ['400', '600', '700', '800'], subsets: ['latin', 'latin-ext'] });

export const W = 1920;
export const H = 1080;

// Verde del logo de Greener y neutros para fondos.
export const C = {
  verde: '#6BB33E',
  verdeOsc: '#3F7A1F',
  tinta: '#14201A',
  papel: '#F6F9F3',
  gris: '#5B6660',
};
