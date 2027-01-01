// Linee verticali sul video: quando un corpo ne copre una, quello è il passaggio.
// Ogni linea guarda solo una striscia di immagine attorno a sé e la confronta con quella
// di due decimi di secondo prima. Non serve leggere lo sfondo né misurare la corsia.
(function (root) {
const COLS = 96, ROWS = 144, HALF = .1, TOP = .15, BOTTOM = .9;   // striscia: larga 1/5 del video
const BACK = 150;                                                // ms fra le due immagini confrontate
const RUN = Math.round(ROWS * .07 / (BOTTOM - TOP));             // altezza minima: il 7% del video (non un braccio)
const MID = COLS / 2;

class Linea {
constructor() { this.clear(); }
clear() { this.old = []; this.prev = null; this.full = 0; }

// px: RGBA della striscia, t in ms. Restituisce l'istante del passaggio, oppure null.
update(px, t, thr) {
const last = this.old[this.old.length - 1];
if (last && (t <= last.t || t - last.t > 500)) this.clear();    // pausa o salto nel video
let ref = null;
while (this.old.length && t - this.old[0].t >= BACK) ref = this.old.shift();
if (ref) this.old.unshift(ref);
this.old.push({ t, px });
if (!ref) { this.prev = null; return null; }

// colonne coperte: hanno un tratto verticale abbastanza lungo che è cambiato
const on = new Uint8Array(COLS); let n = 0;
for (let c = 0; c < COLS; c++) {
let run = 0, gap = 0;
for (let r = 0; r < ROWS; r++) {
const k = (r * COLS + c) * 4;
const d = Math.max(Math.abs(px[k] - ref.px[k]), Math.abs(px[k+1] - ref.px[k+1]), Math.abs(px[k+2] - ref.px[k+2]));
if (d > thr) { n++; gap = 0; if (++run >= RUN) on[c] = 1; } else if (++gap > 1) run = 0;
}
}
this.full = n / (COLS * ROWS);
const before = this.prev; this.prev = { t, on };
if (!on[MID] && !on[MID-1]) return null;
if (!before) return t;
if (before.on[MID] || before.on[MID-1]) return null;            // era già coperta

// bordo del corpo prima e dopo la linea: l'istante sta in mezzo, in proporzione
let a = MID, b = MID - 1, l = MID - 1, r = MID;
while (a > 0 && (on[a-1] || on[a-2])) a--;
while (b < COLS - 1 && (on[b+1] || on[b+2])) b++;
while (l >= 0 && !before.on[l]) l--;
while (r < COLS && !before.on[r]) r++;
let f = .5;
if (l >= 0 && (r >= COLS || MID - l <= r - MID)) f = (MID - l - 1) / Math.max(1, b - l);
else if (r < COLS) f = (r - MID) / Math.max(1, r - a);
return before.t + Math.min(1, Math.max(0, f)) * (t - before.t);
}
}

// linea 0 = partenza, linea 1 = arrivo (o cono), dalla 2 in poi = intertempi
class Cronometro {
constructor(n, mode) { this.mode = mode; this.lines = Array.from({ length: n }, () => new Linea()); this.reset(); }
reset() { this.state = 'ready'; this.t0 = this.cone = null; this.done = new Set(); }
clear() { this.lines.forEach(l => l.clear()); }
update(frames, t, thr) {
const hit = this.lines.map((l, i) => l.update(frames[i], t, thr)), ev = [];
// tutte le strisce cambiate insieme: è la luce o la camera che si muove, non un atleta
if (this.lines.every(l => l.full > .7)) { this.clear(); return ev; }
if (this.state === 'ready') {
if (hit[0] != null) { this.state = 'run'; this.t0 = hit[0]; ev.push({ type: 'start', t: hit[0] }); }
return ev;
}
if (this.state !== 'run') return ev;
const since = i => hit[i] != null ? hit[i] - this.t0 : -1;
// in navetta ogni intertempo vale una volta all'andata e una al ritorno, dopo il cono
const back = this.cone != null, from = back ? this.cone - this.t0 : 0;
for (let i = 2; i < hit.length; i++) {
const k = back ? -i : i;
if (since(i) > from + 100 && !this.done.has(k)) { this.done.add(k); ev.push({ type: 'split', i: i - 2, back, time: since(i) / 1000 }); }
}
const finish = i => { this.state = 'done'; ev.push({ type: 'finish', time: since(i) / 1000 }); };
if (this.mode !== 'navetta') { if (since(1) > 300) finish(1); }
else if (this.cone == null) {
if (since(1) > 300) { this.cone = hit[1]; ev.push({ type: 'turn', time: since(1) / 1000 }); }
else if (since(0) > 1500) finish(0);                            // tornato senza toccare il cono
} else if (hit[0] != null && hit[0] - this.cone > 300) finish(0);
return ev;
}
}

const api = { Cronometro, COLS, ROWS, HALF, TOP, BOTTOM };
if (typeof module !== 'undefined') module.exports = api; else root.Linee = api;
})(typeof window !== 'undefined' ? window : globalThis);
