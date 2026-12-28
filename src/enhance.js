// Picture quality enhancer. Small open super-resolution networks (WebSR and Real-ESRGAN) run on the phone's own graphics chip, frame by frame.
import WebSR from '@websr/webgl';
import { Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, BufferTarget, Conversion, canEncodeVideo, canEncodeAudio } from 'mediabunny';
import { db, uid } from './core.js';
const X4 = ['https://cdn.jsdelivr.net/gh/sb2702/websr@v0.1.0/weights/realesrgan/x4v3.bin', 'adf05e65b2988f92d16fe988a05b450fab098261dae62e9f50fb3da6e35969cf'], bins = new Map();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c; };
export const LEVELS = { hd: ['Full HD', 1080], qhd: ['2K', 1440], uhd: ['4K', 2160] };
const bytes = id => { if (!bins.has(id)) { const p = (async () => { if (id !== 'x4') { const r = await fetch(`/ai/${id}.bin`); if (!r.ok) throw new Error('The enhancer could not load. Update the app and try again.'); return r.arrayBuffer(); }
 const box = await caches.open('ac-enhance').catch(() => null), old = await box?.match(X4[0]); if (old) return old.arrayBuffer(); let r; try { r = await fetch(X4[0]); if (!r.ok) throw 0; } catch { throw new Error('The strongest mode downloads 5 MB the first time. Check your data and try again.'); } const b = await r.arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join(''); if (h !== X4[1]) throw new Error('That download was not complete. Try again.'); await box?.put(X4[0], new Response(b.slice(0))).catch(() => { }); return b; })(); p.catch(() => bins.delete(id)); bins.set(id, p); } return bins.get(id); };
// One network on its own canvas
class Net {
 static async make(id) { const n = new Net(); n.cv = canvas(2, 2); n.gl = WebSR.initWebGL(n.cv); if (!n.gl) throw new Error('This phone’s graphics chip cannot run the enhancer.'); let name = { s: 'websr/cnn-s', m: 'websr/cnn-m', x4: 'realesrgan/x4v3' }[id]; if (!WebSR.supportsNetwork(name, n.gl)) { id = 's'; name = 'websr/cnn-s'; } n.id = id; n.k = id === 'x4' ? 4 : 2; n.sr = new WebSR({ canvas: n.cv, gl: n.gl, network_name: name, weights: WebSR.parseBinaryWeights(await bytes(id)), tier: { tier: 1, isMobile: true } }); return n; }
 async run(src, tick) { const b = await createImageBitmap(src); try { await this.sr.render(b, tick); } finally { b.close(); } if (this.gl.isContextLost()) throw new Error('Your phone ran out of graphics memory. Close other apps or choose a smaller size.'); return this.cv; }
 end() { try { this.sr.destroy(); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { } this.cv.width = this.cv.height = 2; }
}
// Grain remover: looks at close neighbours that are alike, and at the frame before where nothing moved
const FS = `#version 300 es
precision highp float;uniform sampler2D S,Q;uniform vec2 px;uniform float k,hp;in vec2 v;out vec4 o;
void main(){vec4 c=texture(S,v);vec3 s=c.rgb;float w=1.,r=.0025+k*.012;
 for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){if(x==0&&y==0)continue;vec3 q=texture(S,v+vec2(x,y)*px).rgb;vec3 d=q-c.rgb;float g=exp(-dot(d,d)/r-float(x*x+y*y)*.18);s+=q*g;w+=g;}
 s/=w;s=mix(c.rgb,s,min(1.,k*1.4));
 if(hp>.5){vec3 d=vec3(0),p=texture(Q,v).rgb;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)d+=texture(S,v+vec2(x,y)*px*1.5).rgb-texture(Q,v+vec2(x,y)*px*1.5).rgb;d/=9.;float m=exp(-dot(d,d)/.0012);s=mix(s,p,m*.6*k);}
 o=vec4(s,c.a);}`;
class Clean {
 constructor(k) { this.k = k; this.cv = canvas(2, 2); this.prev = null; const g = this.g = this.cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true }); if (!g) return; const mk = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); return x; }, p = this.p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}')); g.attachShader(p, mk(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); const l = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); this.t = [0, 1].map(i => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); return t; }); this.u = n => g.getUniformLocation(p, n); }
 run(src, w, h) { const g = this.g; if (!g || g.isContextLost()) return src; if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.prev = null; } g.viewport(0, 0, w, h); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const up = (i, s) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, this.t[i]); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, s); }; up(0, src); up(1, this.prev || src); g.uniform1i(this.u('S'), 0); g.uniform1i(this.u('Q'), 1); g.uniform2f(this.u('px'), 1 / w, 1 / h); g.uniform1f(this.u('k'), this.k); g.uniform1f(this.u('hp'), this.prev ? 1 : 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); this.prev ||= canvas(w, h); const x = this.prev.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(this.cv, 0, 0); return this.cv; }
 end() { try { this.g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { } }
}
// How big the result will be. Never smaller than the original.
export const plan = (w, h, level) => { const s = Math.min(w, h), k = Math.min(Math.max(1, LEVELS[level][1] / s), 4096 / Math.max(w, h) > 1 ? 4096 / Math.max(w, h) : 1), e = v => Math.round(v * k / 2) * 2; return { w: e(w), h: e(h), k }; };
// Makes a function that turns one picture into an enhanced one of size W x H
export async function maker({ w, h, W, H, best, x4, clean = 0, mix = 100 }) {
 const nets = [await Net.make(x4 ? 'x4' : best ? 'm' : 's')], big = Math.max(W / w, H / h), wash = clean > 0 ? new Clean(clean / 100) : null; if (!x4 && big > 2.05) nets.push(await Net.make('s'));
 const inp = canvas(w, h), ix = inp.getContext('2d', { alpha: true }), out = canvas(W, H), ox = out.getContext('2d', { alpha: true }); ox.imageSmoothingEnabled = ix.imageSmoothingEnabled = true; ox.imageSmoothingQuality = ix.imageSmoothingQuality = 'high';
 return { out, id: nets.map(n => n.id).join('+'), async run(src, tick) { ix.globalCompositeOperation = 'copy'; ix.drawImage(src, 0, 0, w, h); let q = wash ? wash.run(inp, w, h) : inp; for (const n of nets) q = await n.run(q, tick); ox.globalCompositeOperation = 'copy'; ox.globalAlpha = 1; ox.drawImage(q, 0, 0, W, H); if (mix < 100) { ox.globalCompositeOperation = 'source-over'; ox.globalAlpha = 1 - mix / 100; ox.drawImage(inp, 0, 0, W, H); } return out; }, end() { nets.forEach(n => n.end()); wash?.end(); } };
}
const holes = c => { const s = canvas(64, 64), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };
export async function photo(im, o, set = () => { }) {
 // The strongest mode adds four times the detail, so it reads a smaller copy of very big photos
 const { W, H } = (p => ({ W: p.w, H: p.h }))(plan(im.width, im.height, o.level)), cap = o.x4 ? Math.min(1, Math.max(W, H) / 2 / Math.max(im.width, im.height)) : Math.min(1, 2048 / Math.max(im.width, im.height)), w = Math.max(16, Math.round(im.width * cap)), h = Math.max(16, Math.round(im.height * cap)), m = await maker({ ...o, w, h, W, H });
 try { const c = await m.run(im, (a, b) => set(a / b * .9, `Part ${a} of ${b}`)), x = c.getContext('2d'), see = holes(im); if (see) { x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, W, H); } set(.95, 'Saving'); const blob = await new Promise(r => c.toBlob(r, see ? 'image/png' : 'image/jpeg', .95)); if (!blob) throw new Error('This photo is too big for your phone at that size. Choose a smaller one.'); return { blob, w: W, h: H, id: m.id }; } finally { m.end(); }
}
// The part of the clip that is used, picture by picture, with its own sound kept
export async function video(blob, from, to, o, set, sig) {
 const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }), tr = await input.getPrimaryVideoTrack(); if (!tr || !(await tr.canDecode())) throw new Error('This phone cannot read that video for enhancing.');
 let { w: W, h: H } = plan(tr.displayWidth, tr.displayHeight, o.level); const fps = Math.min(60, (await tr.computePacketStats(120)).averagePacketRate || 30), rate = (a, b) => Math.round(a * b * fps * .11 + 2e6), pickCodec = async () => { for (const c of ['avc', 'hevc', 'vp9']) if (await canEncodeVideo(c, { width: W, height: H, bitrate: rate(W, H) })) return c; };
 let codec = await pickCodec(); for (const s of [1440, 1080]) if (!codec && Math.min(W, H) > s) { const k = s / Math.min(W, H); W = Math.round(W * k / 2) * 2; H = Math.round(H * k / 2) * 2; codec = await pickCodec(); } if (!codec) throw new Error('This phone cannot save video at that size. Choose a smaller one.');
 // Very large footage is read at half size first, since the enhancer doubles it again
 const cap = Math.min(1, Math.max(1280, Math.max(W, H) / 2) / Math.max(tr.displayWidth, tr.displayHeight)), w = Math.round(tr.displayWidth * cap / 2) * 2, h = Math.round(tr.displayHeight * cap / 2) * 2, m = await maker({ ...o, x4: 0, w, h, W, H }), n = Math.max(1, Math.round((to - from) * fps)), at = performance.now(); let i = 0, wl; navigator.wakeLock?.request('screen').then(q => wl = q, () => { }); window.AndroidApp?.keepOn(true);
 try {
  if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 44100, bitrate: 192000 }))) (await import('@mediabunny/aac-encoder')).registerAacEncoder();
  const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }), tmp = canvas(tr.displayWidth, tr.displayHeight), tx = tmp.getContext('2d');
  const job = await Conversion.init({ input, output, trim: { start: from, end: to }, showWarnings: false, video: { forceTranscode: true, codec, bitrate: rate(W, H), processedWidth: W, processedHeight: H, process: async s => { if (sig.stop) { job.cancel().catch(() => { }); return null; } tx.clearRect(0, 0, tmp.width, tmp.height); s.draw(tx, 0, 0, tmp.width, tmp.height); const c = await m.run(tmp); i++; const e = (performance.now() - at) / i * (n - i) / 1000; set(Math.min(.98, i / n), `Picture ${i} of ${n}, about ${e > 90 ? Math.round(e / 60) + ' min' : Math.max(1, Math.ceil(e)) + ' s'} left`); return c; } } });
  if (!job.isValid) throw new Error('This phone cannot enhance that kind of video.'); try { await job.execute(); } catch (e) { throw sig.stop ? new Error('Cancelled') : e; } if (sig.stop) throw new Error('Cancelled');
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), w: W, h: H, d: to - from, id: m.id, n: i };
 } finally { m.end(); wl?.release?.(); window.AndroidApp?.keepOn(false); input.dispose?.(); }
}
// A cutout made on the old footage must follow the new, shorter file
export async function shiftMatte(k, by) { const m = await db.get('media', k); if (!m) return k; const q = { ...m, id: uid(), t0: m.t0 - by }; await db.put('media', q.id, q); return q.id; }
