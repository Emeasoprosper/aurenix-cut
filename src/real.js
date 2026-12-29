// Real filmed clips. They download once when tapped, so the app stays small. [file, name, kind, author, licence, page]
// light = filmed on black, mixes with Screen. hand = on green, keyed out. clip = a full picture.
import * as C from './core.js';
import { S, cs, now, off, commit, place, addMedia, clipOf, sync } from './editor.js';
import { toast } from './ui.js';
const AT = 'https://cdn.jsdelivr.net/gh/Emeasoprosper/aurenix-cut@b8dea44623630a79176f173214482a44db9f43ab/clips/';
export const REAL = [
 ["smoke", "Smoke puff", "light", "Dan Leuthner", "CC BY 3.0", "https://commons.wikimedia.org/wiki/File:Dust_explosion_demonstration.webm"],
 ["fireburst", "Fire burst", "light", "Dan Leuthner", "CC BY 3.0", "https://commons.wikimedia.org/wiki/File:Dust_explosion_demonstration.webm"],
 ["campfire", "Flames", "light", "01x07x2022000", "CC0", "https://commons.wikimedia.org/wiki/File:Burning_PET_bottle.ogv"],
 ["candle", "Candle", "light", "Jahobr", "CC0", "https://commons.wikimedia.org/wiki/File:White_candle_video.webm"],
 ["sparkler", "Sparkler", "light", "Nesnad", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Senkohanabi-2016-8-20.ogv"],
 ["goldfirework", "Gold firework", "light", "PantheraLeo1359531", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Hofer_Volksfest_bei_Nacht_mit_Feuerwerk_20250726_C1593.webm"],
 ["fireworks", "Fireworks", "light", "PantheraLeo1359531", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Hofer_Volksfest_bei_Nacht_mit_Feuerwerk_20250726_C1595.webm"],
 ["finale", "Big finale", "light", "Michael Rivera", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Valdosta_Fireworks_finale_July_4_2026.webm"],
 ["glass", "Breaking glass", "light", "Trevor Cox", "CC BY 3.0", "https://commons.wikimedia.org/wiki/File:Breaking_glass_with_sound.webm"],
 ["snap", "Hand snap", "hand", "Mx. Granger", "CC0", "https://commons.wikimedia.org/wiki/File:Snapping_fingers.ogv"],
 ["typing", "Hands typing", "clip", "C40115", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Hunt_and_peck_typing_%E2%80%94_Monkeytype_benchmark.webm"],
 ["waterfall", "Waterfall", "clip", "CorraleH", "CC0", "https://commons.wikimedia.org/wiki/File:Waterfall_in_Huascar%C3%A1n_National_Park_-_Peru.webm"],
 ["puddles", "Rain on water", "clip", "Beachfront", "CC BY 3.0", "https://commons.wikimedia.org/wiki/File:Raindrops_Videvo.webm"],
 ["surf", "Sea waves", "clip", "Joyce Cory", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Roiling_sea_in_Montana_de_Oro_State_Park.webm"],
 ["droplet", "Bouncing drop", "clip", "Rahil.valani", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Superwalking_droplet.webm.480p.vp9_(1).webm"],
 ["steam", "Steam cloud", "clip", "G. Edward Johnson", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Ledge_Geyser_2019-07-15_15-02-58.webm"],
 ["sunset", "Sunset sky", "clip", "Johann Mynhardt", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Free_HD_stock_video_-_time_lapse_clouds_with_sun_rays.webm"],
 ["cloudrise", "Growing cloud", "clip", "John Fowler", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Clouds_time_lapse.webm"],
 ["bubblefilm", "Soap colours", "clip", "Alexander Klepnev", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:%D0%A2%D0%BE%D0%BD%D0%BA%D0%B0%D1%8F_%D0%BF%D0%BB%D0%B5%D0%BD%D0%BA%D0%B0_%D0%BC%D1%8B%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE_%D0%BF%D1%83%D0%B7%D1%8B%D1%80%D1%8F_4.webm"]
];
export const file = async id => { const u = AT + id + '.mp4', box = await caches.open('ac-real').catch(() => null), old = await box?.match(u); if (old) return old.blob(); let r; try { r = await fetch(u); } catch { throw new Error('This clip downloads the first time. Check your data and try again.'); } if (!r.ok) throw new Error('That clip could not be downloaded. Try again soon.'); const b = await r.blob(); await box?.put(u, new Response(b)).catch(() => { }); return b; };
export async function addReal(id, b, snap) {
 const r = REAL.find(x => x[0] === id), [, name, kind, by, lic, page] = r; b.set(.3, 'Downloading'); const m = await addMedia(new File([await file(id)], name + '.mp4', { type: 'video/mp4' })), credit = `“${name}” from a video by ${by}, ${lic}, ${page}`; m.credit = credit; await C.db.put('media', m.id, m); if (!/^CC0/.test(lic) && !(S.p.credits ||= []).includes(credit)) S.p.credits.push(credit);
 const c = clipOf(m, { name, fit: 'cover', mute: 1 }); let t = now(); c.p ||= {}; c.k ||= {};
 if (kind === 'light') c.bm = 2;
 if (kind === 'hand') { c.key = { c: '#00ff00', s: 48, f: 16, d: 100 }; c.fit = 'contain'; c.out = c.in + 1; C.fixDur(c); c.crop = [0, 0, 1, .97]; const sc = 1.25, high = Math.min(S.p.w / (m.w), S.p.h / (m.h * .97)) * m.h * .97 * sc / S.p.h; c.p.x = 0; c.p.scale = sc * 100; c.p.y = (1 - Math.min(1, high)) * 50; c.an = { in: ['up', .25], out: ['up', .2] }; const v = cs().filter(x => x.tr === 0), i = v.slice(0, -1).map((x, i) => [Math.abs(x.s + x.d - now()), i]).sort((a, b) => a[0] - b[0])[0]; if (i) { const a = v[i[1]]; a.trn = { id: 'white', d: .3 }; C.layout(cs()); t = Math.max(0, a.s + a.d - a.td / 2 - .78); } }
 const main = kind === 'clip' && !cs().some(x => x.tr === 0); if (main) { c.tr = 0; c.s = 0; C.fixDur(c); cs().push(c); C.layout(cs()); t = 0; } else place(c, t);
 if (kind === 'hand') { place(clipOf(await snap(), { name: 'Finger snap', role: 'sfx' }), t + .78); }
 S.sel = c.id; commit(); S.e.seek(Math.max(0, t + off())); sync(true); toast(kind === 'hand' && !cs().some(x => x.trn) ? 'Added. With two clips, the snap lands on the change.' : 'Added at the line. Drag it, resize it or change its blend.');
}
