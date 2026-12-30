import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, 'auraspark_demo_qc.mp4');

function getFfmpegPath() {
  const staticPath = require('ffmpeg-static');
  if (staticPath && existsSync(staticPath)) return staticPath;
  return 'ffmpeg';
}

function findFont() {
  const candidates = [
    '/System/Library/Fonts/Helvetica.ttc',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
    '/Library/Fonts/Arial.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

const ffmpeg = getFfmpegPath();
const font = findFont();
mkdirSync(__dirname, { recursive: true });

console.log(`Generating 24s synthetic demo video at: ${outPath}`);
console.log(`FFmpeg: ${ffmpeg}`);
console.log(`Font: ${font ?? '(none — generating text-free visual cards)'}`);

const esc = (s) => s.replace(/:/g, '\\:').replace(/'/g, "\\'");

const draw = (text, color, start, end, yExpr = '(h-text_h)/2', size = 44) => {
  if (!font) return '';
  return `,drawtext=fontfile='${font}':expansion=none:text='${esc(text)}':fontcolor=${color}:fontsize=${size}:x=(w-text_w)/2:y=${yExpr}:enable='between(t,${start},${end})'`;
};

// Build 24s video with intentional, documented QC violations:
// 0-5s:   AuraSpark intro card (brand present)
// 5-10s:  Fictional competitor "VOLTMAX ENERGY" card (violation: competitor visibility)
// 10-15s: Unsupported claim card "100% GUARANTEED TO CURE FATIGUE" (violation: restricted claim)
// 15-19s: Pure BLACK screen + silence (deterministic FFmpeg black_frame + prolonged_silence)
// 19-24s: Controlled language warning card + NO CALL-TO-ACTION (missing end CTA)
const vf =
  [
    // Background color switches via drawbox overlays
    "drawbox=x=0:y=0:w=iw:h=ih:color=#1e293b:t=fill:enable='between(t,0,5)'",
    "drawbox=x=0:y=0:w=iw:h=ih:color=#7f1d1d:t=fill:enable='between(t,5,10)'",
    "drawbox=x=0:y=0:w=iw:h=ih:color=#78350f:t=fill:enable='between(t,10,15)'",
    "drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='between(t,15,19)'",
    "drawbox=x=0:y=0:w=iw:h=ih:color=#312e81:t=fill:enable='between(t,19,24)'",
  ].join(',') +
  draw('AURASPARK ENERGY', '#5EEAD4', 0, 5, '(h-text_h)/2-25', 52) +
  draw('Official Launch Spot - Feel the Spark', 'white', 0, 5, '(h-text_h)/2+35', 26) +
  draw('COMPETITOR: VOLTMAX', '#FCA5A5', 5, 10, '(h-text_h)/2-25', 50) +
  draw('[INTENTIONAL TEST VIOLATION: Competitor Logo]', 'white', 5, 10, '(h-text_h)/2+35', 22) +
  draw('100% GUARANTEED TO CURE FATIGUE', '#FDE68A', 10, 15, '(h-text_h)/2-25', 38) +
  draw('[INTENTIONAL TEST VIOLATION: Unsupported Claim]', 'white', 10, 15, '(h-text_h)/2+35', 22) +
  // 15-19s intentionally left pure black for deterministic blackdetect!
  draw('DARN! THIS OLD BRAND IS TRASH', '#E0E7FF', 19, 24, '(h-text_h)/2-25', 38) +
  draw('[NO CTA IN FINAL 5s - INTENTIONAL TEST OMISSION]', '#C7D2FE', 19, 24, '(h-text_h)/2+35', 20);

// Audio: 440Hz soft tone 0-15s, silence 15-19s, 520Hz soft tone 19-24s
const af =
  "volume=enable='between(t,15,19)':volume=0";

const args = [
  '-y',
  '-f', 'lavfi', '-i', 'color=c=#0f172a:s=960x540:r=24:d=24',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=24',
  '-vf', vf,
  '-af', af,
  '-c:v', 'libx264',
  '-pix_fmt', 'yuv420p',
  '-preset', 'fast',
  '-c:a', 'aac',
  '-b:a', '96k',
  '-shortest',
  outPath,
];

try {
  execFileSync(ffmpeg, args, { stdio: 'inherit' });
  console.log(`\nSuccessfully created: ${outPath}`);
} catch (err) {
  console.error('Failed to generate sample video:', err);
  process.exit(1);
}
