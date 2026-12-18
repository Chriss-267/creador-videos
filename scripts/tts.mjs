// Genera la locución, una pista por parte del guion: public/voz/<id>.(mp3|wav) y src/data/voz.json
// (archivo + duración en segundos). La grabación (grabar-clientes.mjs) lee voz.json para que cada acción
// dure lo que dura su frase, y Remotion pone cada pista en su marca.
//
// Motores:
//  - azure   (FINAL)    Azure AI Speech, voz neuronal es-SV-LorenaNeural, con licencia de uso comercial.
//                       Pide AZURE_SPEECH_KEY y AZURE_SPEECH_REGION en .env (la capa gratuita F0 alcanza).
//  - windows (BORRADOR) Voz instalada en Windows (Sabina, es-MX) vía System.Speech. Suena robótica: solo
//                       sirve para cuadrar tiempos y revisar el montaje antes de tener la voz final.
// La voz gratuita de Edge (msedge-tts) que usó Gota que Suma dejó de funcionar en oct-2026 y nunca tuvo
// licencia comercial, por eso no se usa aquí.
// Uso: node scripts/tts.mjs [azure|windows] [--modulo=clientes]   (por defecto: azure si hay clave, si no windows)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ARGS, VOZ_DIR, leer, escribir } from './modulo.mjs';

const FFPROBE = path.resolve('node_modules/@remotion/compositor-win32-x64-msvc/ffprobe.exe');
const FFMPEG = path.resolve('node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe');
const guion = leer('guion.json');
const OUT = VOZ_DIR;
const TMP = path.resolve('research/tts-tmp');

// .env mínimo (CLAVE=valor), sin dependencia extra.
if (fs.existsSync('.env')) {
  for (const l of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const motor = ARGS[0] ?? (process.env.AZURE_SPEECH_KEY ? 'azure' : 'windows');
const SOLO = process.argv.find((a) => a.startsWith('--partes='))?.split('=')[1]?.split(',') ?? null;
if (!SOLO) fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const duracionDe = (f) => Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());

async function azurePeticion(texto) {
  const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = process.env;
  if (!key || !region) throw new Error('Faltan AZURE_SPEECH_KEY / AZURE_SPEECH_REGION en .env');
  // El idioma del SSML sale del nombre de la voz (es-MX-Dalia… → es-MX): las voces HD lo exigen coherente.
  const lang = guion.voz.match(/^[a-z]{2}-[A-Z]{2}/)?.[0] ?? 'es-SV';
  const ssml = `<speak version="1.0" xml:lang="${lang}"><voice name="${guion.voz}"><prosody rate="${guion.velocidad ?? '+0%'}">${escapeXml(texto)}</prosody></voice></speak>`;
  const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-48khz-192kbitrate-mono-mp3',
      'User-Agent': 'greener-docs-video',
    },
    body: ssml,
  });
  if (r.status === 429) return null;   // cuota por minuto: el que llama espera y reintenta
  if (!r.ok) throw new Error(`Azure TTS ${r.status}: ${await r.text()}`);
  return Buffer.from(await r.arrayBuffer());
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
async function azureAudio(texto) {
  for (let i = 0; i < 12; i++) {
    const b = await azurePeticion(texto);
    if (b) return b;
    await dormir(5000 * (i + 1));
  }
  throw new Error('Azure TTS: 429 sostenido (cuota)');
}

// Azure (REST) no devuelve la posición de cada palabra. Igual que con Windows: se sintetiza cada PREFIJO de la frase y
// el fin de la palabra k = largo(prefijo k) − silencio final (medido en el audio completo). Con --sin-palabras se omite
// (el grabador reparte la frase por caracteres, bastante menos exacto).
async function azure(id, texto) {
  const archivo = `${id}.mp3`;
  const completo = path.join(OUT, archivo);
  fs.writeFileSync(completo, await azureAudio(texto));
  if (process.argv.includes('--sin-palabras')) return { archivo };
  const palabras = texto.split(/\s+/).filter(Boolean);
  const largos = new Array(palabras.length);
  largos[palabras.length - 1] = duracionDe(completo);
  // Una petición a la vez (una por palabra, ~1 s cada una): respeta la cuota por minuto de Azure.
  let sig = 0;
  const trabajador = async () => {
    for (;;) {
      const k = sig++;
      if (k >= palabras.length - 1) return;
      const tmp = path.join(TMP, `${id}.prefijo${k}.mp3`);
      fs.writeFileSync(tmp, await azureAudio(palabras.slice(0, k + 1).join(' ')));
      largos[k] = duracionDe(tmp);
      fs.rmSync(tmp, { force: true });
    }
  };
  await trabajador();
  return { archivo, palabras: ubicar(palabras, largos, colaMp3(completo)) };
}

// Silencio final del mp3 de Azure (en wav el sintetizador de Windows deja ~0.7 s; aquí es mucho menor).
function colaMp3(f) {
  const r = spawnSync(FFMPEG, ['-i', f, '-af', 'silencedetect=noise=-38dB:d=0.05', '-f', 'null', '-'], { encoding: 'utf8' });
  const total = duracionDe(f);
  const inicios = [...(r.stderr ?? '').matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ultimo = inicios.at(-1);
  return ultimo !== undefined && total - ultimo < 1.0 ? total - ultimo : 0.05;
}

// Silencio que el sintetizador deja al final de todo .wav (~0.7 s), medido en el archivo real.
function colaDe(wav) {
  const r = spawnSync(FFMPEG, ['-i', wav, '-af', 'silencedetect=noise=-38dB:d=0.2', '-f', 'null', '-'], { encoding: 'utf8' });
  const total = duracionDe(wav);
  const inicios = [...(r.stderr ?? '').matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ultimo = inicios.at(-1);
  return ultimo !== undefined && total - ultimo < 1.5 ? total - ultimo : 0.7;
}

// `largos[k]` = duración del prefijo hasta la palabra k. Fin de la palabra = largo − cola. Una palabra empieza donde
// termina la anterior; si la anterior cerraba con signo de puntuación hay una pausa, y ahí el inicio se estima
// desde el fin de la propia palabra (≈ 65 ms por letra).
function ubicar(palabras, largos, cola) {
  const redondea = (n) => Math.round(n * 1000) / 1000;
  const fines = largos.map((l) => Math.max(0, l - cola));
  let previo = 0;   // el ruido de la prosodia de los prefijos puede desordenar dos palabras pegadas: nunca retroceder
  return palabras.map((w, k) => {
    const letras = w.replace(/[^\p{L}\p{N}]/gu, '').length;
    const estimado = Math.max(0.12, 0.065 * letras);
    let t;
    if (k === 0) t = Math.max(0.05, fines[0] - estimado);
    else if (/[.,:;?!]$/.test(palabras[k - 1])) t = Math.max(fines[k - 1], fines[k] - estimado);
    else t = fines[k - 1];
    t = Math.max(t, previo); previo = t;
    return { t: redondea(t), w: w.replace(/^[¿¡"(]+|[.,:;?!")]+$/g, '') };
  });
}

// Devuelve también `palabras`: el segundo en que empieza cada palabra, para que la grabación amarre cada acción
// de pantalla a la palabra que la nombra. El evento SpeakProgress de System.Speech NO sirve para esto: sus
// posiciones van ~30 % adelantadas respecto del .wav real. En su lugar se sintetiza cada PREFIJO de la frase con
// la misma ruta que el .wav final y se mide su largo: el fin de la palabra k = largo(prefijo k) − silencio final.
function windows(id, texto) {
  const archivo = `${id}.wav`;
  const wav = path.join(OUT, archivo);
  const txt = path.join(TMP, `${id}.txt`);
  const lst = path.join(TMP, `${id}.prefijos.json`);
  const pal = path.join(TMP, `${id}.largos.json`);
  const palabras = texto.split(/\s+/).filter(Boolean);
  fs.writeFileSync(txt, texto, 'utf8');
  fs.writeFileSync(lst, JSON.stringify(palabras.map((_, k) => palabras.slice(0, k + 1).join(' '))), 'utf8');
  fs.rmSync(pal, { force: true });
  const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer;
    $v = $s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo } | Where-Object { $_.Culture.Name -like 'es-*' } | Sort-Object { $_.Culture.Name -ne 'es-MX' } | Select-Object -First 1;
    $s.SelectVoice($v.Name); $s.Rate = 1; $s.SetOutputToWaveFile('${wav}');
    $s.Speak([IO.File]::ReadAllText('${txt}', [Text.Encoding]::UTF8)); $s.SetOutputToNull();
    $tmp = '${path.join(TMP, id + '.prefijo.wav')}'; $largos = @();
    foreach ($p in ([IO.File]::ReadAllText('${lst}', [Text.Encoding]::UTF8) | ConvertFrom-Json)) {
      $s.SetOutputToWaveFile($tmp); $s.Speak($p); $s.SetOutputToNull(); $largos += (Get-Item $tmp).Length;
    }
    $s.Dispose();
    ConvertTo-Json -InputObject $largos -Compress | Out-File -Encoding ascii '${pal}'; exit 0`;
  // Por archivo (con BOM, para los acentos) y no por -Command: no depende del escapado de la línea de comandos.
  const ps1 = path.join(TMP, `${id}.ps1`);
  fs.writeFileSync(ps1, '﻿' + ps, 'utf8');
  // PowerShell sale con código 2 aunque todo salió bien: el criterio de éxito es que exista el archivo de largos.
  try { execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1], { stdio: 'pipe' }); } catch (e) { if (!fs.existsSync(pal)) throw e; }
  const largos = [].concat(JSON.parse(fs.readFileSync(pal, 'utf8'))).map((b) => (b - 44) / 44100);   // wav de 22 050 Hz, 16 bits, mono
  return { archivo, palabras: ubicar(palabras, largos, colaDe(wav)) };
}

async function sintetizar(id, texto) {
  const r = motor === 'azure' ? await azure(id, texto) : windows(id, texto);
  const duracion = duracionDe(path.join(OUT, r.archivo));
  console.log(id.padEnd(12), duracion.toFixed(2) + 's', r.palabras ? `(${r.palabras.length} palabras, última en ${r.palabras.at(-1)?.t}s)` : '');
  return { archivo: r.archivo, duracion, ...(r.palabras ? { palabras: r.palabras } : {}) };
}

const previo = SOLO ? leer('voz.json') : null;
const result = previo ?? { motor, voz: motor === 'azure' ? guion.voz : 'windows-es', intro: await sintetizar('intro', guion.intro.texto), partes: {} };
for (const p of guion.partes) if (!SOLO || SOLO.includes(p.id)) result.partes[p.id] = await sintetizar(p.id, p.texto);
// Los videos de campaña cierran con una llamada a la acción hablada.
if (guion.outro?.texto) result.outro = await sintetizar('outro', guion.outro.texto);
escribir('voz.json', result);
console.log('motor:', motor);
