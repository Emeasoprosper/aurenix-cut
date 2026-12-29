// Project model, keyframes, easing, safe expressions, animation presets, storage.
import { moves, combos } from './fx3.js';
export const uid = () => Math.random().toString(36).slice(2, 10);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const DEF = { x: 0, y: 0, scale: 100, sx: 100, sy: 100, rot: 0, rx: 0, ry: 0, z: 0, ax: 0, ay: 0, op: 100, vol: 100, rad: 0,
 whi: 0, blk: 0, dhz: 0, gam: 0, gr: 0, gg: 0, gb: 0, cla: 0, bri: 0, con: 0, sat: 0, exp: 0, temp: 0, tint: 0, hue: 0, hi: 0, sh: 0, fade: 0, vib: 0, sr: 0, sg: 0, sb: 0, hr: 0, hg: 0, hb: 0, sharp: 0, vig: 0, grain: 0, fs: 100,
 mx: 0, my: 0, mw: 60, mh: 60, mr: 0, mf: 5, trim: 100, reveal: 100, q0x: 0, q0y: 0, q1x: 0, q1y: 0, q2x: 0, q2y: 0, q3x: 0, q3y: 0, mc: 0, body: 60 };
const bz = (x1, y1, x2, y2) => x => { let u = x, X = 1; const at = u => { const v = 1 - u; return 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u - x; }; for (let i = 0; i < 8; i++) { const v = 1 - u, d = 3 * v * v * x1 + 6 * v * u * (x2 - x1) + 3 * u * u * (1 - x2); X = at(u); if (Math.abs(X) < 1e-5 || !d) break; u = clamp(u - X / d, 0, 1); } if (Math.abs(at(u)) > 1e-4) { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { u = (lo + hi) / 2; if (at(u) < 0) lo = u; else hi = u; } } const v = 1 - u; return 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u; };
const bounce = x => { const n = 7.5625, d = 2.75; return x < 1 / d ? n * x * x : x < 2 / d ? n * (x -= 1.5 / d) * x + .75 : x < 2.5 / d ? n * (x -= 2.25 / d) * x + .9375 : n * (x -= 2.625 / d) * x + .984375; };
export const EASE = { linear: x => x, ease: bz(.33, 0, .67, 1), in: bz(.55, 0, 1, .45), out: bz(0, .55, .45, 1), snap: bz(.9, 0, .1, 1), over: bz(.34, 1.56, .64, 1), bounce, elastic: x => x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (-10 * x) * Math.sin((x * 10 - .75) * 2.0944) + 1, hold: x => x < 1 ? 0 : 1 };
export const EASE_LABEL = { linear: 'Linear', ease: 'Easy ease', in: 'Ease in', out: 'Ease out', snap: 'Snappy', over: 'Overshoot', bounce: 'Bounce', elastic: 'Elastic', hold: 'Hold' };
// 'bounce@.2:.7' is the part of a bounce between those two moments, used when a clip is cut in the middle of one
const easef = e => { if (Array.isArray(e)) return bz(...e); if (EASE[e]) return EASE[e]; const m = /^(\w+)@([\d.]+):([\d.]+)$/.exec(e), f = m && EASE[m[1]]; if (!f) return EASE.linear; const a = +m[2], b = +m[3], p = f(a), q = f(b) - p || 1; return x => (f(a + (b - a) * x) - p) / q; };
export function kfAt(ks, t) {
 if (t <= ks[0][0]) return ks[0][1]; const n = ks.length; if (t >= ks[n - 1][0]) return ks[n - 1][1];
 let i = 0; while (ks[i + 1][0] <= t) i++; const [a, v, e] = ks[i], [b, w] = ks[i + 1]; return v + (w - v) * easef(e)((t - a) / (b - a));
}
// Cut a keyframe list at time t. Both halves together move exactly like the whole did, whatever the easing.
const BZP = { linear: [1 / 3, 1 / 3, 2 / 3, 2 / 3], ease: [.33, 0, .67, 1], in: [.55, 0, 1, .45], out: [0, .55, .45, 1], snap: [.9, 0, .1, 1], over: [.34, 1.56, .64, 1] };
export function cutKeys(ks, t) {
 const v = kfAt(ks, t), sh = q => [q[0] - t, ...q.slice(1)], i = ks.findLastIndex(q => q[0] <= t + 1e-6), a = ks[i], b = ks[i + 1]; if (!a) return [[], ks.map(sh), v]; if (!b) return [ks.map(q => [...q]), [], v]; if (t - a[0] < .002) return [ks.slice(0, i + 1).map(q => [...q]), ks.slice(i).map(sh), v];
 const L = ks.slice(0, i).map(q => [...q]), R = ks.slice(i + 1).map(sh), e = a[2], w = b[0] - a[0], x = (t - a[0]) / w, dv = b[1] - a[1], P = Array.isArray(e) ? e : BZP[e] || (EASE[e] || /@/.test(e) ? null : BZP.linear);
 if (e === 'hold') return [[...L, [...a], [t, v, 'hold']], [[0, v, 'hold'], ...R], v];
 if (P) { let lo = 0, hi = 1; const at = (u, p, q) => 3 * (1 - u) ** 2 * u * p + 3 * (1 - u) * u * u * q + u ** 3; for (let n = 0; n < 40; n++) { const m = (lo + hi) / 2; if (at(m, P[0], P[2]) < x) lo = m; else hi = m; } const u = (lo + hi) / 2, mx = (p, q) => p + (q - p) * u, half = k => { const [p, q] = [P[k], P[k + 2]], A = mx(0, p), B = mx(p, q), C = mx(q, 1), D = mx(A, B), E = mx(B, C); return [A, D, mx(D, E), E, C]; }, X = half(0), Y = half(1);
  if (Math.abs(Y[2]) > .004 && Math.abs(1 - Y[2]) > .004) { const l = [X[0] / X[2], Y[0] / Y[2], X[1] / X[2], Y[1] / Y[2]], r = [(X[3] - X[2]) / (1 - X[2]), (Y[3] - Y[2]) / (1 - Y[2]), (X[4] - X[2]) / (1 - X[2]), (Y[4] - Y[2]) / (1 - Y[2])]; return [[...L, [a[0], a[1], l], [t, v, 'linear']], [[0, v, r], ...R], v]; } }
 if (typeof e === 'string') { const m = /^(\w+)@([\d.]+):([\d.]+)$/.exec(e), n = m ? m[1] : e, p = m ? +m[2] : 0, q = m ? +m[3] : 1, z = p + (q - p) * x, f = EASE[n]; if (f && Math.abs(f(z) - f(p)) > .004 && Math.abs(f(q) - f(z)) > .004) return [[...L, [a[0], a[1], `${n}@${+p.toFixed(5)}:${+z.toFixed(5)}`], [t, v, 'linear']], [[0, v, `${n}@${+z.toFixed(5)}:${+q.toFixed(5)}`], ...R], v]; }
 // Anything else becomes short straight steps
 const f = easef(e), step = (p, q, o) => Array.from({ length: 30 }, (_, n) => { const z = p + (q - p) * n / 30; return [a[0] + z * w - o, a[1] + dv * f(z), 'linear']; });
 return [[...L, ...step(0, x, 0), [t, v, 'linear']], [...step(x, 1, t), ...R], v];
}
// c.pf (and pf on effects and animations) says which part of the original a spliced piece is, so long effects carry on instead of starting again
export const part = (pf, d, tl) => { if (!pf) return [tl, d]; const D = d / Math.max(.001, pf[1] - pf[0]); return [tl + pf[0] * D, D]; };
export const cutPart = (pf, x) => { const [a, b] = pf || [0, 1], m = a + (b - a) * x; return [[a, m], [m, b]]; };
// ---- expressions: a tiny parser, so a shared project can never run code ----
const h = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const noise1 = x => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return (h(i) + (h(i + 1) - h(i)) * k) * 2 - 1; };
const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, min: Math.min, max: Math.max, floor: Math.floor, round: Math.round, sqrt: Math.sqrt, pow: Math.pow, sign: Math.sign, clamp, mod: (a, b) => a - b * Math.floor(a / b), random: (a = 1, b) => 0 };
const cache = new Map();
export function compile(src) {
 if (cache.has(src)) return cache.get(src);
 const tk = src.match(/\d*\.?\d+|[a-zA-Z_]\w*|[-+*/%^(),]|\S/g) || []; let i = 0;
 const peek = () => tk[i], eat = x => { if (tk[i] !== x) throw new Error(`Expected ${x}`); i++; };
 const atom = () => {
  const k = tk[i++]; if (k === undefined) throw new Error('Unfinished expression');
  if (k === '(') { const e = add(); eat(')'); return e; } if (k === '-') { const e = pw(); return c => -e(c); }
  if (/^[\d.]/.test(k)) { const n = +k; return () => n; }
  if (/^[a-z]/i.test(k)) {
   if (peek() === '(') { i++; const a = []; if (peek() !== ')') { a.push(add()); while (peek() === ',') { i++; a.push(add()); } } eat(')');
    if (k === 'wiggle') return c => c.value + noise1(c.time * a[0](c) + c.seed) * a[1](c);
    if (k === 'loopOut') return c => c.loop(0); if (k === 'pingpong') return c => c.loop(1);
    if (k === 'linear' || k === 'ease') return c => { const [t, t1, t2, v1, v2] = a.map(f => f(c)), p = clamp((t - t1) / (t2 - t1 || 1), 0, 1); return v1 + (v2 - v1) * (k === 'ease' ? EASE.ease(p) : p); };
    if (k === 'random') return c => h(Math.floor(c.time * 30) + c.seed) * (a[0] ? a[0](c) : 1);
    if (!Object.hasOwn(FN, k)) throw new Error(`Unknown function ${k}`); const f = FN[k]; return c => f(...a.map(x => x(c))); }
   if (!['time', 'value', 'index', 'dur', 'pi', 'beat'].includes(k)) throw new Error(`Unknown word ${k}`); return c => c[k];
  }
  throw new Error(`Unexpected ${k}`);
 };
 const pw = () => { const a = atom(); if (peek() === '^') { i++; const b = pw(); return c => a(c) ** b(c); } return a; };
 const mul = () => { let a = pw(); while ('*/%'.includes(peek() || '#')) { const o = tk[i++], l = a, r = pw(); a = o === '*' ? c => l(c) * r(c) : o === '/' ? c => l(c) / (r(c) || 1e-9) : c => l(c) % r(c); } return a; };
 const add = () => { let a = mul(); while ('+-'.includes(peek() || '#')) { const o = tk[i++], l = a, r = mul(); a = o === '+' ? c => l(c) + r(c) : c => l(c) - r(c); } return a; };
 const e = add(); if (i < tk.length) throw new Error(`Unexpected ${tk[i]}`); cache.set(src, e); return e;
}
const seedOf = s => { let n = 0; for (const c of s) n = (n * 31 + c.charCodeAt(0)) % 9973; return n; };
export function val(c, k, t) {
 const base = c.p[k] ?? DEF[k] ?? 0, ks = c.k && c.k[k]; let v = ks && ks.length ? kfAt(ks, t) : base;
 const x = c.ex && c.ex[k];
 if (x) try { v = compile(x)({ time: part(c.pf, c.d, t)[0], value: v, dur: part(c.pf, c.d, t)[1], index: c.tr || 0, pi: Math.PI, beat: Math.exp(-(t * 2 % 1) * 5), seed: seedOf(c.id + k),
  loop: m => { if (!ks || ks.length < 2) return v; const a = ks[0][0], L = ks[ks.length - 1][0] - a; let u = (t - a) / L; if (u < 0) return v; u = m ? 1 - Math.abs(u % 2 - 1) : u % 1; return kfAt(ks, a + u * L); } }); if (!isFinite(v)) v = base; } catch { }
 return v;
}
export function setKf(c, k, t, v, e) { c.k ||= {}; const a = c.k[k] ||= []; t = Math.round(t * 1000) / 1000; const i = a.findIndex(x => Math.abs(x[0] - t) < .02); if (i >= 0) a[i] = [a[i][0], v, e || a[i][2]]; else { a.push([t, v, e || 'ease']); a.sort((x, y) => x[0] - y[0]); } }
// The four corners of a rectangle mask, in the clip's own size (0 to 1, y down): top left, top right, bottom right, bottom left.
// Each corner can be pulled away from the plain rectangle by q0x..q3y, given in percent of the clip.
export const QK = [0, 1, 2, 3].flatMap(i => [`q${i}x`, `q${i}y`]);
export const freeCorners = (c, t) => QK.some(k => c.k?.[k]?.length || c.p[k] || c.ex?.[k]) && QK.some(k => Math.abs(val(c, k, t)) > .02);
export function quad(c, t, g) { const v = k => val(c, k, t), a = v('mw') / 200 * g.w, b = v('mh') / 200 * g.h, r = v('mr') / 57.2958, cs = Math.cos(r), sn = Math.sin(r); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y], i) => { const X = x * a + v(`q${i}x`) / 100 * g.w, Y = y * b + v(`q${i}y`) / 100 * g.h; return [.5 + (v('mx') / 100 * g.w + X * cs + Y * sn) / g.w, .5 + (v('my') / 100 * g.h - X * sn + Y * cs) / g.h]; }); }
// ---- speed curves ----
export const CURVES = { montage: ['Montage', [1, 1, 4, 4, .5, .5, 1]], hero: ['Hero', [1, 3, .4, .4, 3, 1, 1]], bullet: ['Bullet', [5, 5, .4, .4, .4, 5, 5]], jump: ['Jump cut', [1, 1, 6, 6, 6, 1, 1]], flashin: ['Flash in', [6, 5, 2, 1, 1, 1, 1]], flashout: ['Flash out', [1, 1, 1, 1, 2, 5, 6]] };
const N = 120;
export function curveTab(cv) { const k = cv.join(); if (cache.has('c' + k)) return cache.get('c' + k); const s = [0]; let a = 0; for (let i = 0; i < N; i++) { const x = (i + .5) / N * (cv.length - 1), j = Math.floor(x), f = EASE.ease(x - j); a += cv[j] + (cv[Math.min(j + 1, cv.length - 1)] - cv[j]) * f; s.push(a); } const r = { mean: a / N, s: s.map(v => v / a) }; cache.set('c' + k, r); return r; }
// The two halves of a speed curve. x is where the cut is, 0 to 1. The numbers are scaled so each half lasts exactly as long as it did.
export function cutCurve(cv, x) { const n = cv.length - 1, at = u => { const z = clamp(u, 0, 1) * n, j = Math.min(n - 1, Math.floor(z)); return cv[j] + (cv[j + 1] - cv[j]) * EASE.ease(z - j); }, T = curveTab(cv), s = x * N, i = Math.min(N - 1, Math.floor(s)), u = T.s[i] + (T.s[i + 1] - T.s[i]) * (s - i), mk = (a, b, k) => { const L = Array.from({ length: 7 }, (_, q) => at(a + (b - a) * q / 6)), r = k * T.mean / (b - a) / curveTab(L).mean; return L.map(v => v * r); }; return { u, a: mk(0, x, u), b: mk(x, 1, 1 - u) }; }
export const isAV = c => c.type === 'video' || c.type === 'audio';
// Seconds of real footage in a clip. c.x is how much longer it was dragged; that part repeats or plays back and forth.
export const baseDur = c => Math.max(.05, (c.out - c.in) / (c.curve ? curveTab(c.curve).mean : c.speed || 1));
export function fixDur(c) { if (isAV(c)) { if (!(c.x > .02)) delete c.x; c.d = baseDur(c) + (c.x || 0); } return c; }
// Where we are inside the repeat: [local time, going backwards?]
export function fold(c, tl) { if (!c.x) return [tl, false]; const b = baseDur(c); if (tl < b) return [tl, false]; if (c.lp === 'hold') return [b - .001, false]; const n = Math.floor(tl / b), q = tl - n * b; return c.lp === 'loop' || n % 2 === 0 ? [q, false] : [b - q, true]; }
export function srcTime(c, tl) {
 const b = c.x ? baseDur(c) : c.d; if (c.x) tl = fold(c, tl)[0];
 let u = clamp(tl / b, 0, 1); if (c.curve) { const s = curveTab(c.curve).s, x = u * N, i = Math.min(N - 1, Math.floor(x)); u = s[i] + (s[i + 1] - s[i]) * (x - i); }
 if (c.rev) u = 1 - u; return c.in + u * (c.out - c.in);
}
export const rateAt = (c, tl) => c.x && tl >= baseDur(c) ? (c.lp === 'loop' ? rateAt({ ...c, x: 0, d: baseDur(c) }, fold(c, tl)[0]) : 0) : c.curve ? (srcTime({ ...c, rev: 0 }, tl + .02) - srcTime({ ...c, rev: 0 }, tl - .02)) / (Math.min(c.d, tl + .02) - Math.max(0, tl - .02)) : c.speed || 1;
// ---- timeline ----
export function layout(cs) {
 let t = 0; const main = cs.filter(c => c.tr === 0);
 main.forEach((c, i) => { fixDur(c); c.s = t; const n = main[i + 1]; c.td = n && c.trn ? Math.min(c.trn.d, c.d * .9, n.d * .9) : 0; if (n && c.trn && n.d) fixDur(n), c.td = Math.min(c.trn.d, c.d * .45, n.d * .45); t += c.d - c.td; });
 cs.forEach(c => { if (c.tr !== 0) { fixDur(c); if (c.s < 0) c.s = 0; } }); return cs;
}
export const total = cs => cs.reduce((m, c) => Math.max(m, c.s + c.d), 0);
export const newProject = (w = 1080, h = 1920) => ({ id: uid(), v: 1, name: 'Untitled', w, h, fps: 30, bg: { t: 'color', c: '#000000' }, clips: [], marks: [], at: Date.now(), made: Date.now() });
export const newClip = (type, o = {}) => ({ id: uid(), type, tr: 1, s: 0, d: 3, p: {}, k: {}, ...o });
// ---- motion presets: id -> [label, fn(q)] where q 0 = fully hidden, 1 = settled ----
const E = EASE;
const PL = (x, y) => q => { const e = 1 - (1 - q) ** 4, w = Math.sin(Math.min(1, q * 1.6) * Math.PI); return { x: x * (1 - e), y: y * (1 - e), sx: 1 + Math.abs(x) / 100 * w * .35, sy: 1 + Math.abs(y) / 100 * w * .35, fx: ['motion', x ? w * .5 : 0] }; };
export const ANIM = {
 pullL: ['Pull left', PL(110, 0)], pullR: ['Pull right', PL(-110, 0)], pullU: ['Pull up', PL(0, 110)], pullD: ['Pull down', PL(0, -110)], pullTL: ['Pull top left', PL(110, 110)], pullTR: ['Pull top right', PL(-110, 110)], pullBL: ['Pull bottom left', PL(110, -110)], pullBR: ['Pull bottom right', PL(-110, -110)],
 fade: ['Fade', q => ({ op: q })], zoomin: ['Zoom in', q => ({ op: Math.min(1, q * 2), scale: .3 + .7 * E.out(q) })], zoomout: ['Zoom out', q => ({ op: Math.min(1, q * 2), scale: 2.2 - 1.2 * E.out(q) })],
 left: ['From left', q => ({ x: -110 * (1 - E.out(q)) })], right: ['From right', q => ({ x: 110 * (1 - E.out(q)) })], up: ['Slide up', q => ({ y: 110 * (1 - E.out(q)) })], down: ['Slide down', q => ({ y: -110 * (1 - E.out(q)) })],
 pop: ['Pop', q => ({ op: Math.min(1, q * 4), scale: Math.max(.01, E.over(q)) })], bounce: ['Bounce', q => ({ y: -90 * (1 - E.bounce(q)) })], elastic: ['Elastic', q => ({ scale: Math.max(.01, E.elastic(q)) })],
 spin: ['Spin', q => ({ op: Math.min(1, q * 2), rot: -360 * (1 - E.out(q)), scale: .2 + .8 * E.out(q) })], swing: ['Swing', q => ({ rot: Math.sin(q * 12) * 25 * (1 - q), op: Math.min(1, q * 3) })],
 flipx: ['Flip', q => ({ ry: 95 * (1 - E.out(q)), op: Math.min(1, q * 3) })], flipy: ['Flip up', q => ({ rx: -95 * (1 - E.out(q)), op: Math.min(1, q * 3) })], door: ['3D door', q => ({ ry: -80 * (1 - E.out(q)), x: -50 * (1 - E.out(q)), op: Math.min(1, q * 2) })],
 blur: ['Blur in', q => ({ op: q, fx: ['blur', (1 - q) * .8] })], glitch: ['Glitch', q => ({ op: Math.min(1, q * 3), fx: ['glitch', 1 - q] })], pixel: ['Pixel', q => ({ op: Math.min(1, q * 3), fx: ['pixel', 1 - q] })], whip: ['Whip', q => ({ x: 120 * (1 - E.snap(q)), fx: ['motion', Math.sin(q * Math.PI)] })], shaky: ['Shake in', q => ({ op: Math.min(1, q * 3), fx: ['shake', 1 - q] })],
 burn: ['Burn in', q => ({ op: Math.min(1, q * 2.5), fx: ['fire', (1 - q) * 1] })], stretchx: ['Stretch wide', q => ({ op: Math.min(1, q * 3), sx: 1 + 2 * (1 - E.over(q)), sy: Math.max(.05, E.over(q)) })], stretchy: ['Stretch tall', q => ({ op: Math.min(1, q * 3), sy: 1 + 2 * (1 - E.over(q)), sx: Math.max(.05, E.over(q)) })], squash: ['Drop and squash', q => { const l = Math.min(1, q / .5), s = q > .5 ? Math.sin((q - .5) * 12) * .3 * (1 - q) * 2 : 0; return { y: -110 * (1 - l * l), sx: 1 + s, sy: 1 - s }; }], roll: ['Roll in', q => ({ x: -110 * (1 - E.out(q)), rot: -360 * (1 - E.out(q)) })], tumble: ['3D tumble', q => ({ rx: 180 * (1 - E.out(q)), ry: 90 * (1 - E.out(q)), op: Math.min(1, q * 3), scale: .5 + .5 * E.out(q) })], slam: ['Slam', q => ({ scale: 4 - 3 * E.in(Math.min(1, q * 1.7)), op: Math.min(1, q * 4), x: q > .6 ? noise1(q * 60) * (1 - q) * 6 : 0, y: q > .6 ? noise1(q * 60 + 9) * (1 - q) * 6 : 0 })], wipesh: ['Wave in', q => ({ op: Math.min(1, q * 2), fx: ['wave', (1 - q) * 1] })], zoomfx: ['Speed zoom', q => ({ op: Math.min(1, q * 2), scale: .4 + .6 * E.out(q), fx: ['zoomblur', (1 - q) * 1] })], neonin: ['Flicker on', q => ({ op: q > .8 ? 1 : noise1(q * 40) > -.1 ? .3 + q : 0, fx: ['glow', (1 - q)] })]
};
export const LOOPS = {
 pulse: ['Pulse', t => ({ scale: 1 + .08 * Math.sin(t * 6.28) })], beat: ['Heartbeat', t => ({ scale: 1 + .18 * Math.exp(-(t % 1) * 6) })], float: ['Float', t => ({ y: 3 * Math.sin(t * 3.14) })], sway: ['Sway', t => ({ rot: 6 * Math.sin(t * 4) })], spin: ['Spin', t => ({ rot: t * 180 })], spin3d: ['3D turn', t => ({ ry: t * 180 })],
 jitter: ['Jitter', t => ({ x: noise1(t * 14), y: noise1(t * 14 + 50), rot: noise1(t * 12 + 9) * 2 })], blink: ['Blink', t => ({ op: t % 1 < .5 ? 1 : 0 })], zoomslow: ['Slow zoom', t => ({ scale: 1 + t * .05 })], pan: ['Slow pan', t => ({ scale: 1.2, x: -8 + t * 3 })], shake: ['Hard shake', t => ({ x: noise1(t * 30) * 2.4, y: noise1(t * 30 + 7) * 2.4, scale: 1.06 })],
 bouncy: ['Bouncing ball', t => { const b = Math.abs(Math.sin(t * 4)); return { y: -9 * b, sx: 1 + .14 * (b < .25 ? 1 - b * 4 : 0), sy: 1 - .16 * (b < .25 ? 1 - b * 4 : 0) }; }], jelly: ['Jelly', t => { const w = Math.sin(t * 9) * .09; return { sx: 1 + w, sy: 1 - w }; }], pendulum: ['Pendulum', t => ({ rot: 16 * Math.sin(t * 2.4), x: 3 * Math.sin(t * 2.4) })], orbit: ['Circle round', t => ({ x: 6 * Math.cos(t * 2.4), y: 4 * Math.sin(t * 2.4) })], wobble3d: ['3D sway', t => ({ ry: 28 * Math.sin(t * 2), rx: 9 * Math.cos(t * 1.6) })], tada: ['Ta-da', t => { const q = t % 1.6; return q < .8 ? { rot: Math.sin(q * 40) * 5 * (1 - q / .8), scale: 1 + .12 * Math.sin(q / .8 * Math.PI) } : {}; }], onfire: ['On fire', t => ({ fx: ['fire', .75] })], glowl: ['Glow pulse', t => ({ fx: ['glow', .35 + .3 * Math.sin(t * 5)] })], glitchl: ['Glitch', t => ({ fx: ['glitch', t % 1.4 < .4 ? .8 : 0] })], pulls: ['Pull side to side', t => ({ x: 16 * Math.sign(Math.sin(t * 2.6)) * (1 - (1 - Math.min(1, Math.abs(Math.sin(t * 2.6)) * 2)) ** 3) })]
};
Object.assign(ANIM, moves(E));
// ---- one move over the whole clip ----
export const COMBOS = combos(E, noise1);
export function animMods(c, tl) {
 const m = { x: 0, y: 0, scale: 1, rot: 0, rx: 0, ry: 0, op: 1, sx: 1, sy: 1, fx: [] }; const a = c.an; if (!a) return m;
 let TT, DD; const add = o => { if (!o) return; for (const k in o) if (k === 'fx') { for (const f of Array.isArray(o.fx[0]) ? o.fx : [o.fx]) if (f[1] > .005) m.fx.push([f[0], f[1], TT ?? tl, DD ?? c.d]); } else if (k === 'scale' || k === 'op' || k === 'sx' || k === 'sy') m[k] *= o[k]; else m[k] += o[k]; };
 if (a.in && tl < a.in[1] && ANIM[a.in[0]]) add(ANIM[a.in[0]][1](clamp(tl / a.in[1], 0, 1)));
 if (a.out && tl > c.d - a.out[1] && ANIM[a.out[0]]) add(ANIM[a.out[0]][1](clamp((c.d - tl) / a.out[1], 0, 1)));
 if (a.combo && COMBOS[a.combo[0]]) { const [T, D] = [TT, DD] = part(a.combo[2], c.d, tl); add(COMBOS[a.combo[0]][1](clamp(T / Math.max(.05, D), 0, 1), T * (a.combo[1] || 1), D)); }
 if (a.loop && LOOPS[a.loop[0]]) { [TT, DD] = part(a.loop[2], c.d, tl); add(LOOPS[a.loop[0]][1](TT * (a.loop[1] || 1))); } return m;
}
// ---- IndexedDB ----
let dbp; const open = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('aurenix-cut', 1); r.onupgradeneeded = () => { for (const s of ['projects', 'media', 'kv']) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (s, m, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(s, m), r = f(t.objectStore(s)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); };
export const db = { get: (s, k) => tx(s, 'readonly', o => o.get(k)), put: (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)), del: (s, k) => tx(s, 'readwrite', o => o.delete(k)), all: s => tx(s, 'readonly', o => o.getAll()), keys: s => tx(s, 'readonly', o => o.getAllKeys()) };
export const flat = cs => cs.flatMap(c => c.type === 'comp' ? [c, ...flat(c.clips)] : [c]);
// Media used by a project: clips, fonts and LUTs
export const mediaIds = p => [...new Set([...flat(p.clips).flatMap(c => [c.m, c.lut, c.tx?.fontM, c.seg?.k]).filter(Boolean), ...(p.bin || [])])];
// One file that carries the project and all of its media between phone and computer
export async function pack(p) { const ms = (await Promise.all(mediaIds(p).map(i => db.get('media', i)))).filter(Boolean); const head = new TextEncoder().encode(JSON.stringify({ app: 'aurenix-cut', p, m: ms.map(({ blob, ...r }) => ({ ...r, size: blob.size, mime: blob.type })) })); return new Blob([new Uint32Array([0x54554341, head.length]), head, ...ms.map(m => m.blob)], { type: 'application/octet-stream' }); }
export async function unpack(f) {
 const [mg, n] = new Uint32Array(await f.slice(0, 8).arrayBuffer()); if (mg !== 0x54554341) throw new Error('That is not an Aurenix Cut project file');
 const j = JSON.parse(await f.slice(8, 8 + n).text()); let o = 8 + n;
 for (const { size, mime, ...r } of j.m) { await db.put('media', r.id, { ...r, blob: new Blob([await f.slice(o, o + size).arrayBuffer()], { type: mime }) }); o += size; }
 j.p.id = uid(); j.p.at = Date.now(); await db.put('projects', j.p.id, j.p); return j.p;
}
export function parseSrt(s) { return s.replace(/\r/g, '').split(/\n\n+/).map(b => { const m = b.match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)[^\n]*\n([\s\S]+)/); if (!m) return; const t = i => +m[i] * 3600 + +m[i + 1] * 60 + +m[i + 2] + +m[i + 3] / 1000; return { s: t(1), e: t(5), text: m[9].replace(/<[^>]+>/g, '').trim() }; }).filter(Boolean); }
export function toSrt(cs) { const f = t => new Date(t * 1000).toISOString().slice(11, 23).replace('.', ','); return cs.map((c, i) => `${i + 1}\n${f(c.s)} --> ${f(c.s + c.d)}\n${c.tx.t}\n`).join('\n'); }
export function parseCube(s) { let n = 0; const d = []; for (const l of s.split('\n')) { const m = l.match(/^LUT_3D_SIZE\s+(\d+)/); if (m) n = +m[1]; else if (/^\s*[-\d.]/.test(l)) { const v = l.trim().split(/\s+/).map(Number); if (v.length === 3) d.push(...v.map(x => Math.round(clamp(x, 0, 1) * 255)), 255); } } if (!n || d.length !== n ** 3 * 4) throw new Error('This .cube file is not a 3D LUT'); return { n, d }; }

// From a point on the screen (-1..1) back to a point on a flat layer (-1..1), through any turn or 3D tilt
export function unproject(M, x, y) { const a = M.m11 - x * M.m14, b = M.m21 - x * M.m24, e = x * M.m44 - M.m41, c = M.m12 - y * M.m14, d = M.m22 - y * M.m24, f = y * M.m44 - M.m42, D = a * d - b * c || 1e-9; return [(e * d - b * f) / D, (a * f - e * c) / D]; }

// ---- beats on a sound ----
// c.bt = { on, m: 1 strong beats | 2 every beat, a: every beat found (seconds in the file), k: which one is the first strong beat, add, del }
const fileBeats = B => { const A = (B.a || []).filter((_, i) => B.m === 2 || (i - (B.k || 0)) % 4 === 0), near = (l, t) => l?.some(x => Math.abs(x - t) < .03); return [...(B.on ? A.filter(t => !near(B.del, t)) : []), ...(B.add || [])].sort((a, b) => a - b); };
export function localOf(c, s) { const b = baseDur(c); if (!c.curve) return (c.rev ? c.out - s : s - c.in) / (c.speed || 1); if (s < c.in || s > c.out) return -1; const q = { ...c, x: 0, d: b }; let a = 0, z = b; for (let i = 0; i < 22; i++) { const m = (a + z) / 2; if ((srcTime(q, m) < s) !== !!c.rev) a = m; else z = m; } return a; }
export function clipBeats(c) { if (!c.bt) return []; const b = baseDur(c), L = fileBeats(c.bt).map(s => localOf(c, s)).filter(t => t >= -.005 && t < b).map(t => Math.max(0, t)); if (!c.x || c.lp === 'hold') return L.sort((x, y) => x - y); const o = []; for (let i = 0; i * b < c.d; i++) for (const t of L) { const q = i * b + (c.lp === 'loop' || i % 2 === 0 ? t : b - t); if (q < c.d) o.push(q); } return o.sort((x, y) => x - y); }
export const beatTimes = p => { const o = [...(p.marks || [])]; for (const c of p.clips) if (c.bt && isAV(c)) for (const t of clipBeats(c)) o.push(c.s + t); o.sort((a, b) => a - b); return o.filter((t, i) => !i || t - o[i - 1] > .03); };
