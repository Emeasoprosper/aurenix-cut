// What works without data, and one place to download the rest ahead of time.
import { h, ic, native, ls, modal, toast, busy } from './ui.js'; import * as AI from './ai.js';
const keep = async (list, prog) => { const c = await caches.open('ac-keep'); let i = 0; for (const u of list) { if (!await c.match(u)) { const r = await fetch(u); if (!r.ok) throw new Error('A file could not be downloaded. Try again soon.'); await c.put(u, r); } prog?.(++i / list.length); } };
const inBox = async (box, w) => { try { return await caches.has(box) && (await (await caches.open(box)).keys()).some(r => w.every(x => r.url.includes(x))); } catch { return false; } };
const FACE = async () => { const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])), n = simd ? 'vision_wasm_internal' : 'vision_wasm_nosimd_internal'; return ['js', 'wasm'].map(x => `/vendor/wasm/${n}.${x}`).concat(['/vendor/models/face_landmarker.task', '/vendor/models/selfie_segmenter.tflite']); };
// Small things every project may use: fonts, samples, the enhancer and the AI engine. Fetched quietly after the first start.
export const quiet = async () => { if (native || !navigator.onLine || !('caches' in window) || navigator.connection?.saveData) return; try { await keep(FILES); if (innerWidth >= 980 && !/2g|3g/.test(navigator.connection?.effectiveType || '')) await keep(await FACE()); } catch { } };
const PACKS = [
 !native && ['face', 'Face tools and quick cutout', 'Beauty, face stickers and the fast background remover', '20 MB', async () => { const c = await caches.open('ac-keep'); return (await Promise.all((await FACE()).map(u => c.match(u)))).every(Boolean); }, async p => keep(await FACE(), p)],
 ['person', 'Accurate cutout for people', 'Cuts a person out, hair included', '25 MB', () => inBox('transformers-cache', ['modnet', '.onnx']), p => AI.preload('person', p)],
 ['asr', 'Captions from speech', 'Turns talking into words on the screen', '41 MB', () => inBox('transformers-cache', ['whisper-tiny', 'decoder', '.onnx']), p => AI.preload('asr', p)],
 ['thing', 'Accurate cutout for objects', 'Cuts out a car, a shoe, a product', '44 to 88 MB', () => inBox('transformers-cache', ['ormbg', '.onnx']), p => AI.preload('thing', p)],
 ['clips', 'Real clips', '19 filmed clips: smoke, fire, water, fireworks', '20 MB', async () => { try { return await caches.has('ac-real') && (await (await caches.open('ac-real')).keys()).length >= 19; } catch { return false; } }, async p => { const R = await import('./real.js'); let i = 0; for (const r of R.REAL) { await R.file(r[0]); p(++i / R.REAL.length); } }],
 ['x4', 'Strongest quality mode', 'The extra network for Photo and Video quality', '5 MB', () => inBox('ac-enhance', ['x4v3']), async p => { await (await import('./enhance.js')).getX4(); p(1); }]
].filter(Boolean);
export function offline() {
 const box = h('div'), draw = async () => { const st = await Promise.all(PACKS.map(q => Promise.resolve(q[4]()).catch(() => false))), left = PACKS.filter((_, i) => !st[i]);
  box.replaceChildren(h('p', {}, 'Cutting, effects, transitions, words, keyframes, masks, the built-in songs and sounds, and saving your video already work with no data.'), left.length ? h('button', { class: 'btn wide', onclick: () => get(left) }, ic('CloudDownload'), 'Download the rest for offline') : h('p', { class: 'okb' }, ic('Check'), 'Everything is saved. You can switch your data off.'),
   h('div', { class: 'pks' }, PACKS.map((q, i) => h('div', { class: 'ri' }, h('div', {}, h('b', {}, q[1]), h('small', {}, `${q[2]}. ${q[3]}`)), st[i] ? h('span', { class: 'rdy' }, ic('Check'), 'Saved') : h('button', { class: 'btn ghost sm', onclick: () => get([q]) }, 'Download')))),
   h('h3', {}, 'Always needs data'), h('p', { class: 'mut' }, `Searching online songs, sounds and pictures, templates from other people, signing in, the AI helper${native ? '' : ', and text to speech the first time (90 MB)'}.`)); };
 const get = async L => { if (!navigator.onLine) return toast('You are offline. Turn on your data or Wi-Fi first.', 1); navigator.storage?.persist?.(); const b = busy('Downloading for offline'); let bad = ''; for (const q of L) { if (b.sig.stop) break; try { b.set(0, q[1]); await q[5](p => b.set(Math.min(1, p), q[1])); } catch (e) { bad = e.message; } } b.done(); await draw(); if (bad) toast(bad, 1); };
 draw(); modal('Use it offline', box, { cls: 'tall' });
}
