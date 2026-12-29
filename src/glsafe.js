// Windows turns our effects into another language, and there vec2(1,x) with a whole number can be refused, which takes the whole
// graphics chip down. So every whole number inside a vec or mat is written as a decimal before the effect is built.
const isInt = (a, V) => { let s = a.trim(); for (let p; p !== s;) { p = s; s = s.replace(/\[[^\[\]]*\]/g, ''); } if (!s || /[?<>=!&|.,]/.test(s) || /\b(?!int\b)[a-zA-Z_]\w*\s*\(/.test(s)) return false; const T = s.replace(/\bint\s*\(.*\)/g, '0').match(/[a-zA-Z_]\w*|\d+/g) || []; return T.length > 0 && T.every(t => /^\d+$/.test(t) || V.has(t)); };
export function safe(src) {
 const V = new Set(); for (const m of src.matchAll(/\bint\s+([^;(){]+?)(?=[;){])/g)) for (const p of m[1].split(',')) { const n = /^\s*([a-zA-Z_]\w*)/.exec(p); if (n) V.add(n[1]); } for (const m of src.matchAll(/\b(?:float|vec[234])\s+([a-zA-Z_]\w*)\s*[=;,)]/g)) V.delete(m[1]);
 const go = s => { let o = ''; for (;;) { const m = /(^|[^\w])((?:vec|mat)[234]\s*\()/.exec(s); if (!m) return o + s; const i = m.index + m[0].length; let d = 1, j = i, cut = [i]; for (; j < s.length && d; j++) { const c = s[j]; if ('(['.includes(c)) d++; else if (')]'.includes(c)) d--; else if (c === ',' && d === 1) cut.push(j + 1); } const A = cut.map((a, k) => s.slice(a, k + 1 < cut.length ? cut[k + 1] - 1 : j - 1)); o += s.slice(0, i) + A.map(a => isInt(a, V) ? /^\s*[+-]?\s*\d+\s*$/.test(a) ? a.trimEnd() + '.' : `float(${a})` : go(a)).join(',') + ')'; s = s.slice(j); } };
 return go(src);
}
