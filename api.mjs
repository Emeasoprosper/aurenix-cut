// results/stub.mjs
var get = async () => null;
var put = async () => ({});
var head = async () => null;

// api/[name].js
import { createHash, createHmac, createPublicKey, createVerify, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
var FILE = "state.json";
var fresh = () => ({ auth: null, key: randomBytes(32).toString("hex"), msg: "", links: {}, d: {}, fb: [] });
async function read(file = FILE, first = fresh) {
  const r = await get(file, { access: "private", useCache: false });
  if (!r || !r.stream) return [first(), null];
  return [JSON.parse(await new Response(r.stream).text()), r.blob.etag];
}
var version = async (file) => {
  try {
    return (await head(file)).etag.replace(/^W\//, "");
  } catch (e) {
    if (e?.constructor?.name === "BlobNotFoundError" || /does not exist/i.test(e?.message || "")) return null;
    throw e;
  }
};
async function change(fn, file = FILE, first = fresh) {
  for (let i = 0; ; i++) {
    try {
      const etag = await version(file), [s, had] = await read(file, first);
      if (!!etag !== (had !== null)) throw new Error("The saved file is not ready");
      const out = await fn(s);
      await put(file, JSON.stringify(s), { access: "private", contentType: "application/json", addRandomSuffix: false, ...etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false } });
      return out;
    } catch (e) {
      if (i > 4) throw e;
      await new Promise((r) => setTimeout(r, 80 + Math.random() * 300));
    }
  }
}
var hash = (p, salt = randomBytes(16).toString("hex")) => salt + ":" + scryptSync(p, salt, 48).toString("hex");
var same = (a, b) => {
  a = Buffer.from(a);
  b = Buffer.from(b);
  return a.length === b.length && timingSafeEqual(a, b);
};
var check = (p, h) => !!h && same(hash(String(p), h.split(":")[0]), h);
var sign = (s, exp) => `${exp}.${createHmac("sha256", s.key + s.auth).update(String(exp)).digest("hex")}`;
var authed = (s, req) => {
  const c = /(?:^|; )acs=([^;]+)/.exec(req.headers.cookie || "")?.[1];
  if (!c || !s.auth) return false;
  const e = +c.split(".")[0];
  return e > Date.now() && same(c, sign(s, e));
};
var cookie = (res, v, age) => res.setHeader("Set-Cookie", `acs=${v}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`);
var login = (res, s) => {
  const e = Date.now() + 12096e5;
  cookie(res, sign(s, e), 1209600);
};
var fail = (res, c, error) => res.status(c).json({ error });
var tries = /* @__PURE__ */ new Map();
var slow = (req) => {
  const k = String(req.headers["x-forwarded-for"] || "").split(",")[0], t = tries.get(k) || [0, 0];
  if (Date.now() - t[1] > 9e5) t[0] = 0;
  t[0]++;
  t[1] = Date.now();
  tries.set(k, t);
  return t[0] > 8;
};
var who = (s, req) => createHmac("sha256", s.key).update(String(req.headers["x-forwarded-for"] || "").split(",")[0]).digest("hex").slice(0, 16);
var locked = (s, k) => (s.bad?.[k]?.[1] || 0) > Date.now();
var miss = (s, k) => {
  const b = s.bad ||= {};
  for (const x in b) if (b[x][1] < Date.now() - 864e5) delete b[x];
  if (!b[k] && Object.keys(b).length > 500) return;
  const c = (b[k]?.[0] || 0) + 1;
  b[k] = [c, Date.now() + (c < 5 ? 0 : Math.min(864e5, 6e4 * 2 ** (c - 5)))];
};
var burst = /* @__PURE__ */ new Map();
var flood = (req, max) => {
  const k = String(req.headers["x-forwarded-for"] || "").split(",")[0] + req.query.name, t = burst.get(k) || [0, Date.now()];
  if (Date.now() - t[1] > 6e4) {
    t[0] = 0;
    t[1] = Date.now();
  }
  t[0]++;
  burst.set(k, t);
  if (burst.size > 5e3) burst.clear();
  return t[0] > max;
};
var b64 = (s) => Buffer.from(String(s), "base64url");
var json = (s) => JSON.parse(b64(s).toString());
var certs = { at: 0, keys: [] };
var GID = process.env.GOOGLE_CLIENT_ID || "915891276587-2dt3qol92bmie83mfqj9nstebftjeiop.apps.googleusercontent.com";
async function googleUser(token, nonce) {
  const id = GID;
  if (!id) throw 0;
  const [h, p, g, x] = String(token).split(".");
  if (!g || x) throw 0;
  const H = json(h), P = json(p);
  if (H.alg !== "RS256") throw 0;
  if (Date.now() - certs.at > 36e5 || !certs.keys.some((k2) => k2.kid === H.kid)) {
    const r = await fetch(!process.env.VERCEL && process.env.GOOGLE_CERTS_TEST || "https://www.googleapis.com/oauth2/v3/certs");
    certs = { at: Date.now(), keys: (await r.json()).keys };
  }
  const k = certs.keys.find((k2) => k2.kid === H.kid);
  if (!k) throw 0;
  if (!createVerify("RSA-SHA256").update(h + "." + p).verify(createPublicKey({ key: k, format: "jwk" }), b64(g))) throw 0;
  const t = Date.now() / 1e3;
  if (P.aud !== id || !["accounts.google.com", "https://accounts.google.com"].includes(P.iss) || P.exp < t - 30 || P.iat > t + 300 || !P.sub || !nonce || P.nonce !== nonce) throw 0;
  return { sub: P.sub, n: String(P.given_name || P.name || "Editor").slice(0, 40) };
}
var seal = (s, o, use) => {
  const p = Buffer.from(JSON.stringify({ ...o, use })).toString("base64url");
  return p + "." + createHmac("sha256", s.key + ":" + use).update(p).digest("base64url");
};
var unseal = (s, t, use) => {
  const [p, g, x] = String(t || "").split(".");
  if (!g || x || !same(g, createHmac("sha256", s.key + ":" + use).update(p).digest("base64url"))) return null;
  const o = json(p);
  return o.use === use && o.exp > Date.now() ? o : null;
};
var uidOf = (s, sub) => createHmac("sha256", s.key + ":u").update(sub).digest("hex").slice(0, 16);
var userOf = (s, req) => unseal(s, /^Bearer (\S+)$/.exec(req.headers.authorization || "")?.[1], "app");
var CFILE = "community.json";
var cfresh = () => ({ t: [], ban: [] });
var KEYS = /^[A-Za-z][\w]{0,23}$/;
var clean = (v, k = 0) => {
  if (k > 7) return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 1e3) / 1e3 : 0;
  if (typeof v === "boolean" || v === null) return v;
  if (typeof v === "string") return v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, 300);
  if (Array.isArray(v)) return v.slice(0, 80).map((x) => clean(x, k + 1));
  if (typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([q]) => KEYS.test(q) && q !== "constructor" && q !== "prototype").slice(0, 60).map(([q, x]) => [q, clean(x, k + 1)]));
  return null;
};
var APPS = ["session", "community", "publish", "like", "report", "unpublish"];
var RUDE = /https?:|www\.|\b\d{10,}\b|\b(fuck|shit|bitch|nigg|cunt|porn|xxx|nude|rape|kill yourself)/i;
var SOCIAL = { whatsapp: /^(wa\.me|(www\.|chat\.|api\.)?whatsapp\.com)$/, instagram: /^(www\.)?instagram\.com$/, tiktok: /^((www|vm)\.)?tiktok\.com$/, facebook: /^((www|m|web)\.)?(facebook\.com|fb\.com)$/, x: /^(www\.)?(x|twitter)\.com$/, youtube: /^((www|m)\.)?(youtube\.com|youtu\.be)$/, linkedin: /^([a-z]{2,3}\.)?linkedin\.com$/, telegram: /^(t\.me|telegram\.me)$/, website: /./ };
var n = (v, m = 1e6) => Math.max(0, Math.min(m, Math.floor(+v) || 0));
var str = (v, m) => String(v ?? "").slice(0, m);
var HOSTS = /^(?:[\w-]+\.)*(?:freesound\.org|jamendo\.com|wikimedia\.org|staticflickr\.com|flickr\.com|openverse\.org|rawpixel\.com|archive\.org|stocksnap\.io)$/;
var vt;
var vc;
var vkey = async () => {
  if (vt && vt.till > Date.now()) return vt.t ? { Authorization: `Bearer ${vt.t}` } : {};
  if (!vc || vc.at < Date.now() - 6e5) {
    const [s] = await read();
    vc = { at: Date.now(), id: process.env.OPENVERSE_ID || s.ov?.id, k: process.env.OPENVERSE_SECRET || s.ov?.k };
  }
  if (!vc.id || !vc.k) {
    vt = { till: Date.now() + 6e5 };
    return {};
  }
  const r = await fetch("https://api.openverse.org/v1/auth_tokens/token/", { method: "POST", headers: UA, body: new URLSearchParams({ grant_type: "client_credentials", client_id: vc.id, client_secret: vc.k }), signal: AbortSignal.timeout(6e3) }).catch(() => null);
  if (!r?.ok) {
    console.warn("openverse token", r?.status);
    vt = { till: Date.now() + 3e5 };
    return {};
  }
  const j = await r.json();
  vt = { t: j.access_token, till: Date.now() + (j.expires_in - 60) * 1e3 };
  return { Authorization: `Bearer ${vt.t}` };
};
async function joinLibrary(email) {
  const r = await fetch("https://api.openverse.org/v1/auth_tokens/register/", { method: "POST", headers: { ...UA, "Content-Type": "application/json" }, body: JSON.stringify({ name: `Aurenix Cut ${randomBytes(3).toString("hex")}`, description: "Free video editor. People search openly licensed music, sounds and pictures for their edits. https://aurenix-cut.vercel.app", email }), signal: AbortSignal.timeout(9e3) }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.client_id || !j.client_secret) {
    console.warn("openverse register", r.status);
    throw new Error(r.status === 429 ? "Openverse is busy. Try again tomorrow." : "Openverse did not accept that. Check the email and try again.");
  }
  return { id: j.client_id, k: j.client_secret, at: Date.now(), to: email.replace(/^(.).*(@.*)$/, "$1\u2026$2") };
}
var ok = (u) => {
  try {
    return HOSTS.test(new URL(u).hostname);
  } catch {
    return false;
  }
};
var UA = { "User-Agent": "AurenixCut/1.0" };
async function verse(type, q, kind, page) {
  const u = new URL(`https://api.openverse.org/v1/${type}/`);
  for (const [k, v] of Object.entries({ q, page, page_size: 20, license_type: "commercial,modification", ...kind === "music" ? { length: "short,medium,long" } : kind === "sfx" ? { source: "freesound", length: "shortest,short" } : {} })) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { ...UA, ...await vkey().catch(() => ({})) } });
  if (!r.ok) {
    console.warn("openverse", r.status, (await r.text()).slice(0, 200));
    throw 0;
  }
  const j = await r.json();
  return { total: j.result_count || 0, more: page < Math.min(12, j.page_count || 1), results: j.results.filter((x) => !/^LL-Q\d/.test(x.title || "") && ok(x.url)).map((x) => ({ title: str(x.title || "Untitled", 80), by: str(x.creator || "Unknown", 50), lic: `${x.license === "cc0" || x.license === "pdm" ? "" : "CC "}${x.license.toUpperCase()}`, url: x.url, dur: x.duration ? x.duration / 1e3 : 0, thumb: type === "images" ? x.thumbnail : null, credit: `\u201C${str(x.title || "Untitled", 80)}\u201D by ${str(x.creator || "Unknown", 50)}, ${x.license.toUpperCase()} ${x.license_version || ""}, ${x.foreign_landing_url}` })) };
}
var songs = async (q, page) => {
  const [a, b] = await Promise.allSettled([verse("audio", q, "music", page), newest(q, page)]).then((l) => l.map((x) => x.status === "fulfilled" ? x.value : (console.warn("songs", String(x.reason).slice(0, 160)), null)));
  const all = [a, b].filter(Boolean);
  if (!all.length) throw 0;
  const out = [], n2 = Math.max(...all.map((x) => x.results.length));
  for (let i = 0; i < n2; i++) for (const x of all) if (x.results[i]) out.push(x.results[i]);
  return { total: all.reduce((s, x) => s + x.total, 0), more: all.some((x) => x.more), results: out };
};
var LIC = /creativecommons\.org\/(?:licenses\/(by|by-sa)\/([\d.]+)|publicdomain\/(zero)\/)/;
var CRUDE = /gore|porn|nazi|rape|hitler|fuck|bitch|nigg|satan|kill|murder|slut|whore/i;
async function newest(q, page) {
  const or = q.includes("|") ? " OR " : " AND ", w = (q.match(/[\p{L}\p{N}]+/gu) || []).slice(0, 5).map((x) => x.toLowerCase()), Q = `collection:netlabels AND mediatype:audio AND licenseurl:(*licenses\\/by\\/* OR *licenses\\/by-sa\\/* OR *publicdomain\\/zero*)${w.length ? ` AND (subject:(${w.join(or)}) OR title:(${w.join(or)}))` : ' AND NOT subject:(metal OR noise OR drone OR "AI-Assisted" OR experimental)'}`, u = new URL("https://archive.org/advancedsearch.php");
  for (const [k, v] of [["q", Q], ["fl[]", "identifier"], ["fl[]", "title"], ["fl[]", "creator"], ["fl[]", "licenseurl"], ["fl[]", "publicdate"], ["sort[]", "publicdate desc"], ["rows", "200"], ["page", String(page)], ["output", "json"]]) u.searchParams.append(k, v);
  const r = await fetch(u, { headers: UA });
  if (!r.ok) throw 0;
  const j = (await r.json()).response, one = (v) => str(Array.isArray(v) ? v[0] : v || "", 80);
  const seen = {}, sets = await Promise.all(j.docs.filter((d) => LIC.test(one(d.licenseurl)) && /^[\w.-]{1,120}$/.test(d.identifier) && !CRUDE.test(one(d.title) + one(d.creator)) && !(seen[one(d.creator)] = (seen[one(d.creator)] || 0) + 1, seen[one(d.creator)] > 1)).slice(0, 12).map(async (d) => {
    try {
      const m = await (await fetch(`https://archive.org/metadata/${d.identifier}/files`, { headers: UA, signal: AbortSignal.timeout(6e3) })).json(), l = one(d.licenseurl).match(LIC), lic = l[3] ? "CC0" : `CC ${l[1].toUpperCase()}`, by = one(d.creator) || "Unknown";
      return m.result.filter((f) => /mp3/i.test(f.format || "") && /\.mp3$/i.test(f.name) && +f.size < 38e6 && !/_64kb|_vbr\.m3u|sample/i.test(f.name)).slice(0, 4).map((f) => {
        const sec = String(f.length || 0).split(":").reduce((a, b) => a * 60 + +b, 0) || 0, t = str(f.title || f.name.split("/").pop().replace(/\.mp3$/i, ""), 80);
        return { title: t, by: str(f.artist || by, 50), lic, date: String(d.publicdate || "").slice(0, 10), dur: sec, url: `https://archive.org/download/${d.identifier}/${f.name.split("/").map(encodeURIComponent).join("/")}`, credit: `\u201C${t}\u201D by ${str(f.artist || by, 50)}, ${lic} ${l[2] || ""}, https://archive.org/details/${d.identifier}` };
      }).filter((x) => !CRUDE.test(x.title));
    } catch {
      return [];
    }
  }));
  return { total: j.numFound || 0, more: j.start + 200 < j.numFound && page < 60, results: sets.flat() };
}
var config = { maxDuration: 60 };
async function handler(req, res) {
  const { name } = req.query, b = req.body && typeof req.body === "object" ? req.body : {};
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (["config", "sync", "search", "media", ...APPS].includes(name)) {
    res.setHeader("Access-Control-Allow-Origin", "https://appassets.androidplatform.net");
    res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
    if (req.method === "OPTIONS") return res.status(204).end();
  }
  try {
    const post = ["sync", "setup", "login", "logout", "announce", "links", "password", "google", "session", "publish", "like", "report", "unpublish", "moderate", "library"].includes(name);
    if (post && req.method !== "POST") return fail(res, 405, "Use POST");
    if (+req.headers["content-length"] > 6e4) return fail(res, 413, "Too big");
    if (flood(req, { sync: 12, search: 40, media: 60, config: 60, publish: 4, like: 30, report: 6, google: 10, session: 10 }[name] || 40)) return fail(res, 429, "Too many requests. Wait a minute.");
    if (post && name !== "sync" && !APPS.includes(name)) {
      let o;
      try {
        o = new URL(req.headers.origin).host;
      } catch {
      }
      if (o !== req.headers.host) return fail(res, 403, "Open the owner page to do that");
    }
    if (name === "config") {
      const [s] = await read();
      res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
      return res.json({ msg: s.msg, links: s.links || {}, gid: GID });
    }
    if (name === "sync") {
      if (!/^[0-9a-f-]{36}$/.test(b.id || "")) return fail(res, 400, "Bad request");
      const ok2 = await change((s) => {
        const o = Object.hasOwn(s.d, b.id) ? s.d[b.id] : null;
        if (!o && Object.keys(s.d).length >= 2e4) return false;
        const plat = ["Android", "iPhone/iPad", "Windows", "Mac", "Linux"].includes(b.plat) ? b.plat : "Other";
        if (b.opens !== void 0) s.d[b.id] = { first: o?.first || Math.min(Date.now(), n(b.first, 1e14) || Date.now()), at: Date.now(), plat, v: str(b.v, 12), cc: str(req.headers["x-vercel-ip-country"], 2), opens: n(b.opens), mins: n(b.mins), projects: n(b.projects), exports: n(b.exports), tools: Object.fromEntries(Object.entries(b.tools || {}).filter(([k]) => /^[\w:]{1,24}$/.test(k)).slice(0, 150).map(([k, v]) => [k, n(v)])), err: (Array.isArray(b.err) ? b.err : []).slice(-5).map((e) => str(e, 160)) };
        if (b.fb?.t) {
          s.fb.unshift({ t: str(b.fb.t, 600), n: str(b.fb.n, 60), plat, at: Date.now() });
          s.fb.length = Math.min(s.fb.length, 300);
        }
        return true;
      });
      return ok2 ? res.json({ ok: ok2 }) : fail(res, 429, "Full");
    }
    if (name === "google") {
      if (!/^[\w-]{43}$/.test(b.challenge || "")) return fail(res, 400, "Start again from the app");
      let u;
      try {
        u = await googleUser(b.token, b.challenge);
      } catch {
        return fail(res, 401, "Google sign-in could not be checked. Try again.");
      }
      const [s] = await read();
      return res.json({ code: seal(s, { u: uidOf(s, u.sub), n: u.n, c: b.challenge, exp: Date.now() + 3e5 }, "code") });
    }
    if (name === "session") {
      const [s] = await read(), o = unseal(s, b.code, "code");
      if (!o || createHash("sha256").update(String(b.verifier || "")).digest("base64url") !== o.c) return fail(res, 401, "That sign-in has expired. Try again.");
      return res.json({ token: seal(s, { u: o.u, n: o.n, exp: Date.now() + 7776e6 }, "app"), name: o.n, id: o.u });
    }
    if (name === "community") {
      const [c] = await read(CFILE, cfresh), [s] = await read(), me = userOf(s, req)?.u;
      res.setHeader("Cache-Control", "private, max-age=30");
      return res.json({ t: c.t.filter((x) => !x.hide).slice(0, 200).map((x) => ({ id: x.id, n: x.n, by: x.by, r: x.r, at: x.at, uses: x.uses || 0, likes: x.l.length, mine: x.u === me, liked: !!me && x.l.includes(me) })) });
    }
    if (["publish", "like", "report", "unpublish"].includes(name)) {
      const [s] = await read(), me = userOf(s, req);
      if (!me) return fail(res, 401, "Sign in with Google first");
      let bad;
      if (name === "publish") {
        const r = clean(b.r), T = JSON.stringify(r || "");
        if (!r || !Array.isArray(r.main) || !r.main.length || r.main.length > 40 || T.length > 4e4) return fail(res, 400, "That project is too big to share as a template");
        const nm = str(b.n, 40).trim(), by = str(b.by, 24).trim() || me.n;
        if (!nm) return fail(res, 400, "Give it a name");
        if (RUDE.test(nm + " " + by + " " + T)) return fail(res, 400, "Take out links, phone numbers and rude words, then share again");
        const id = randomBytes(6).toString("hex");
        await change((c) => {
          bad = c.ban.includes(me.u) ? "You cannot share templates" : c.t.filter((x) => x.u === me.u).length >= 20 ? "You have shared 20 already. Remove one first." : null;
          if (bad) return;
          c.t.unshift({ id, n: nm, by, u: me.u, r, l: [], rep: [], at: Date.now() });
          if (c.t.length > 400) c.t.length = 400;
        }, CFILE, cfresh);
        return bad ? fail(res, 403, bad) : res.json({ id });
      }
      let out;
      await change((c) => {
        const x = c.t.find((x2) => x2.id === b.id && !x2.hide);
        if (!x) {
          bad = "That template is gone";
          return;
        }
        if (name === "like") {
          const i = x.l.indexOf(me.u);
          if (i >= 0) x.l.splice(i, 1);
          else if (x.l.length < 5e3) x.l.push(me.u);
          out = { likes: x.l.length, liked: i < 0 };
        }
        if (name === "report") {
          x.rep ||= [];
          if (!x.rep.includes(me.u)) x.rep.push(me.u);
          if (x.rep.length >= 3) x.hide = 1;
          out = { ok: true };
        }
        if (name === "unpublish") {
          if (x.u !== me.u) {
            bad = "That is not yours";
            return;
          }
          c.t.splice(c.t.indexOf(x), 1);
          out = { ok: true };
        }
      }, CFILE, cfresh);
      return bad ? fail(res, 404, bad) : res.json(out);
    }
    if (name === "state") {
      const [s] = await read();
      return res.json({ setup: !s.auth });
    }
    if (name === "setup") {
      if (slow(req)) return fail(res, 429, "Too many tries. Wait 15 minutes.");
      const code = process.env.ADMIN_SETUP_CODE;
      if (!code || !same(str(b.code, 80).trim(), code)) return fail(res, 401, "That setup code is not right");
      if (str(b.password, 200).length < 10) return fail(res, 400, "Use 10 characters or more");
      const s = await change((s2) => {
        if (s2.auth) return null;
        s2.auth = hash(str(b.password, 200));
        return s2;
      });
      if (!s) return fail(res, 409, "A password is already set. Sign in instead.");
      login(res, s);
      return res.json({ ok: true });
    }
    if (name === "login") {
      if (slow(req)) return fail(res, 429, "Too many tries. Wait 15 minutes.");
      const [s] = await read(), k = who(s, req);
      if (locked(s, k)) return fail(res, 429, "Too many wrong passwords. Try again later.");
      if (!check(str(b.password, 200), s.auth)) {
        await change((x) => miss(x, k));
        return fail(res, 401, "That password is not right");
      }
      if (s.bad?.[k]) await change((x) => {
        delete x.bad?.[k];
      });
      login(res, s);
      return res.json({ ok: true });
    }
    if (name === "logout") {
      cookie(res, "", 0);
      return res.json({ ok: true });
    }
    if (["stats", "announce", "links", "password", "moderate", "shared", "library"].includes(name)) {
      const [s] = await read();
      if (!authed(s, req)) return fail(res, 401, "Sign in first");
      if (name === "stats") return res.json({ d: s.d, fb: s.fb, msg: s.msg, links: s.links || {}, lib: s.ov ? { at: s.ov.at, to: s.ov.to } : null });
      if (name === "library") {
        const e = str(b.email, 120).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return fail(res, 400, "Check the email");
        await change(() => {
        });
        let o;
        try {
          o = await joinLibrary(e);
        } catch (x2) {
          return fail(res, 502, /^Openverse/.test(x2.message) ? x2.message : "Openverse did not answer. Try again soon.");
        }
        await change((x2) => {
          x2.ov = o;
        });
        vt = vc = null;
        return res.json({ to: o.to });
      }
      if (name === "shared") {
        const [c] = await read(CFILE, cfresh);
        return res.json({ t: c.t.map((x2) => ({ id: x2.id, n: x2.n, by: x2.by, likes: x2.l.length, rep: (x2.rep || []).length, hide: !!x2.hide, at: x2.at, words: [...new Set((x2.r.over || []).map((o) => o.tx?.t || o.mg?.a).filter(Boolean))].join(" / ").slice(0, 200) })) });
      }
      if (name === "moderate") {
        await change((c) => {
          const x2 = c.t.find((x3) => x3.id === b.id);
          if (!x2) return;
          if (b.do === "show") {
            x2.hide = 0;
            x2.rep = [];
          }
          if (b.do === "hide") x2.hide = 1;
          if (b.do === "remove" || b.do === "ban") {
            if (b.do === "ban" && !c.ban.includes(x2.u)) c.ban.push(x2.u);
            c.t = c.t.filter((y) => b.do === "ban" ? y.u !== x2.u : y !== x2);
          }
        }, CFILE, cfresh);
        return res.json({ ok: true });
      }
      if (name === "links") {
        const L = {};
        for (const k in SOCIAL) {
          const v = str(b[k], 200).trim();
          if (!v) continue;
          let u;
          try {
            u = new URL(/^https?:/.test(v) ? v : "https://" + v);
          } catch {
            return fail(res, 400, `Check the ${k} link`);
          }
          if (u.protocol !== "https:" || u.username || !SOCIAL[k].test(u.hostname)) return fail(res, 400, `That does not look like a ${k} link`);
          L[k] = u.href;
        }
        await change((x2) => {
          x2.links = L;
        });
        return res.json({ ok: true });
      }
      if (name === "announce") {
        await change((x2) => {
          x2.msg = str(b.msg, 240);
        });
        return res.json({ ok: true });
      }
      if (!check(str(b.old, 200), s.auth)) return fail(res, 401, "The current password is not right");
      if (str(b.password, 200).length < 10) return fail(res, 400, "Use 10 characters or more");
      const x = await change((x2) => {
        x2.auth = hash(str(b.password, 200));
        return x2;
      });
      login(res, x);
      return res.json({ ok: true });
    }
    if (name === "search") {
      const q = str(req.query.q, 80), type = req.query.type === "image" ? "images" : "audio", kind = ["music", "sfx", "new"].includes(req.query.kind) ? req.query.kind : "", page = Math.min(kind === "new" ? 60 : 12, Math.max(1, parseInt(req.query.page, 10) || 1));
      if (!q && kind !== "new") return fail(res, 400, "Type a word");
      let out;
      try {
        out = kind === "new" ? await newest(q, page) : kind === "music" ? await songs(q, page) : await verse(type, q, kind, page);
      } catch {
        return fail(res, 502, "The library is busy. Try again soon.");
      }
      res.setHeader("Cache-Control", out.results.length ? "public, s-maxage=604800, stale-while-revalidate=2592000" : "public, s-maxage=600");
      return res.json(out);
    }
    if (name === "media") {
      let u;
      try {
        u = new URL(req.query.u);
      } catch {
        return fail(res, 400, "Bad link");
      }
      let r;
      for (let i = 0; i < 4; i++) {
        if (u.protocol !== "https:" || !HOSTS.test(u.hostname)) return fail(res, 403, "That site is not in the library");
        r = await fetch(u, { redirect: "manual", headers: { "User-Agent": "AurenixCut/1.0" } });
        const l = r.headers.get("location");
        if (r.status < 300 || r.status > 399 || !l) break;
        u = new URL(l, u);
      }
      const ct = r.headers.get("content-type") || "";
      if (!r.ok || !/^(audio|image)\/(?!svg)|octet-stream|application\/ogg/.test(ct) || +r.headers.get("content-length") > 4e7) return fail(res, 502, "That file is not available");
      res.setHeader("Content-Type", /octet/.test(ct) ? "audio/mpeg" : ct);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=86400");
      return Readable.fromWeb(r.body).pipe(res);
    }
    return fail(res, 404, "Not found");
  } catch (e) {
    console.error(name, e?.constructor?.name, e.message);
    if (!res.headersSent) return fail(res, 500, `The server had a problem. Try again.${["library", "links", "announce", "password", "moderate"].includes(name) && e?.message ? ` (${str(e.message, 120)})` : ""}`);
  }
}
export {
  config,
  handler as default
};
