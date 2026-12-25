// Compresse une vidéo pour l'espace VIP, sans perte visible.
//   Usage :  npm run video:compress -- "C:\chemin\ma-video.mov" ["C:\autre.mp4" ...]
//
// Résultat : un MP4 (H.264 + AAC) à côté de l'original, nommé "<nom>.vip.mp4".
//  - CRF 20 : qualité visuellement identique à l'original (plus bas = plus lourd).
//  - Le grand côté est limité à 1920 px (1080p) ; une vidéo plus petite n'est jamais agrandie.
//  - "faststart" : la lecture démarre avant la fin du téléchargement.
//  - MP4 H.264 est lisible partout (iPhone, Android, ordinateurs), contrairement au HEVC des iPhone.
// Nécessite ffmpeg (winget install Gyan.FFmpeg).

import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';

const CRF = process.env.VIP_VIDEO_CRF || '20';
const MAX_SIDE = 1920;

const files = process.argv.slice(2);
if (files.length === 0) {
    console.error('Usage : npm run video:compress -- "chemin\\video.mov" [autres vidéos...]');
    process.exit(1);
}

const ffmpegCheck = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
if (ffmpegCheck.status !== 0) {
    console.error('ffmpeg est introuvable. Installe-le avec : winget install Gyan.FFmpeg');
    process.exit(1);
}

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} Mo`;
let failed = false;

for (const input of files) {
    if (!existsSync(input)) {
        console.error(`Introuvable : ${input}`);
        failed = true;
        continue;
    }
    const output = join(dirname(input), `${basename(input, extname(input))}.vip.mp4`);
    console.log(`\nCompression : ${basename(input)}  →  ${basename(output)}`);

    const result = spawnSync('ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-stats', '-y',
        '-i', input,
        '-map', '0:v:0', '-map', '0:a:0?',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF,
        '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        // Limite le grand côté à 1920 px sans jamais agrandir, en gardant des dimensions paires.
        '-vf', `scale='if(gte(iw,ih),min(${MAX_SIDE},iw),-2)':'if(gte(iw,ih),-2,min(${MAX_SIDE},ih))'`,
        '-c:a', 'aac', '-b:a', '160k',
        '-movflags', '+faststart',
        output,
    ], { stdio: 'inherit' });

    if (result.status !== 0 || !existsSync(output)) {
        console.error(`Échec de la compression de ${basename(input)}.`);
        failed = true;
        continue;
    }

    const before = statSync(input).size;
    const after = statSync(output).size;
    const saved = Math.round((1 - after / before) * 100);
    console.log(`  ${mb(before)}  →  ${mb(after)}  (${saved >= 0 ? `-${saved}` : `+${-saved}`} %)`);
    if (after >= before) {
        console.log('  Le fichier compressé n’est pas plus léger : garde plutôt l’original s’il est déjà en MP4.');
    }
}

process.exit(failed ? 1 : 0);
