// ══ LINEE CON PROSPETTIVA ══
// Ogni linea ha due estremi appoggiati a terra (vicino e lontano dalla camera).
// Dai 4 punti e dalla distanza reale si ricava dove si trova la camera; da lì ogni
// linea diventa un piano verticale sulla corsia, misurato in metri. Il tempo scatta
// quando il BUSTO dell'atleta attraversa quel piano, non quando cambiano dei pixel.
//
// Se la scena non permette quel calcolo (punti non coerenti, piedi fuori campo, persona
// vicina alla camera) ogni linea lavora da sola: il tempo scatta quando un corpo la copre.
//
// Assi: X lungo la corsa (0 = START, D = arrivo/cono), Y attraverso la corsia
// (negativa = verso la camera), Z in altezza.
(function (root) {
'use strict';

const LANE_W = 1.2;              // larghezza di corsia ipotizzata: viene poi stimata
const HALF = 1.8;                // metri osservati prima e dopo ogni linea
const Z0 = -0.35, Z1 = 2.05;     // altezza osservata
const NX = 90, NZ = 60;
const DX = 2 * HALF / NX, DZ = (Z1 - Z0) / NZ;
const ROI_MAX = 320;             // lato massimo del ritaglio analizzato

const HEIGHT = 2;
// altezza indicativa di una persona (frazione del video) in base a dove poggia a terra
const postHeight = y => Math.max(.1, .6 * y - .1);

const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const norm = a => { const n = Math.hypot(...a); return a.map(v => v / n); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

function solve(A, b) {           // Gauss con pivot
const n = b.length; A = A.map((r, i) => [...r, b[i]]);
for (let i = 0; i < n; i++) {
let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
if (Math.abs(A[p][i]) < 1e-12) return null;
[A[i], A[p]] = [A[p], A[i]];
for (let r = 0; r < n; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= k * A[i][c]; }
}
return A.map((r, i) => r[n] / r[i]);
}

function rotate(w, v) {          // rotazione di Rodrigues
const a = Math.hypot(...w); if (a < 1e-12) return v;
const k = w.map(x => x / a), c = Math.cos(a), s = Math.sin(a), q = cross(k, v), d = dot(k, v) * (1 - c);
return v.map((x, i) => x * c + q[i] * s + k[i] * d);
}

// c = { f, w, h, cols:[asseX, asseY, asseZ], t }
function project(c, X, Y, Z) {
const p = [0, 1, 2].map(i => c.cols[0][i]*X + c.cols[1][i]*Y + c.cols[2][i]*Z*c.up + c.t[i]);
return [c.w / 2 + c.f * p[0] / p[2], c.h / 2 + c.f * p[1] / p[2], p[2]];
}

// corners: [START vicino, START lontano, ARRIVO lontano, ARRIVO vicino], in frazioni del video (0-1)
function solveCamera(corners, D, w, h) {
const px = corners.map(([x, y]) => [x * w, y * h]);
const sides = [0, 1, 2, 3].map(i => { const a = px[i], b = px[(i+1)%4], c = px[(i+2)%4]; return Math.sign((b[0]-a[0])*(c[1]-b[1]) - (b[1]-a[1])*(c[0]-b[0])); });
if (sides[0] === 0 || sides.some(s => s !== sides[0])) return { ok: false };
const world = W => [[0, -W/2], [0, W/2], [D, W/2], [D, -W/2]];
const F0 = w / 2 / Math.tan(66 * Math.PI / 360);   // grandangolo tipico di telefoni, tablet e webcam
let best = null;
for (const fov of [45, 66, 90]) for (const W of [0.8, LANE_W, 2]) {
const f = w / 2 / Math.tan(fov * Math.PI / 360), A = [], b = [];
world(W).forEach(([X, Y], i) => {
const u = (px[i][0] - w/2) / f, v = (px[i][1] - h/2) / f;
A.push([X, Y, 1, 0, 0, 0, -u*X, -u*Y]); b.push(u);
A.push([0, 0, 0, X, Y, 1, -v*X, -v*Y]); b.push(v);
});
const H = solve(A, b); if (!H) continue;
let m1 = [H[0], H[3], H[6]], m2 = [H[1], H[4], H[7]], t = [H[2], H[5], 1];
const k = 1 / Math.sqrt(Math.hypot(...m1) * Math.hypot(...m2));
m1 = norm(m1); m2 = norm(m2); t = t.map(v => v * k);
const s = norm(m1.map((v, i) => v + m2[i])), d = norm(m1.map((v, i) => v - m2[i]));
const r1 = norm(s.map((v, i) => v + d[i])), r2 = norm(s.map((v, i) => v - d[i]));
let c = { w, h, f, W, up: 1, t, cols: [r1, r2, cross(r1, r2)] };
// incognite: rotazione, posizione, focale e larghezza corsia (queste due con un valore atteso)
const apply = (c, q) => ({ ...c, cols: c.cols.map(v => rotate(q.slice(0, 3), v)), t: c.t.map((v, i) => v + q[3 + i]), f: c.f * Math.exp(q[6]), W: c.W * Math.exp(q[7]) });
const res = c => { const r = []; world(c.W).forEach(([X, Y], i) => { const p = project(c, X, Y, 0); r.push((p[0]-px[i][0]) / (w*.0015), (p[1]-px[i][1]) / (w*.0015)); });
r.push(Math.log(c.f / F0) / .2, Math.log(c.W / LANE_W) / .5); return r; };
const cost = r => r.reduce((a, v) => a + v * v, 0);
let r = res(c), e = cost(r), lam = 1e-3;
for (let it = 0; it < 60 && lam < 1e9; it++) {
const J = Array.from({ length: 8 }, (_, j) => { const q = Array(8).fill(0); q[j] = 1e-5; return res(apply(c, q)).map((v, i) => (v - r[i]) / 1e-5); });
const N = J.map((a, i) => J.map((b, j) => a.reduce((s, v, k) => s + v * b[k], 0) * (i === j ? 1 + lam : 1)));
const step = solve(N, J.map(a => -a.reduce((s, v, k) => s + v * r[k], 0))); if (!step) break;
const c2 = apply(c, step), r2 = res(c2), e2 = cost(r2);
if (e2 < e) { const done = e - e2 < 1e-9; c = c2; r = r2; e = e2; lam = Math.max(lam / 5, 1e-9); if (done) break; } else lam *= 6;
}
if (isFinite(e) && world(c.W).every(([X, Y]) => project(c, X, Y, 0)[2] > 0) && (!best || e < best.e)) best = { c, e };
}
if (!best) return { ok: false };
const c = best.c;
c.pos = c.cols.map(a => -dot(a, c.t));          // posizione della camera in metri
if (c.pos[2] < 0) { c.up = -1; c.pos[2] *= -1; } // la camera sta sempre sopra il terreno
c.ok = best.e < 60 && c.pos[2] > .15 && c.pos[1] < -.5;
c.D = D;
return c;
}

// Errore atteso in secondi su una linea a 6 m/s: cresce con la distanza e soprattutto
// quando la linea è vista di sbieco (lì non conta più solo X ma anche dove corre l'atleta).
function lineError(c, X) {
const skew = Math.abs(c.pos[0] - X) / Math.abs(c.pos[1]);
const p = project(c, X, 0, 1), q = project(c, X + .1, 0, 1);
const pxPerM = Math.hypot(p[0]-q[0], p[1]-q[1]) * 10;
return Math.hypot(4 / pxPerM, .12 * skew, .06) / 6;
}

// Rettangolo del video da analizzare per una linea
function lineRoi(c, map) {
let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
for (const dx of [-HALF, HALF]) for (const z of [Z0, Z1]) {
const p = map(dx, z); if (p[2] < .2) continue;
x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
}
x0 = Math.floor(clamp(x0, 0, c.w - 2)); x1 = Math.ceil(clamp(x1, x0 + 2, c.w));
y0 = Math.floor(clamp(y0, 0, c.h - 2)); y1 = Math.ceil(clamp(y1, y0 + 2, c.h));
const k = Math.min(1, ROI_MAX / Math.max(x1 - x0, y1 - y0));
return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, rw: Math.max(2, Math.round((x1-x0)*k)), rh: Math.max(2, Math.round((y1-y0)*k)) };
}

class Linea {
// map: da (metri dalla linea, altezza) a pixel. Senza, si usa la prospettiva calcolata.
constructor(cam, X, map) {
this.simple = !!map; map = map || ((x, z) => project(cam, X + x, 0, z));
this.cam = cam; this.X = X; this.roi = lineRoi(cam, map);
const n = NX * NZ, r = this.roi;
this.at = new Int32Array(n).fill(-1);          // pixel del ritaglio per ogni cella (colonna, altezza)
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
const p = map(-HALF + (i + .5) * DX, Z0 + (j + .5) * DZ);
const u = Math.floor((p[0] - r.x) / r.w * r.rw), v = Math.floor((p[1] - r.y) / r.h * r.rh);
if (p[2] > .2 && u >= 0 && v >= 0 && u < r.rw && v < r.rh) this.at[j * NX + i] = (v * r.rw + u) * 4;
}
// colonne in cui si vede almeno la fascia del busto
const seen = []; const jt = Math.round((1.1 - Z0) / DZ);
for (let i = 0; i < NX; i++) if (this.at[jt * NX + i] >= 0) seen.push(i);
this.c0 = seen[0] ?? 0; this.c1 = seen[seen.length - 1] ?? -1;
this.margin = Math.min(HALF - this.c0 * DX, (this.c1 + 1) * DX - HALF);
this.visible = this.c0 * DX < HALF - .4 && this.c1 * DX > HALF + .4;
this.bg = new Float32Array(n * 3); this.noise = new Float32Array(n).fill(4);
this.last = new Float32Array(n * 3); this.still = new Float32Array(n);
this.fg = new Uint8Array(n); this.mask = new Uint8Array(n);
// celle sopra la linea, ad altezza del corpo
this.gate = []; const ci = NX / 2;
for (let j = Math.round((.6 - Z0) / DZ); j <= Math.round((1.3 - Z0) / DZ); j++) for (let i = ci - 1; i < ci + 1; i++) if (this.at[j * NX + i] >= 0) this.gate.push(j * NX + i);
this.learn();
}
learn() { this.seen = 0; this.obs = []; this.bad = 0; this.occ = 0; this.occT = null; this.armed = true; this.cover = null; this.behind = -9; }
// istante in cui un corpo copre la linea, quale che sia la sua distanza
watch(t) {
let n = 0; for (const k of this.gate) n += this.fg[k];
const o = this.gate.length > 5 ? n / this.gate.length : 0;
const when = v => this.occT == null || o === this.occ ? t : this.occT + clamp((v - this.occ) / (o - this.occ), 0, 1) * (t - this.occT);
if (this.armed && o >= .5) { this.armed = false; this.cover = { a: when(.5), b: null }; }
else if (!this.armed && o < .5 && this.occ >= .5) { if (this.cover) this.cover.b = when(.5); }
if (o < .25) this.armed = true;
else if (o >= .5 && this.cover) this.cover.b = null;       // gambe o braccia: il corpo non è ancora uscito
this.occ = o; this.occT = t;
}
get ready() { return this.seen >= 12; }
// sfondo da fotogrammi sparsi in un video registrato: la mediana cancella chi passa
learnFrom(frames) {
this.learn();
for (let k = 0; k < NX * NZ; k++) if (this.at[k] >= 0) for (let c = 0; c < 3; c++) this.bg[k*3+c] = this.last[k*3+c] = median(frames.map(d => d[this.at[k] + c]));
this.noise.fill(4); this.still.fill(0); this.fg.fill(0); this.seen = 12;
}

// d = RGBA del ritaglio, t in secondi, base = soglia di colore
update(d, t, base) {
const n = NX * NZ, { at, bg, last, noise, fg, mask, still } = this;
if (this.seen < 12) {                         // sfondo: media dei primi fotogrammi a corsia libera
const a = 1 / ++this.seen;
for (let k = 0; k < n; k++) if (at[k] >= 0) for (let c = 0; c < 3; c++) { const v = d[at[k] + c]; bg[k*3+c] += (v - bg[k*3+c]) * a; last[k*3+c] = v; }
return null;
}
// variazioni generali di luce (nuvole, esposizione automatica)
const ratio = [];
for (let k = 0; k < n; k += 13) if (at[k] >= 0 && !fg[k]) { const b = bg[k*3] + bg[k*3+1] + bg[k*3+2]; if (b > 60) ratio.push((d[at[k]] + d[at[k]+1] + d[at[k]+2]) / b); }
const gain = ratio.length > 20 ? clamp(median(ratio), .6, 1.6) : 1;
let count = 0, tot = 0, stir = 0;
const moving = new Float32Array(n);
for (let k = 0; k < n; k++) {
fg[k] = 0; if (at[k] < 0) continue; tot++;
const r = d[at[k]], g = d[at[k]+1], b = d[at[k]+2], R = bg[k*3]*gain, G = bg[k*3+1]*gain, B = bg[k*3+2]*gain;
const diff = Math.max(Math.abs(r-R), Math.abs(g-G), Math.abs(b-B));
const mv = Math.max(Math.abs(r-last[k*3]), Math.abs(g-last[k*3+1]), Math.abs(b-last[k*3+2]));
last[k*3] = r; last[k*3+1] = g; last[k*3+2] = b;
moving[k] = mv; if (mv > base / 2) stir++;
if (diff > Math.max(base, 4 * noise[k])) {
// ombra a terra: stesso colore, solo più scuro
const s = r+g+b+1, S = R+G+B+1, q = s / S;
const shadow = k < NX * 22 && q > .25 && q < .95 && Math.abs(r/s - R/S) < .05 && Math.abs(g/s - G/S) < .05;
if (!shadow) { fg[k] = 1; count++; }
// un oggetto lasciato fermo per 15 s diventa sfondo
if (mv < base / 2) { if (this.obs.length === 0 || still[k] === 0) still[k] = still[k] || t; if (t - still[k] > 15) { bg[k*3]=r; bg[k*3+1]=g; bg[k*3+2]=b; still[k]=0; } } else still[k] = 0;
} else {
still[k] = 0; noise[k] += (diff - noise[k]) * .03;
bg[k*3] += (r/gain - bg[k*3]) * .03; bg[k*3+1] += (g/gain - bg[k*3+1]) * .03; bg[k*3+2] += (b/gain - bg[k*3+2]) * .03;
}
}
// quasi tutto è cambiato: la camera si è mossa
// (e poi resta fermo: una persona vicina che passa invece continua a muoversi)
this.bad = count > tot * .6 && stir < tot * .15 ? this.bad + 1 : 0;
this.watch(t);
if (this.simple) return null;

// toglie i punti isolati
const col = new Int16Array(NX), en = new Float32Array(NX);
for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
const k = j * NX + i; mask[k] = 0; if (!fg[k]) continue;
let c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) c += fg[k + b*NX + a];
if (c >= 5) { mask[k] = 1; col[i]++; en[i] += moving[k]; }
}
// figure separate in larghezza
const groups = []; let cur = null;
const close = () => { if (cur) { let top = -1; for (let j = NZ - 2; j > 0 && top < 0; j--) { let c = 0; for (let i = cur.a; i <= cur.b; i++) c += mask[j*NX+i]; if (c >= 2) top = j; }
cur.top = Z0 + (top + 1) * DZ; if (cur.top > .9 && cur.n > 60) groups.push(cur); } cur = null; };
for (let i = 1, gap = 0; i < NX - 1; i++) {
if (col[i] >= 2) { if (!cur) cur = { a: i, b: i, e: 0, n: 0 }; cur.b = i; cur.e += en[i]; cur.n += col[i]; gap = 0; }
else if (cur && ++gap > 3) close();
}
close();
const pos = i => this.X - HALF + (i + .5) * DX;
// dove dovrebbe trovarsi ora l'atleta già agganciato
const o2 = this.obs[this.obs.length - 1], o1 = this.obs[this.obs.length - 4];
const guess = o1 && t - o2.t < .2 ? o2.x + (o2.x - o1.x) / (o2.t - o1.t) * (t - o2.t) : null;
// busti: fascia fra metà e quattro quinti dell'altezza visibile. Contano solo le colonne
// piene per quasi tutta la fascia, così braccia e mani restano fuori.
const C = this.cam.pos, lane = this.cam.W / 2 + .8, found = [];
for (const g of groups) {
// troppo larga: è una persona vicina alla camera, la decide il metodo di riserva
if ((g.b - g.a) * DX > 2.4) { if (g.a < NX / 2 && g.b > NX / 2) this.wide = t; continue; }
const H = clamp(g.top, 1, 1.95), j0 = Math.round((H * .5 - Z0) / DZ), j1 = Math.round((H * .82 - Z0) / DZ);
const full = []; let peak = 0, q = null;
for (let i = g.a; i <= g.b; i++) { let c = 0; for (let j = j0; j <= j1; j++) c += mask[j*NX+i]; full.push(c); peak = Math.max(peak, c); }
if (peak < 5) continue;
const parts = [];
full.forEach((c, i) => { const w = c / peak - .55; if (w <= 0) { q = null; return; } if (!q) parts.push(q = { g, sw: 0, sx: 0 }); q.sw += w; q.sx += w * (g.a + i); });
for (const p of parts) {
p.mid = p.sx / p.sw;
// dove tocca terra: distingue chi corre in corsia da chi passa dietro o davanti
// (se la figura è sola si guarda tutta la falcata, altrimenti solo sotto al busto)
const k = parts.length > 1 || (this.c0 > 0 && g.a <= this.c0 + 1) || (this.c1 < NX - 1 && g.b >= this.c1 - 1) ? 8 : 13;
const foot = k => {
const a = Math.max(g.a, Math.round(p.mid) - k), b = Math.min(g.b, Math.round(p.mid) + k);
let jf = 0; for (let j = 1; j < NZ && !jf; j++) { let c = 0; for (let i = a; i <= b; i++) c += mask[j*NX+i]; if (c >= 2) jf = j; }
const zf = p.zf = Z0 + (jf - .5) * DZ;
return zf < C[2] - .05 ? C[1] - C[1] * C[2] / (C[2] - zf) : 99;
};
p.y = foot(k);
// l'atleta già agganciato si segue anche in volo, quando i piedi sono staccati da terra
const known = guess != null && Math.abs(pos(p.mid) - guess) < .4;
if (k < 13 && Math.abs(p.y) >= lane && known) p.y = foot(13);
if (p.y >= lane && g.a < NX / 2 + 4 && g.b > NX / 2 - 4) this.behind = t;
if (Math.abs(p.y) < lane) found.push(p); else if (known && p.zf < .36) { p.y = null; found.push(p); }
}
}
if (!found.length) return null;
// con più figure in corsia si tiene quella che prosegue la traiettoria, altrimenti la più mossa
found.sort((p, q) => guess == null ? q.g.e * q.sw - p.g.e * p.sw : Math.abs(pos(p.mid) - guess) - Math.abs(pos(q.mid) - guess));
const p = found[0];
return { t, x: pos(p.mid), a: pos(p.g.a), b: pos(p.g.b), y: p.y, whole: p.mid - this.c0 > 5 && this.c1 - p.mid > 5 };
}
}

// Corregge la X vista sul centro corsia con la posizione laterale reale dell'atleta
function trueX(cam, x, y) { return cam.pos[0] + (x - cam.pos[0]) * (y - cam.pos[1]) / -cam.pos[1]; }

// Regressione di x(t) attorno alla linea: istante, velocità e incertezza del passaggio
function fitCross(pts, X, tg) {
let p = pts.filter(o => Math.abs(o.x - X) < .9 && Math.abs(o.t - tg) < .35);
if (p.length < 3) p = pts.filter(o => Math.abs(o.t - tg) < .35);
if (p.length < 2) return null;
let r = fitPoly(p, X, tg);
if (r && p.length > 5) {                         // seconda passata senza i punti anomali
const e = p.map(o => Math.abs(o.x - r.f(o.t - tg))), lim = Math.max(.08, 2.5 * median(e)), q = p.filter((o, i) => e[i] <= lim);
if (q.length >= 4 && q.length < p.length) r = fitPoly(q, X, tg) || r;
}
return r;
}

function fitPoly(p, X, tg) {
const deg = p.length >= 7 ? 2 : 1;
const A = Array.from({ length: deg + 1 }, (_, i) => Array.from({ length: deg + 1 }, (_, j) => p.reduce((s, o) => s + (o.t - tg) ** (i + j), 0)));
const c = solve(A, A.map((_, i) => p.reduce((s, o) => s + o.x * (o.t - tg) ** i, 0))); if (!c) return null;
const f = s => c[0] + c[1] * s + (c[2] || 0) * s * s, g = s => c[1] + 2 * (c[2] || 0) * s;
let s = 0; for (let i = 0; i < 8; i++) { const v = g(s); if (Math.abs(v) < .2) return null; s -= (f(s) - X) / v; }
if (Math.abs(s) > .25) return null;
const sd = Math.sqrt(p.reduce((a, o) => a + (o.x - f(o.t - tg)) ** 2, 0) / Math.max(1, p.length - deg - 1));
return { f, t: tg + s, v: g(s), sd: sd / Math.sqrt(p.length) / Math.abs(g(s)) };
}

// Cronometro: riceve i ritagli delle due linee e decide start, cono e stop.
class Cronometro {
constructor(corners, D, w, h, mode) {
// in ogni linea il punto vicino alla camera è quello più in basso
const [a, b, c, d] = corners; corners = [...(a[1] < b[1] ? [b, a] : [a, b]), ...(d[1] < c[1] ? [d, c] : [c, d])];
this.cam = { w, h, D, ...solveCamera(corners, D, w, h) }; this.mode = mode; this.ok = true;
if (this.cam.ok) { this.lines = [new Linea(this.cam, 0), new Linea(this.cam, D)]; this.precise = this.lines.every(l => l.visible); }
if (!this.precise) {
this.precise = false;
this.lines = [[0, 1], [3, 2]].map(([i, j], n) => {
const x = (corners[i][0] + corners[j][0]) / 2 * w, y = (corners[i][1] + corners[j][1]) / 2, k = postHeight(y) * h / HEIGHT;
return new Linea(this.cam, n * D, (dx, z) => [x + dx * k, y * h - z * k, 1]);
});
}
this.error = this.precise ? Math.hypot(lineError(this.cam, 0), lineError(this.cam, D)) : null;
this.reset();
}
reset() { this.state = 'ready'; this.t0 = this.tc = this.split = null; this.pend = this.near = null; this.rough = false; this.lines.forEach(l => { l.obs = []; l.cover = null; }); }
get ready() { return this.lines.every(l => l.ready); }

// frames: [RGBA linea START, RGBA linea ARRIVO]; t in secondi. Restituisce gli eventi.
update(frames, t, base) {
const ev = [];
this.lines.forEach((l, i) => {
const o = l.update(frames[i], t, base);
const last = l.obs[l.obs.length - 1];
if (last && t - last.t > .35) l.obs = [];
if (o) { if (last && Math.abs(o.x - last.x) > .6 + 12 * (t - last.t)) l.obs = []; l.obs.push(o); if (l.obs.length > 90) l.obs.shift(); }
});
// camera spostata: cambiano entrambe le linee. Una sola coperta a lungo è una persona ferma lì.
if (this.lines.every(l => l.bad > 20) || this.lines.some(l => l.bad > 150)) { this.lines.forEach(l => l.learn()); this.near = null; ev.push({ type: 'moved' }); return ev; }
if (this.pend) {
const l = this.lines[this.pend.i], after = l.obs.filter(o => o.t > this.pend.t && o.whole).length;
if (after >= 5 || t - this.pend.t > .2) this.settle(ev);
}
if (this.pend) return ev;
if (this.precise && !this.near && !this.rough) {   // partenza e arrivo si misurano con lo stesso criterio
const nav = this.mode === 'navetta';
if (this.state === 'ready') this.look(0, 1, t, 'start');
else if (this.state === 'run') {
if (!nav) { if (t - this.t0 > .3) this.look(1, 1, t, 'finish'); }
else {
if (this.split == null && t - this.t0 > .4) this.turn(ev, t);
if (t - this.t0 > 1) this.look(0, -1, t, 'finish');
}
}
}
if (!this.pend) this.fallback(ev, t);
if (this.pend && !this.pend.told) { this.pend.told = true; ev.push({ type: 'pass', what: this.pend.what, t: this.pend.t }); }
return ev;
}

// Nessun atleta riconosciuto in corsia ma un corpo ha coperto la linea: vale come passaggio,
// a meno che si veda che la persona sta passando dietro alla corsia.
// L'istante buono è a metà fra quando il corpo entra sulla linea e quando ne esce.
fallback(ev, t) {
const nav = this.mode === 'navetta', run = this.state === 'run';
if (this.state === 'done') return;
const n = this.near;
if (n) {                                        // passaggio già segnalato: si aspetta l'uscita
const c = n.c, max = 1.6;
if (c.b == null ? t - c.a < max : t - c.b < .06) return;
this.near = null; const at = c.b != null ? (c.a + c.b) / 2 : c.a, err = this.precise ? Math.hypot(lineError(this.cam, this.lines[n.i].X), .05) : .05;
this.lines[n.i].cover = null;
if (n.what === 'start') { this.t0 = at; this.e0 = err; ev.push({ type: 'start', t: at, v: null }); }
else if (n.what === 'turn') { this.tc = at; this.split = at - this.t0; ev.push({ type: 'turn', t: at, split: this.split, touched: true }); }
else { this.state = 'done'; ev.push({ type: 'finish', t: at, time: at - this.t0, split: this.split, v: null, err: Math.hypot(err, this.e0), rough: true }); }
return;
}
const i = !run ? 0 : nav && this.split != null ? 0 : 1;
this.lines.forEach((l, k) => { if (k !== i) l.cover = null; });
const l = this.lines[i], c = l.cover; if (!c) return;
if (run && c.a - (this.tc ?? this.t0) < .3) { l.cover = null; return; }
if (this.precise) {
if (t - c.a < .25) return;
// un atleta seguito in corsia lo giudica il motore preciso; se va nell'altro verso non conta
const o = l.obs.filter(o => o.t > c.a - .3), e = o[o.length - 1], dir = nav && i === 0 && run ? -1 : 1;
if (l.behind > c.a - .3 || (o.length > 2 && (e.x - o[0].x) * dir < -.2) || t - c.a > 1.2) { l.cover = null; return; }
if (!this.rough && o.length > 2 && e.t > t - .1) return;
}
const what = !run ? 'start' : i === 1 && nav ? 'turn' : 'finish';
this.near = { i, c, what };
if (what === 'start') { this.state = 'run'; this.rough = true; this.t0 = c.a; this.e0 = .05; this.lines[1].obs = []; }
if (what !== 'turn') ev.push({ type: 'pass', what, t: c.a });
}

track(i) {
const l = this.lines[i], o = l.obs.filter(o => o.whole); if (o.length < 2) return null;
// posizione laterale: dagli appoggi più bassi, pesata con quanto è affidabile da questa vista
// (da lontano e con la camera bassa pochi pixel valgono molti centimetri)
const ys = o.slice(-20).map(q => q.y).filter(y => y != null).sort((a, b) => a - b), W = this.cam.W, C = this.cam.pos;
const sm = .8 * DZ * -C[1] / C[2], yy = clamp((ys[ys.length >> 2] || 0) * .0625 / (.0625 + sm * sm), -W / 2, W / 2);
return o.map(q => ({ t: q.t, x: trueX(this.cam, q.x, yy), a: trueX(this.cam, q.a, yy), b: trueX(this.cam, q.b, yy) }));
}

look(i, dir, t, what) {
const p = this.track(i); if (!p) return;
const X = this.lines[i].X, n = p.length, b = p[n-1], a = p[n-2];
if (b.t !== t || (b.x - X) * dir < 0) return;
const from = p.filter(o => t - o.t < .5);
// deve arrivare dal lato giusto, e attraversare davvero: non oscillare sulla linea
if (!from.some(o => (o.x - X) * dir < 0) || (b.x - from[0].x) * dir < .2) return;
const s = clamp((X - a.x) / ((b.x - a.x) || 1), 0, 1);
this.pend = { i, dir, what, t: a.t + s * (b.t - a.t) };
}

settle(ev) {
const { i, dir, what, t } = this.pend; this.pend = null;
const l = this.lines[i];
if (l.wide > t - .35 && l.cover) {               // figura vicina: l'istante lo dà la copertura della linea
this.near = { i, c: l.cover, what };
if (what === 'start') { this.state = 'run'; this.rough = true; this.t0 = l.cover.a; this.e0 = .05; this.lines[1].obs = []; }
return;
}
const p = this.track(i) || []; let r = fitCross(p, this.lines[i].X, t);
// la traiettoria completa smentisce il passaggio: non era l'atleta
if (r ? r.v * dir < .5 : p.length >= 4) { this.lines[i].obs = this.lines[i].obs.slice(-2); ev.push({ type: 'cancel', what }); return; }
r = r || { t, v: null, sd: .02 };
const geo = lineError(this.cam, this.lines[i].X);
const err = Math.hypot(r.sd, geo);
if (what === 'start') { this.state = 'run'; this.t0 = r.t; this.e0 = err; this.lines[1].obs = []; ev.push({ type: 'start', t: r.t, v: r.v }); }
else { this.state = 'done'; ev.push({ type: 'finish', t: r.t, time: r.t - this.t0, split: this.split, v: r.v, err: Math.hypot(err, this.e0) }); }
}

// Cono: conta il momento in cui il busto inverte la corsa
turn(ev, t) {
const p = this.track(1); if (!p || p.length < 4) return;
const top = p.reduce((m, o) => o.x > m.x ? o : m), last = p[p.length - 1], D = this.cam.D;
if (top.x < D - 1.2 || last.t !== t || last.x > top.x - .15) return;
const q = p.filter(o => Math.abs(o.t - top.t) < .3 && o.x > top.x - .4); let tt = top.t;
if (q.length >= 4) {
const A = [0,1,2].map(i => [0,1,2].map(j => q.reduce((s, o) => s + (o.t - top.t) ** (i + j), 0)));
const c = solve(A, A.map((_, i) => q.reduce((s, o) => s + o.x * (o.t - top.t) ** i, 0)));
if (c && c[2] < 0) tt = top.t + clamp(-c[1] / 2 / c[2], -.15, .15);
}
this.split = tt - this.t0;
const reach = Math.max(...p.map(o => o.b));
ev.push({ type: 'turn', t: tt, split: this.split, touched: reach > D - .15 });
}
}

const api = { solveCamera, project, lineError, Cronometro, postHeight };
if (typeof module !== 'undefined') module.exports = api; else root.Linee = api;
})(typeof window !== 'undefined' ? window : globalThis);
