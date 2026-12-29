// Basic drawing for computers where the browser gives no graphics chip (WebGL2). Same calls as the Renderer in gl.js, but on
// plain 2D canvases. Cutting, words, stickers, moves, blends, masks, colour, green screen and saving work. The special effects do not.
import { GK, FILTERS } from './gl.js'; import { shapePath } from './draw.js';
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const BM = ['source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'lighter', 'difference', 'exclusion', 'hard-light', 'soft-light', 'color-dodge', 'color-burn', 'difference', 'color'];
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), css = (c, a = 1) => `rgba(${c.slice(0, 3).map(v => Math.round(v * 255)).join()},${a})`;
const smooth = (a, b, x) => { const t = cl((x - a) / (b - a || 1e-6)); return t * t * (3 - 2 * t); };
// The colour sliders, as close as a canvas filter gets
const I = Object.fromEntries(GK.map((k, i) => [k, i]));
const look = (g, k = 1) => { const v = n => (g[I[n]] || 0) * k; if (v('bri') < -5) return 'brightness(0)'; const o = [], b = (1 + v('bri') * .5) * 2 ** (v('exp') * 1.2) * (1 + (v('hi') + v('sh') + v('whi')) * .12), c = 1 + v('con') * .7 - v('fade') * .3, s = 1 + v('sat') + v('vib') * .6; if (Math.abs(b - 1) > .01) o.push(`brightness(${cl(b, 0, 4).toFixed(3)})`); if (Math.abs(c - 1) > .01) o.push(`contrast(${cl(c, 0, 4).toFixed(3)})`); if (Math.abs(s - 1) > .01) o.push(`saturate(${cl(s, 0, 4).toFixed(3)})`); if (v('hue')) o.push(`hue-rotate(${(v('hue') * 180).toFixed(0)}deg)`); return o.join(' '); };
// Warmth, tint and split tones, as a thin sheet of colour laid over
const wash = (g, k) => { const v = n => (g[I[n]] || 0) * k, r = v('temp') * .3 + v('tint') * .12 + (v('sr') + v('hr') + v('gr')) * .3, gr = -v('tint') * .2 + (v('sg') + v('hg') + v('gg')) * .3, b = -v('temp') * .3 + v('tint') * .12 + (v('sb') + v('hb') + v('gb')) * .3, m = Math.max(Math.abs(r), Math.abs(gr), Math.abs(b)); return m < .02 ? null : [[.5 + r / m / 2, .5 + gr / m / 2, .5 + b / m / 2], cl(m, 0, .6)]; };
export class Flat {
 constructor(canvas) { this.flat = true; this.canvas = canvas; this.x = canvas.getContext('2d'); this.inv = false; this.gl = { isContextLost: () => false, getExtension: () => null }; this.init(); }
 init() { this.free = []; this.tex = new Map(); this.blank = this.mk(1, 1); }
 mk(w, h) { const c = mk(w, h); return { c, x: c.getContext('2d'), w: c.width, h: c.height }; }
 get(w, h) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); const i = this.free.findIndex(f => f.w === w && f.h === h); let r; if (i >= 0) r = this.free.splice(i, 1)[0]; else { if (this.free.length > 8) this.free.shift(); r = this.mk(w, h); } this.clear(r); return r; }
 put(r) { if (r) this.free.push(r); }
 on(t) { const x = t ? t.x : this.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; return [x, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height]; }
 clear(r, c) { const [x, w, h] = this.on(r); x.clearRect(0, 0, w, h); if (c) { x.fillStyle = css(c); x.fillRect(0, 0, w, h); } }
 upload(key, src, w, h, ver) { let r = this.tex.get(key); if (r && ver !== undefined && r.ver === ver) return r; if (!r) { r = {}; this.tex.set(key, r); if (this.tex.size > 40) this.tex.delete(this.tex.keys().next().value); } r.c = src; r.w = w; r.h = h; r.ver = ver; r.up = true; return r; }
 data(key, d, w, h, ch, ver) { let r = this.tex.get(key); if (r && ver !== undefined && r.ver === ver) return r; r = { raw: d, w, h, ch, ver }; this.tex.set(key, r); if (ch === 1) { r.c = mk(w, h); const g = r.c.getContext('2d'), m = g.createImageData(w, h); for (let i = 0; i < w * h; i++) m.data[i * 4 + 3] = d[i]; g.putImageData(m, 0, 0); } return r; }
 lut(key, cube) { return this.tex.get(key) || (this.tex.set(key, { cube }), this.tex.get(key)); }
 check() { }
 source(s, w, h, d, U) {
  const r = this.get(w, h), x = r.x, [a, b, c, e] = U.crop, sx = a * s.w, sy = (1 - e) * s.h, sw = (c - a) * s.w, sh = (e - b) * s.h, f = [U.Fs > 0 && look(U.F, U.Fs), look(U.A)].filter(Boolean).join(' '), has = k => d.includes(k);
  const paint = (g, fl) => { g.save(); if (U.flip[0] || U.flip[1]) { g.translate(U.flip[0] ? r.w : 0, U.flip[1] ? r.h : 0); g.scale(U.flip[0] ? -1 : 1, U.flip[1] ? -1 : 1); } g.filter = fl || 'none'; try { g.drawImage(s.c, sx, sy, sw, sh, 0, 0, r.w, r.h); } catch { } g.restore(); };
  paint(x, f); for (const [g, k] of [[U.Fs > 0 && U.F, U.Fs], [U.A, 1]]) { const q = g && wash(g, k); if (q) { x.globalCompositeOperation = 'soft-light'; const t = this.get(w, h); t.x.drawImage(r.c, 0, 0); t.x.globalCompositeOperation = 'source-in'; t.x.fillStyle = css(q[0], q[1] * 1.6); t.x.fillRect(0, 0, r.w, r.h); x.drawImage(t.c, 0, 0); x.globalCompositeOperation = 'source-over'; this.on(t); this.put(t); } }
  if (has('KEY') || has('CURVE') || has('LUT')) this.dots(r, has, U);
  if (has('SEG') && U.G?.c) { const mode = Math.round(U.segm || 0), m = this.get(w, h), cut = this.get(w, h); m.x.filter = `blur(${Math.max(1, r.w / 400)}px)`; m.x.save(); if (U.flip[0]) { m.x.translate(r.w, 0); m.x.scale(-1, 1); } if (U.flip[1]) { m.x.translate(0, r.h); m.x.scale(1, -1); } const G = U.G.c; m.x.drawImage(G, a * G.width, (1 - e) * G.height, (c - a) * G.width, (e - b) * G.height, 0, 0, r.w, r.h); m.x.restore(); m.x.filter = 'none';
   cut.x.drawImage(r.c, 0, 0); cut.x.globalCompositeOperation = 'source-in'; if (mode === 4) { cut.x.fillStyle = css(U.segc); cut.x.fillRect(0, 0, r.w, r.h); cut.x.globalCompositeOperation = 'source-over'; } cut.x.globalCompositeOperation = 'destination-in'; cut.x.drawImage(m.c, 0, 0);
   x.clearRect(0, 0, r.w, r.h); if (mode === 1) paint(x, `${f} blur(${r.w * .02}px)`); if (mode === 2) { x.fillStyle = css(U.segc); x.fillRect(0, 0, r.w, r.h); } if (mode === 3) paint(x, `${f} grayscale(1)`); if (mode === 4) paint(x, f); if (mode === 5) paint(x, `${f} brightness(.2)`);
   if (U.segl?.[3] > 0) { const l = this.get(w, h); l.x.drawImage(m.c, 0, 0); l.x.globalCompositeOperation = 'source-in'; l.x.fillStyle = css(U.segl); l.x.fillRect(0, 0, r.w, r.h); const R = U.segl[3] * .03 * r.h; for (let i = 0; i < 12; i++) x.drawImage(l.c, Math.cos(i * .5236) * R, Math.sin(i * .5236) * R); this.on(l); this.put(l); }
   x.drawImage(cut.c, 0, 0); for (const q of [m, cut]) { this.on(q); this.put(q); } }
  if (U.vig > 0) { const g = x.createRadialGradient(r.w / 2, r.h / 2, Math.min(r.w, r.h) * .25, r.w / 2, r.h / 2, Math.hypot(r.w, r.h) / 2); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${cl(U.vig)})`); x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, r.w, r.h); x.globalCompositeOperation = 'source-over'; }
  return r;
 }
 // Green screen, curves and colour tables, worked out dot by dot
 dots(r, has, U) {
  const x = r.x, m = x.getImageData(0, 0, r.w, r.h), p = m.data, K = has('KEY'), C = has('CURVE') && U.C.raw, L = has('LUT') && U.L.cube, uv = (a, b, c) => [-.169 * a - .331 * b + .5 * c, .5 * a - .419 * b - .081 * c], [k0, k1] = K ? uv(...U.kc) : [], e0 = K && U.kp[0] * .45, e1 = K && e0 + U.kp[1] * .3 + .005, e2 = K && e0 + U.kp[2] * .5 + .01, n = L && L.n, la = U.la;
  for (let i = 0; i < p.length; i += 4) { if (!p[i + 3]) continue; let a = p[i], b = p[i + 1], c = p[i + 2];
   if (K) { const u = (-.169 * a - .331 * b + .5 * c) / 255 - k0, v = (.5 * a - .419 * b - .081 * c) / 255 - k1, D = Math.sqrt(u * u + v * v); if (D < e2) { const s = 1 - smooth(e0, e2, D), y = a * .299 + b * .587 + c * .114; a += (y - a) * s; b += (y - b) * s; c += (y - c) * s; } p[i + 3] *= smooth(e0, e1, D); }
   if (L) { const j = (Math.round(c / 255 * (n - 1)) * n * n + Math.round(b / 255 * (n - 1)) * n + Math.round(a / 255 * (n - 1))) * 4; a += (L.d[j] - a) * la; b += (L.d[j + 1] - b) * la; c += (L.d[j + 2] - c) * la; }
   if (C) { a = C[(a | 0) * 4]; b = C[(b | 0) * 4 + 1]; c = C[(c | 0) * 4 + 2]; } p[i] = a; p[i + 1] = b; p[i + 2] = c; }
  x.putImageData(m, 0, 0); if (K && U.kb?.[3]) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = css(U.kb); x.fillRect(0, 0, r.w, r.h); x.globalCompositeOperation = 'source-over'; }
 }
 effect(id, s, amt) { if (!/blur/i.test(id) || amt < .01) return s; const r = this.get(s.w, s.h); r.x.filter = `blur(${(amt * Math.min(s.w, s.h) * .06).toFixed(1)}px)`; r.x.drawImage(s.c, 0, 0); r.x.filter = 'none'; this.put(s); return r; }
 mixfx(A, B, m) { const r = this.get(B.w, B.h); r.x.drawImage(A.c, 0, 0); r.x.globalAlpha = m; r.x.drawImage(B.c, 0, 0); this.on(r); if (A !== B) this.put(A); this.put(B); return r; }
 // Slides slide, wipes wipe, and everything else melts from one picture into the next
 trans(id, A, B, p) { const r = this.get(A.w, A.h), x = r.x, e = p * p * (3 - 2 * p), m = /(L|R|U|D)$/.exec(id)?.[1], dx = m === 'L' ? -1 : m === 'R' ? 1 : 0, dy = m === 'U' ? -1 : m === 'D' ? 1 : 0; if (m) { x.drawImage(A.c, dx * e * A.w, dy * e * A.h); x.drawImage(B.c, dx * (e - 1) * A.w, dy * (e - 1) * A.h); } else { x.globalAlpha = 1 - e; x.drawImage(A.c, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = e; x.drawImage(B.c, 0, 0); this.on(r); } return r; }
 layer(s, target, U, blend = 1) {
  const [x, W, H] = this.on(target); let c = s.c, w = s.w, h = s.h, tmp; const [zw, zh] = U.sz || [w, h];
  if (U.rad > 0 || U.mt > 0) { tmp = this.get(w, h); const g = tmp.x, kx = w / zw, ky = h / zh; g.drawImage(c, 0, 0, w, h);
   if (U.rad > 0) { g.globalCompositeOperation = 'destination-in'; g.beginPath(); const R = U.rad * Math.min(zw, zh) / 2; g.scale(kx, ky); g.roundRect(0, 0, zw, zh, R); g.setTransform(1, 0, 0, 1, 0, 0); g.fill(); g.globalCompositeOperation = 'source-over'; }
   if (U.mt > 0) this.mask(tmp, U, zw, zh, kx, ky); if (U.dk) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${U.dk})`; g.fillRect(0, 0, w, h); } this.on(tmp); c = tmp.c; }
  x.globalAlpha = cl(U.a ?? 1); if (blend === 2) x.globalCompositeOperation = 'lighter'; x.imageSmoothingQuality = 'high';
  if (U.M) { const M = U.M, at = (a, b) => { const q = a * M[3] + b * M[7] + M[15] || 1; return [((a * M[0] + b * M[4] + M[12]) / q + 1) / 2 * W, (1 - (a * M[1] + b * M[5] + M[13]) / q) / 2 * H]; }, o = at(0, 0), l = at(-1, 0), r = at(1, 0), t = at(0, 1), b = at(0, -1); x.setTransform((r[0] - l[0]) / w, (r[1] - l[1]) / w, (b[0] - t[0]) / h, (b[1] - t[1]) / h, o[0], o[1]); x.drawImage(c, -w / 2, -h / 2, w, h); if (U.dk && !tmp) { x.globalAlpha *= U.dk; x.fillStyle = '#000'; x.fillRect(-w / 2, -h / 2, w, h); } } else x.drawImage(c, 0, 0, W, H);
  this.on(target); this.put(tmp);
 }
 mask(t, U, zw, zh, kx, ky) {
  const m = this.get(t.w, t.h), g = m.x, [mx, my, mw, mh] = U.mp, [rot, fe, inv] = U.mq, S = Math.min(zw, zh); g.filter = fe > .005 ? `blur(${(fe * S * .2 * kx).toFixed(1)}px)` : 'none'; g.beginPath(); g.scale(kx, ky);
  if (U.mt === 7) { for (let i = 0; i < U.np; i++) g[i ? 'lineTo' : 'moveTo']((U.pt[i * 2] / U.pw[0] + .5) * zw, (.5 - U.pt[i * 2 + 1] / U.pw[1]) * zh); g.closePath(); }
  else { g.translate((.5 + mx) * zw, (.5 - my) * zh); g.rotate(rot); const a = mw * zw / 2, b = mh * zh / 2, F = 3 * (zw + zh); if (U.mt === 1) g.rect(-F, -F, 2 * F, F); else if (U.mt === 2) g.rect(-F, -b, 2 * F, 2 * b); else if (U.mt === 3) g.ellipse(0, 0, Math.max(1, a), Math.max(1, b), 0, 0, 7); else if (U.mt === 4) g.roundRect(-a, -b, 2 * a, 2 * b, (U.mc || 0) * Math.min(a, b)); else { g.translate(-a, -a); shapePath(g, U.mt === 5 ? 'heart' : 'star', 2 * a, 2 * a); } }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fill(); g.filter = 'none'; t.x.globalCompositeOperation = inv > .5 ? 'destination-out' : 'destination-in'; t.x.drawImage(m.c, 0, 0); t.x.globalCompositeOperation = 'source-over'; this.on(m); this.put(m);
 }
 copy(s, target, a = 1, blend) { const [x, W, H] = this.on(target); if (!blend) x.clearRect(0, 0, W, H); x.globalAlpha = a; if (blend === 2) x.globalCompositeOperation = 'lighter'; x.drawImage(s.c, 0, 0, W, H); this.on(target); }
 comp(s, back, bm, X, xm) { const r = this.get(back.w, back.h), x = r.x; if (xm > 0 && X) { const q = this.get(s.w, s.h); if (xm < 3) q.x.drawImage(X.c, 0, 0); else { const m = X.x.getImageData(0, 0, X.w, X.h), p = m.data; for (let i = 0; i < p.length; i += 4) p[i + 3] = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) * p[i + 3] / 255; q.x.putImageData(m, 0, 0); } s.x.globalCompositeOperation = xm === 2 || xm === 4 ? 'destination-out' : 'destination-in'; s.x.drawImage(q.c, 0, 0); this.on(s); this.put(q); } x.drawImage(back.c, 0, 0); x.globalCompositeOperation = BM[bm] || 'source-over'; x.drawImage(s.c, 0, 0); this.on(r); this.put(back); return r; }
 blit(x, w, h) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.drawImage(this.canvas, 0, 0, w, h); }
}
