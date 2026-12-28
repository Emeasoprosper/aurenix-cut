import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Resvg } from '@resvg/resvg-js';
const out = 'public', nm = 'node_modules/'; rmSync(out, { recursive: true, force: true }); cpSync('static', out, { recursive: true }); for (const d of ['js', 'fonts', 'vendor/wasm', 'vendor/models']) mkdirSync(`${out}/${d}`, { recursive: true });
cpSync(nm + '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2', out + '/fonts/ins.woff2'); cpSync(nm + '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2', out + '/fonts/bri.woff2');
for (const f of readdirSync(nm + '@mediapipe/tasks-vision/wasm')) if (f.startsWith('vision_')) cpSync(nm + '@mediapipe/tasks-vision/wasm/' + f, `${out}/vendor/wasm/${f}`);
cpSync('src/speech.js', out + '/speech.js');
for (const [f, u] of [['face_landmarker.task', 'face_landmarker/face_landmarker/float16/1/face_landmarker.task'], ['selfie_segmenter.tflite', 'image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite']]) { try { const r = await fetch('https://storage.googleapis.com/mediapipe-models/' + u); if (!r.ok) throw new Error(r.status); writeFileSync(`${out}/vendor/models/${f}`, Buffer.from(await r.arrayBuffer())); } catch (e) { if (process.env.VERCEL) throw e; console.warn('model skipped', f); } }
const svg = readFileSync('static/icon.svg', 'utf8'), png = (s, n, w) => writeFileSync(`${out}/${n}`, new Resvg(s, { fitTo: { mode: 'width', value: w } }).render().asPng()), sq = svg.replace(' rx="112"', ''); png(svg, 'icon-192.png', 192); png(svg, 'icon-512.png', 512); png(sq, 'icon-180.png', 180); png(sq.replace('viewBox="0 0 512 512"', 'viewBox="-50 -50 612 612"').replace('<rect width="512" height="512"', '<rect x="-50" y="-50" width="612" height="612"'), 'icon-mask.png', 512);
const V = JSON.parse(readFileSync('package.json')).version;
await build({ entryPoints: ['src/main.js', 'src/land.js', 'src/admin.js'], outdir: out + '/js', bundle: true, splitting: true, format: 'esm', minify: true, target: ['es2022', 'safari16.4'], chunkNames: 'c-[hash]', define: { VERSION: JSON.stringify(V), OPEN_HOSTS: JSON.stringify('^localhost$|-emeasoprospers-projects[.]vercel[.]app$') }, external: ['node:*'], logLevel: 'info' });
const js = readdirSync(out + '/js').filter(f => !['land.js', 'admin.js'].includes(f)), h = createHash('sha1'); for (const f of [...js.map(f => 'js/' + f), 'app.css', 'app.html', 'speech.js']) h.update(readFileSync(`${out}/${f}`));
writeFileSync(out + '/sw.js', readFileSync('static/sw.js', 'utf8').replace('__V__', 'ac-v' + h.digest('hex').slice(0, 10)).replace('__JS__', JSON.stringify(js.map(f => '/js/' + f))));
