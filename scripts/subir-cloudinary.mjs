// Sube el video final a Cloudinary (carpeta greener-docs) con las credenciales del .env del backend de
// Greener, copia los subtítulos al front y escribe el bloque `video` listo para docs-registry.ts.
// - La portada no se sube: Cloudinary la genera del propio video (un cuadro del segundo 2.5, en JPG).
// - Los subtítulos (.vtt, pocos KB) viajan en el bundle del front: mismo origen que la página, así el
//   <track> no depende de CORS ni del tipo MIME con que Cloudinary sirva un archivo "raw".
// Uso: node scripts/subir-cloudinary.mjs [--modulo=clientes] [ruta.mp4]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { MODULO, ARGS, OUT_MP4, OUT_VTT, OUT_CAPITULOS } from './modulo.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const FRONT_VIDEOS = 'C:/Users/URBAN/Documents/Greener/greener-client/src/features/docs/content/videos/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { v2: cloudinary } = require('cloudinary');

const mp4 = ARGS[0] ?? OUT_MP4;
if (!fs.existsSync(mp4)) throw new Error(`No existe ${mp4}`);

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// public_id fijo + overwrite: volver a subir reemplaza el video. La URL lleva la versión nueva, y
// `invalidate` limpia la caché del CDN de la anterior.
const video = await cloudinary.uploader.upload(mp4, {
  resource_type: 'video', folder: 'greener-docs', public_id: MODULO, overwrite: true, invalidate: true,
});

// q_auto ajusta el peso a la conexión de quien mira; so_2.5 = cuadro del segundo 2.5 como portada.
const url = cloudinary.url(video.public_id, { resource_type: 'video', format: 'mp4', secure: true, version: video.version, transformation: [{ quality: 'auto' }] });
const poster = cloudinary.url(video.public_id, { resource_type: 'video', format: 'jpg', secure: true, version: video.version, transformation: [{ start_offset: '2.5' }, { quality: 'auto' }] });

fs.mkdirSync(FRONT_VIDEOS, { recursive: true });
fs.copyFileSync(OUT_VTT, FRONT_VIDEOS + `${MODULO}.vtt`);
const capitulos = JSON.parse(fs.readFileSync(OUT_CAPITULOS, 'utf8'));
const vtt = `${MODULO.replace(/-(.)/g, (_, c) => c.toUpperCase())}Vtt`;

const bloque = [
  `// Arriba, con los demás imports:  import ${vtt} from './content/videos/${MODULO}.vtt?url';`,
  `// En la página ${MODULO}:`,
  'video: {',
  `    url: '${url}',`,
  `    poster: '${poster}',`,
  `    captions: ${vtt},`,
  '    chapters: [',
  ...capitulos.map((c) => `        { t: ${c.t}, label: '${c.label}' },`),
  '    ],',
  '},',
].join('\n');
fs.writeFileSync('out/registro-video.txt', bloque + '\n');
console.log(`MP4 subido (${(video.bytes / 1e6).toFixed(1)} MB, ${video.duration?.toFixed(1)} s). Subtítulos copiados a ${FRONT_VIDEOS}${MODULO}.vtt\n`);
console.log(bloque);
