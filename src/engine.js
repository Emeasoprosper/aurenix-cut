// Frame building, live preview, and frame-accurate export.
import { Input, BlobSource, ALL_FORMATS, CanvasSink, Output, Mp4OutputFormat, WebMOutputFormat, MovOutputFormat, BufferTarget, StreamTarget, CanvasSource, AudioBufferSource, canEncodeVideo, canEncodeAudio } from 'mediabunny';
import { Renderer, FILTERS, GK, hex, BLENDS } from './gl.js';
import { db, val, animMods, srcTime, rateAt, total, clamp, layout, noise1 } from './core.js';
import * as D from './draw.js';
import * as A from './audio.js';
import { AI } from './ai.js';
const media = new Map(); // id -> {url, img, w, h}
export async function getMedia(id) { if (media.has(id)) return media.get(id); const m = await db.get('media', id); if (!m) return null; const r = { ...m, url: URL.createObjectURL(m.blob) }; if (m.kind === 'image') { r.img = await createImageBitmap(m.blob).catch(async () => { const i = new Image(); i.src = r.url; await i.decode(); return i; }); } media.set(id, r); return r; }
export const mediaNow = id => media.get(id);
const mul = (a, b) => a.multiply(b);
export class Engine {
 constructor(canvas) { this.cv = canvas; this.r = new Renderer(canvas); this.vids = new Map(); this.playing = false; this.t = 0; this.q = 1; this.lost = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.r.init(); this.lost = false; this.draw(); }); }
 set(p) { this.p = p; layout(p.clips); this.dur = total(p.clips); this.size(); }
 size(h) { const p = this.p, s = h ? h / Math.min(p.w, p.h) : Math.min(1, (this.max || 720) / Math.min(p.w, p.h)); this.cv.width = Math.round(p.w * s / 2) * 2; this.cv.height = Math.round(p.h * s / 2) * 2; }
 async preload(cs = this.p.clips) { await Promise.all(cs.map(async c => { if (c.type === 'comp') return this.preload(c.clips); if (c.m) await getMedia(c.m); if (c.lut && !c.lutd) { const l = await db.get('media', c.lut); if (l) Object.defineProperty(c, 'lutd', { value: l.cube, enumerable: false, configurable: true }); } if (AI.wants(c)) { const n = AI.need(c); if (this.exp) await n; else n.then(() => this.later()).catch(e => this.onerr?.(e)); } if (c.type === 'text') { if (c.tx.fontM) await userFont(c.tx.fontM, c.tx.font); else await D.loadFont(c.tx.font); } })); }
 // ---- preview video elements ----
 vid(c) { let v = this.vids.get(c.id); const m = media.get(c.m); if (!m) return null; if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url; v.onseeked = v.onloadeddata = () => { if (!this.playing) this.later(); }; this.vids.set(c.id, v); } v.used = performance.now(); return v; }
 later() { if (this.lt) return; this.lt = requestAnimationFrame(() => { this.lt = 0; this.draw(); }); }
 trim(keep) { const max = 5; if (this.vids.size <= max) return; [...this.vids].filter(([k]) => !keep.has(k)).sort((a, b) => a[1].used - b[1].used).slice(0, this.vids.size - max).forEach(([k, v]) => { v.removeAttribute('src'); v.load(); this.vids.delete(k); }); }
 sync(cs, t, keep) { for (const c of cs) { if (c.hide) continue; if (c.type === 'comp') { if (t >= c.s - 1 && t < c.s + c.d) this.sync(c.clips, t - c.s, keep); continue; } if (c.type !== 'video') continue; const on = t >= c.s && t < c.s + c.d, soon = t >= c.s - 1.5 && t < c.s; if (!on && !soon) { const v = this.vids.get(c.id); if (v && !v.paused) v.pause(); continue; } keep.add(c.id); const v = this.vid(c); if (!v) continue; const want = srcTime(c, on ? t - c.s : 0), rt = rateAt(c, t - c.s); if (this.playing && on && !c.rev && rt > .06 && rt <= 16) { try { v.playbackRate = clamp(rt, .0625, 16); } catch { } if (v.paused) v.play().catch(() => { }); if (Math.abs(v.currentTime - want) > .18 * Math.max(1, rt) && !v.seeking) v.currentTime = want; } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > .012 && !v.seeking) v.currentTime = want; else if (v.seeking) v.next = want; } } }
 frame(c, tl) { if (this.exp) return this.exp.get(c.id); const v = this.vid(c); return v && v.readyState >= 2 ? v : v && v.last ? v : null; }
 // ---- layer geometry ----
 geom(c, tl, W, H, cs, cam, T) {
  const m = animMods(c, tl), k = Math.min(W, H) / 1080, g = c._g || { w: W, h: H }, M = new DOMMatrix(); let P = c.par && cs.find(x => x.id === c.par), n = 0;
  const tr = (x, q, md) => { const s = val(x, 'scale', q) / 100 * (md ? md.scale : 1); return new DOMMatrix().translateSelf((val(x, 'x', q) + (md ? md.x : 0)) / 100 * W, -(val(x, 'y', q) + (md ? md.y : 0)) / 100 * H, val(x, 'z', q) * k * 5).rotateAxisAngleSelf(0, 0, 1, -(val(x, 'rot', q) + (md ? md.rot : 0))).rotateAxisAngleSelf(0, 1, 0, val(x, 'ry', q) + (md ? md.ry : 0)).rotateAxisAngleSelf(1, 0, 0, val(x, 'rx', q) + (md ? md.rx : 0)).scaleSelf(s * val(x, 'sx', q) / 100, s * val(x, 'sy', q) / 100, 1); };
  let L = tr(c, tl, m); while (P && n++ < 6) { L = mul(tr(P, T - P.s, animMods(P, T - P.s)), L); P = P.par && cs.find(x => x.id === P.par); }
  if (cam) { const q = T - cam.s; const z = val(cam, 'z', q) * k * 5, V = new DOMMatrix().translateSelf(0, 0, z).rotateAxisAngleSelf(1, 0, 0, -val(cam, 'rx', q)).rotateAxisAngleSelf(0, 1, 0, -val(cam, 'ry', q)).rotateAxisAngleSelf(0, 0, 1, val(cam, 'rot', q)).scaleSelf(val(cam, 'scale', q) / 100, val(cam, 'scale', q) / 100, 1).translateSelf(-val(cam, 'x', q) / 100 * W, val(cam, 'y', q) / 100 * H, 0); L = mul(V, L); }
  const st = c.stab && c.st !== 0 ? stabAt(c, srcTime(c, tl)) : null; let sc = 1; if (st) { L.translateSelf(st[0] * g.w, -st[1] * g.h); sc = 1 + (c.st || 12) / 100; }
  L.translateSelf(-val(c, 'ax', tl) / 100 * g.w, val(c, 'ay', tl) / 100 * g.h); L.scaleSelf(g.w / 2 * sc, g.h / 2 * sc, 1);
  const f = Math.max(W, H) * 1.4, Q = new DOMMatrix([2 / W, 0, 0, 0, 0, 2 / H, 0, 0, 0, 0, 0, -1 / f, 0, 0, 0, 1]); return { M: mul(Q, L), m };
 }
 corners(c, t = this.t) { const { M } = this.geom(c, t - c.s, this.p.w, this.p.h, this.p.clips, this.cam(this.p.clips, t, c), t); return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => { const p = M.transformPoint(new DOMPoint(x, y)); return [p.x / p.w * .5 + .5, .5 - p.y / p.w * .5]; }); }
 cam(cs, t, c) { return c.type === 'camera' || c.nocam ? null : cs.find(x => x.type === 'camera' && !x.hide && t >= x.s && t < x.s + x.d); }
 // Draw a layer's pixels before placement. Returns a pooled target.
 content(c, tl, W, H, T) {
  const r = this.r, k = Math.min(W, H) / 1080, K = k * this.cv.width / this.p.w; let s, gw, gh, src = null; const sc = this.cv.width / this.p.w, zoom = clamp(val(c, 'scale', tl) / 100, .3, 2);
  if (c.type === 'video' || c.type === 'image') {
   const m = media.get(c.m); if (!m) return null; src = c.type === 'image' ? m.img : this.frame(c, tl); let w, h; if (src) { w = src.videoWidth || src.width; h = src.videoHeight || src.height; }
   if (!src || !w) { const o = r.tex.get(c.id); if (!o) return null; s = o; w = o.w; h = o.h; } else s = r.upload(c.id, src, w, h, c.type === 'image' ? 1 : undefined);
   const cr = c.crop || [0, 0, 1, 1], cw = w * (cr[2] - cr[0]), ch = h * (cr[3] - cr[1]), f = (c.fit === 'cover' ? Math.max : Math.min)(W / cw, H / ch); gw = cw * f; gh = ch * f;
  } else if (c.type === 'comp') { s = this.comp(c.clips, clamp(tl, 0, c.d - .001), W, H, null); gw = W; gh = H; }
  else { let o, ver; const kd = K * clamp(zoom, .5, 2.5);
   if (c.type === 'text') { const an = D.textAnimated(c, tl); ver = an ? undefined : JSON.stringify(c.tx) + kd + (c.cap ? 1 : 0) + document.fonts.size; const old = r.tex.get(c.id); if (!an && old && old.ver === ver) { s = old; } else o = D.drawText(c, tl, kd); gw = 0; }
   else if (c.type === 'sticker') { ver = c.em + kd; const old = r.tex.get(c.id); if (old && old.ver === ver) s = old; else o = D.drawEmoji(c.em, kd); }
   else if (c.type === 'shape') { const tq = val(c, 'trim', tl); ver = JSON.stringify(c.sh) + kd + tq; const old = r.tex.get(c.id); if (old && old.ver === ver) s = old; else o = D.drawShape(c, kd, tq); }
   else if (c.type === 'parts') { o = D.drawParticles(c.pt, tl, W, H, (c.amt ?? 100) / 100); gw = W; gh = H; }
   else if (c.type === 'draw') { const rv = val(c, 'reveal', tl); ver = c.st1.length + ':' + rv + ':' + (c.st1.at(-1)?.pts.length || 0); o = D.drawDoodle(c.st1, W, H, rv); gw = W; gh = H; } else return null;
   if (o) s = r.upload(c.id, o, o.width, o.height, ver); if (!gw) { gw = s.w / kd * k; gh = s.h / kd * k; }
  }
  c._g = { w: gw, h: gh }; const cr = c.crop || [0, 0, 1, 1], g = this.grade(c, tl), d = [], U = { crop: [cr[0], 1 - cr[3], cr[2], 1 - cr[1]], flip: [c.fx1 ? 1 : 0, c.fy1 ? 1 : 0], t: tl, ...g.U };
  if (g.curve) { d.push('CURVE'); U.C = g.curve; } if (g.lut) { d.push('LUT'); U.L = g.lut; U.la = (c.la ?? 100) / 100; }
  if (c.key) { d.push('KEY'); U.kc = hex(c.key.c); U.kp = [c.key.s / 100, c.key.f / 100, c.key.d / 100]; }
  const asp = s.w / s.h; let faces = null; if (src && (c.seg || c.beauty || c.prop && c.prop !== 'none') && AI.ready(c)) {
   if (c.seg) { const m = AI.segment(src, c.id, this.exp); if (m) { d.push('SEG'); U.G = r.data('seg' + c.id, m.d, m.w, m.h, 1); U.segm = { cut: 0, blur: 1, color: 2 }[c.seg.m]; U.segc = [...hex(c.seg.c || '#00c853'), 1]; U.segl = [...hex(c.seg.lc || '#ffffff'), (c.seg.l || 0) / 100]; } }
   if (c.beauty || c.prop) faces = AI.faces(src, c.id, this.exp);
   if (faces?.length && c.beauty) { const b = c.beauty, n = x => (b[x] || 0) / 100, mk = D.faceMask(faces, asp); d.push('FACE'); U.K = r.upload('fm' + c.id, mk, mk.width, mk.height); U.P = D.faceGeo(faces, asp); U.nf = Math.min(3, faces.length); U.bt = new Float32Array([n('smooth'), n('eyes'), n('slim'), n('chin'), n('nose'), n('glow'), n('lips'), n('blush'), n('teeth'), 0, 0, 0]); U.lipc = hex(b.lc || '#b3203a'); U.bluc = hex(b.bc || '#e0526e'); }
  }
  const mx = c.type === 'video' || c.type === 'image' ? Math.min(2048, Math.max(64, Math.min(s.w * (cr[2] - cr[0]), gw * sc * Math.max(1, zoom)))) : s.w; let o = r.source(s, mx, mx * gh / gw, d, U);
  if (c.type === 'comp') r.put(s);
  if (faces?.length && c.prop && c.prop !== 'none') { const pw = Math.min(900, o.w), pc = D.drawProps(c.prop, faces, pw, pw / asp, tl, src), pt = r.upload('pr' + c.id, pc, pc.width, pc.height); const cx = U.crop; const f2 = r.source(pt, o.w, o.h, [], { crop: cx, flip: U.flip, A: ZERO, F: ZERO, Fs: 0, sharp: 0, vig: 0, grain: 0, t: 0 }); r.copy(f2, o, 1, 1); r.put(f2); }
  return this.fx(c, tl, o);
 }
 grade(c, tl) { const A2 = new Float32Array(GK.map(k => val(c, k, tl) / 100)), f = FILTERS[c.fl] ? FILTERS[c.fl][2] : null, r = this.r, o = { U: { A: A2, F: new Float32Array(GK.map(k => (f && f[k] || 0) / 100)), Fs: f ? val(c, 'fs', tl) / 100 : 0, sharp: val(c, 'sharp', tl) / 100, vig: val(c, 'vig', tl) / 100, grain: val(c, 'grain', tl) / 100 } }; if (c.cv) o.curve = r.data('cv' + c.id, curveBytes(c.cv), 256, 1, 4, JSON.stringify(c.cv)); if (c.lutd) o.lut = r.lut('lut' + c.lut, c.lutd); return o; }
 fx(c, tl, o) { for (const [id] of c.fxs || []) { const a = val(c, 'fx_' + id, tl) / 100; if (a > .004) o = this.r.effect(id, o, a, tl); } for (const [id, a] of animMods(c, tl).fx) o = this.r.effect(id, o, a, tl); return o; }
 mask(c, tl) { const m = c.mask; return m && m.t ? { mt: m.t, mp: [val(c, 'mx', tl) / 100, -val(c, 'my', tl) / 100, val(c, 'mw', tl) / 100, val(c, 'mh', tl) / 100], mq: [val(c, 'mr', tl) / 57.2958, val(c, 'mf', tl) / 100, m.inv ? 1 : 0], ...(m.t === 7 ? { pt: Float32Array.from({ length: 64 }, (_, i) => { const v = m.pts?.[i]; return v === undefined ? 0 : i % 2 ? .5 - v : v - .5; }), np: Math.min(32, (m.pts?.length || 0) / 2) } : {}) } : { mt: 0 }; }
 // Place a layer into a target. direct = blend straight onto it.
 place(c, t, W, H, cs, target, blend) {
  const tl = t - c.s, o = this.content(c, tl, W, H, t); if (!o) return false; const cam = this.cam(cs, t, c), one = (q, a, bl) => { const { M, m } = this.geom(c, q - c.s, W, H, cs, cam, q); const op = clamp(val(c, 'op', q - c.s) / 100, 0, 1) * clamp(m.op, 0, 1); this.r.layer(o, target, { M: M.toFloat32Array(), a: op * a, sz: [c._g.w, c._g.h], rad: val(c, 'rad', tl) / 100, ...this.mask(c, tl) }, bl); };
  if (c.shd) { const { M } = this.geom(c, tl, W, H, cs, cam, t), S = new DOMMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (c.shd.x || 0) / 50, -(c.shd.y ?? 2) / 50, 0, 1]); let b = this.r.source(o, o.w, o.h, [], { crop: [0, 0, 1, 1], flip: [0, 0], A: BLACK, F: ZERO, Fs: 0, sharp: 0, vig: 0, grain: 0, t: 0 }); b = this.r.effect('blur', b, (c.shd.b ?? 20) / 100, 0); this.r.layer(b, target, { M: mul(S, M).toFloat32Array(), a: (c.shd.a ?? 60) / 100 * val(c, 'op', tl) / 100, sz: [c._g.w, c._g.h], rad: val(c, 'rad', tl) / 100, mt: 0 }, 1); this.r.put(b); }
  if (c.mb) { const n = 18, tmp = this.r.get(target ? target.w : this.cv.width, target ? target.h : this.cv.height), bk = target; target = tmp; for (let i = 0; i < n; i++) one(clamp(t + (i / (n - 1) - .5) * c.mb / 100 * .06, c.s, c.s + c.d), 1 / n, 2); target = bk; this.r.copy(tmp, target, 1, 1); this.r.put(tmp); } else one(t, 1, 1);
  this.r.put(o); return true;
 }
 comp(cs, t, W, H, bg) {
  const r = this.r, w = this.cv.width, h = this.cv.height; let acc = r.get(w, h); const on = c => !c.hide && t >= c.s && t < c.s + c.d, main = cs.filter(c => c.tr === 0 && on(c)), mattes = new Set(cs.filter(c => c.mat && !c.hide).map(c => c.mat.id));
  if (bg && bg.t === 'color') r.clear(acc, hex(bg.c)); if (bg && bg.t === 'blur' && main[0]) { const c = main[0], o = this.content(c, t - c.s, W, H, t); if (o) { const s = Math.max(W / c._g.w, H / c._g.h) * 1.1, M = new DOMMatrix().scaleSelf(c._g.w * s / W, c._g.h * s / H); r.clear(acc, [0, 0, 0]); const b = r.effect('blur', o, .9, 0); r.layer(b, acc, { M: M.toFloat32Array(), a: 1, mt: 0, rad: 0, sz: [1, 1] }, 1); r.put(b); } }
  if (main.length > 1 && main[0].trn) { const [a, b] = main, A1 = r.get(w, h), B1 = r.get(w, h); this.place(a, t, W, H, cs, A1); this.place(b, t, W, H, cs, B1); const o = r.trans(a.trn.id, A1, B1, clamp((t - b.s) / a.td, 0, 1), t); r.copy(o, acc, 1, 1); r.put(A1); r.put(B1); r.put(o); } else if (main[0]) acc = this.lay(main[0], t, W, H, cs, acc);
  for (const c of cs.filter(c => c.tr > 0 && on(c) && c.type !== 'audio').sort((a, b) => a.tr - b.tr)) { if (c.type === 'camera' || c.type === 'null' || mattes.has(c.id)) continue;
   if (c.type === 'adjust') { const tl = t - c.s, g = this.grade(c, tl), d = []; if (g.curve) { d.push('CURVE'); g.U.C = g.curve; } if (g.lut) { d.push('LUT'); g.U.L = g.lut; g.U.la = (c.la ?? 100) / 100; } let o = r.source(acc, w, h, d, { crop: [0, 0, 1, 1], flip: [0, 0], t: tl, ...g.U }); o = this.fx(c, tl, o); r.layer(o, acc, { a: val(c, 'op', tl) / 100, sz: [W, H], rad: 0, ...this.mask(c, tl) }, 1); r.put(o); } else acc = this.lay(c, t, W, H, cs, acc); }
  return acc;
 }
 lay(c, t, W, H, cs, acc) {
  const r = this.r, X = c.mat && cs.find(x => x.id === c.mat.id); if (!c.bm && !X) { this.place(c, t, W, H, cs, acc); return acc; }
  const L = r.get(acc.w, acc.h); this.place(c, t, W, H, cs, L); let m = null; if (X) { m = r.get(acc.w, acc.h); if (t >= X.s && t < X.s + X.d) this.place(X, t, W, H, cs, m); } const o = r.comp(L, acc, c.bm || 0, m, X ? c.mat.m : 0); r.put(L); r.put(m); return o;
 }
 render(t) { if (this.lost || !this.p) return; const a = this.comp(this.p.clips, t, this.p.w, this.p.h, this.p.bg); this.r.clear(null); this.r.copy(a, null); this.r.put(a); }
 draw() { if (!this.p || this.exp) return; if (!this.playing) { const k = new Set(); this.sync(this.p.clips, this.t, k); this.trim(k); } this.render(Math.min(this.t, Math.max(0, this.dur - .001))); this.onframe?.(); }
 seek(t) { this.t = clamp(t, 0, this.dur || 0); if (this.playing) { this.stopAudio(); this.startAudio(); } else this.later(); }
 // ---- playback ----
 async play() { if (this.playing || !this.dur) return; this.ac ||= new (window.AudioContext || webkitAudioContext)({ latencyHint: 'playback' }); this.ac.resume(); if (this.t >= this.dur - .03) this.t = 0; this.playing = true; this.onstate?.(); this.base = this.ac.currentTime - this.t; await this.startAudio(); const loop = () => { if (!this.playing) return; this.t = this.ac.currentTime - this.base; if (this.t >= this.dur) { if (this.loop) { this.seek(0); } else { this.t = this.dur; this.pause(); this.draw(); return; } } const k = new Set(); this.sync(this.p.clips, this.t, k); this.trim(k); this.draw(); this.raf = requestAnimationFrame(loop); }; loop(); }
 async startAudio() { const L = A.audible(this.p.clips), tok = this.tok = {}, near = L.filter(x => x.at + x.c.d > this.t); this.base = this.ac.currentTime - this.t; const add = (list) => { if (this.tok !== tok || !this.playing) return; const now = this.ac.currentTime; this.nodes = [...(this.nodes || []), ...A.schedule(this.ac, this.out(), list, now - this.base + .03, now + .03, L)]; }; await Promise.race([Promise.all(near.filter(x => x.at < this.t + 1).map(async x => { x.buf = await A.clipBuffer(x.c); x.ok = 1; })), new Promise(r => setTimeout(r, 1200))]); if (this.tok !== tok) return; this.base = this.ac.currentTime - this.t; add(near.filter(x => x.ok)); for (const x of near.filter(x => !x.ok).sort((a, b) => a.at - b.at)) A.clipBuffer(x.c).then(b => { x.buf = b; add([x]); }); }
 out() { if (!this.master) { this.master = this.ac.createDynamicsCompressor(); this.master.threshold.value = -3; this.master.ratio.value = 12; this.master.connect(this.ac.destination); } return this.master; }
 stopAudio() { this.tok = null; for (const n of this.nodes || []) { try { n.stop?.(); } catch { } n.disconnect(); } this.nodes = []; }
 pause() { this.playing = false; cancelAnimationFrame(this.raf); this.stopAudio(); this.vids.forEach(v => v.pause()); this.onstate?.(); this.later(); }
 snapshot(type = 'image/png') { return new Promise(r => this.cv.toBlob(r, type, .92)); }
 // ---- export ----
 async export(o, prog, sig) {
  this.pause(); const p = this.p, dur = o.to - o.from, ow = [this.cv.width, this.cv.height]; const fr = this.exp = new Map(), its = new Map(); let wl; window.AndroidApp?.keepOn(true); navigator.wakeLock?.request('screen').then(w => wl = w, () => { });
  try {
   this.size(o.res); const W = this.cv.width, H = this.cv.height, n = Math.max(1, Math.round(dur * o.fps)); await this.preload();
   const pull = async (cs, t) => { for (const c of cs) { if (c.hide) continue; const on = t >= c.s && t < c.s + c.d; if (c.type === 'comp') { if (on) await pull(c.clips, t - c.s); continue; } if (c.type !== 'video') continue; if (!on) { if (its.has(c.id) && t >= c.s + c.d) { const i = its.get(c.id); i.end?.(); its.delete(c.id); fr.delete(c.id); } continue; } if (!its.has(c.id)) its.set(c.id, await reader(c)); const f = await its.get(c.id).next(srcTime(c, t - c.s)); if (f) fr.set(c.id, f); } };
   if (o.fmt === 'gif') { const gm = await import('gifenc'), { GIFEncoder, quantize, applyPalette } = gm.quantize ? gm : gm.default; const g = (GIFEncoder || gm.default)(), c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const x = c2.getContext('2d', { willReadFrequently: true }); for (let i = 0; i < n; i++) { if (sig.stop) throw new Error('Cancelled'); const t = o.from + i / o.fps; await pull(p.clips, t); this.render(t); x.drawImage(this.cv, 0, 0); const d = x.getImageData(0, 0, W, H).data, pal = quantize(d, 256); g.writeFrame(applyPalette(d, pal), W, H, { palette: pal, delay: Math.round(1000 / o.fps) }); prog((i + 1) / n); await new Promise(r => setTimeout(r)); } g.finish(); return new Blob([g.bytes()], { type: 'image/gif' }); }
   const webm = o.fmt === 'webm', br = Math.round(o.mbps * 1e6), codecs = webm ? ['vp9', 'vp8', 'av1'] : o.fmt === 'hevc' ? ['hevc', 'avc', 'vp9'] : o.fmt === 'mov' ? ['avc', 'hevc'] : ['avc', 'hevc', 'vp9', 'av1']; let codec; for (const c of codecs) if (await canEncodeVideo(c, { width: W, height: H, bitrate: br })) { codec = c; break; }
   if (!codec) throw new Error(`This device cannot encode ${webm ? 'WebM' : 'MP4'} at ${W}×${H}. Try a lower resolution${webm ? ' or MP4' : ' or WebM'}.`);
   const format = webm ? new WebMOutputFormat() : o.fmt === 'mov' ? new MovOutputFormat({ fastStart: o.stream ? false : 'in-memory' }) : new Mp4OutputFormat({ fastStart: o.stream ? false : 'in-memory' }), target = o.stream ? new StreamTarget(o.stream, { chunked: true }) : new BufferTarget(), out = new Output({ format, target });
   const vs = new CanvasSource(this.cv, { codec, bitrate: br, keyFrameInterval: 2, latencyMode: 'quality', ...(o.alpha && webm ? { alpha: 'keep' } : {}) }); out.addVideoTrack(vs, { frameRate: o.fps });
   let mix = o.noaudio ? null : await A.mixdown(p.clips, this.dur, v => prog(v * .05, 'Mixing sound')); let as; if (mix) { if (!webm && !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 44100, bitrate: 192000 }))) (await import('@mediabunny/aac-encoder')).registerAacEncoder(); as = new AudioBufferSource({ codec: webm ? 'opus' : 'aac', bitrate: 192000 }); out.addAudioTrack(as); if (o.from > 0 || o.to < this.dur) { const a = Math.floor(o.from * 44100), len = Math.max(1, Math.floor(dur * 44100)), cut = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: 44100 }); for (let i = 0; i < 2; i++) cut.copyToChannel(mix.getChannelData(i).subarray(a, a + len), i); mix = cut; } }
   await out.start(); const SL = 44100; let ao = 0; const feed = async s => { while (mix && ao < mix.length && ao / 44100 < s) { const l = Math.min(SL, mix.length - ao), b = new AudioBuffer({ numberOfChannels: 2, length: l, sampleRate: 44100 }); for (let i = 0; i < 2; i++) b.copyToChannel(mix.getChannelData(i).subarray(ao, ao + l), i); await as.add(b); ao += l; } };
   const bg = p.bg; if (o.alpha && webm) p.bg = { t: 'none' };
   try { for (let i = 0; i < n; i++) { if (sig.stop) { await out.cancel(); throw new Error('Cancelled'); } const t = Math.min(o.from + i / o.fps, this.dur - .0005); await feed(i / o.fps + .5); await pull(p.clips, t); this.render(t); await vs.add(i / o.fps, 1 / o.fps); prog(.05 + .93 * (i + 1) / n, `Frame ${i + 1} of ${n}`); if (i % 6 === 0) await new Promise(r => setTimeout(r)); } await feed(1e9); } finally { p.bg = bg; }
   prog(.99, 'Finishing file'); await out.finalize(); return o.stream ? true : new Blob([target.buffer], { type: webm ? 'video/webm' : o.fmt === 'mov' ? 'video/quicktime' : 'video/mp4' });
  } finally { its.forEach(i => i.end?.()); this.exp = null; this.cv.width = ow[0]; this.cv.height = ow[1]; wl?.release?.(); window.AndroidApp?.keepOn(false); this.later(); }
 }
}
const ZERO = new Float32Array(17), BLACK = Float32Array.from(ZERO); BLACK[0] = -30;
export function curveBytes(cv) { const b = new Uint8Array(1024), f = (a, x) => { const p = x * (a.length - 1), i = Math.min(a.length - 2, p | 0), t = p - i, g = j => a[clamp(j, 0, a.length - 1)], m0 = (g(i + 1) - g(i - 1)) / 2, m1 = (g(i + 2) - g(i)) / 2; return (2 * t ** 3 - 3 * t * t + 1) * g(i) + (t ** 3 - 2 * t * t + t) * m0 + (-2 * t ** 3 + 3 * t * t) * g(i + 1) + (t ** 3 - t * t) * m1; }; for (let i = 0; i < 256; i++) { const m = clamp(f(cv.m, i / 255), 0, 1);['r', 'g', 'b'].forEach((k, j) => b[i * 4 + j] = clamp(f(cv[k], m), 0, 1) * 255); b[i * 4 + 3] = 255; } return b; }
function stabAt(c, s) { const a = c.stab, i = clamp((s - a.t0) * a.r, 0, a.d.length - 1), j = i | 0, k = Math.min(j + 1, a.d.length - 1), f = i - j; return [a.d[j][0] + (a.d[k][0] - a.d[j][0]) * f, a.d[j][1] + (a.d[k][1] - a.d[j][1]) * f]; }
const uf = new Map(); export async function userFont(id, name) { if (uf.has(id)) return; uf.set(id, 1); const m = await db.get('media', id); if (m) { const f = new FontFace(name, await m.blob.arrayBuffer()); await f.load(); document.fonts.add(f); } }
// Exact-frame reader; falls back to a hidden video element when the codec has no decoder
export async function reader(c, opt = {}) {
 const m = await getMedia(c.m); try { const inp = new Input({ source: new BlobSource(m.blob), formats: ALL_FORMATS }), tr = await inp.getPrimaryVideoTrack(); if (tr && await tr.canDecode()) { const sink = new CanvasSink(tr, { poolSize: 4, ...opt }), t0 = await tr.getFirstTimestamp(), E = 1e-4; let it, cur, nxt, back = [], b0 = 1e9;
  const from = async t => { await it?.return(); it = sink.canvases(t); cur = (await it.next()).value; nxt = (await it.next()).value; };
  const copy = f => { const c = document.createElement('canvas'); c.width = f.canvas.width; c.height = f.canvas.height; c.getContext('2d').drawImage(f.canvas, 0, 0); return [f.timestamp, c]; };
  return { next: async t => { t = Math.max(t0, t);
    if (c.rev) { if (t < b0 || !back.length || t > back.at(-1)[0] + .5) { b0 = Math.max(t0, t - .5); back = []; for await (const f of sink.canvases(b0, t + .001)) back.push(copy(f)); } return (back.findLast(x => x[0] <= t + E) || back[0])?.[1]; }
    if (!cur || t < cur.timestamp - E || nxt && t > nxt.timestamp + 2) await from(t); while (nxt && nxt.timestamp <= t + E) { cur = nxt; nxt = (await it.next()).value; } return cur?.canvas; }, end: () => { it?.return(); back = []; inp.dispose?.(); } }; } } catch (e) { console.warn('reader', e.message); }
 const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = m.url; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('This phone cannot read ' + (m.name || 'a clip'))); }); return { next: t => new Promise(ok => { if (Math.abs(v.currentTime - t) < .002) return ok(v); const k = setTimeout(() => ok(v), 3000); v.onseeked = () => { clearTimeout(k); ok(v); }; v.currentTime = t; }), end: () => { v.removeAttribute('src'); v.load(); } };
}
export async function probe(blob) { const inp = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }), v = await inp.getPrimaryVideoTrack(), a = await inp.getPrimaryAudioTrack(); return { d: await inp.computeDuration(), w: v?.displayWidth, h: v?.displayHeight, v: !!v, a: !!a }; }
