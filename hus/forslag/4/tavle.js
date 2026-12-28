// Prikkskjermen. Hver prikk spør huset hva som er akkurat der den står, så zoom flytter ikke et bilde, den endrer hva prikkene viser.
import { S, hjorner, inni, ramme, apningerI, midten, etasjer, omriss } from '../felles.js';

const R = .05; // rutenettet etasjene regnes ut på, i meter
const seg = (x, y, a, b, c, d) => { const l = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };
/** Regner ut hvilket rom hver rute hører til, og hvor langt det er til nærmeste vegg. Dører er hull i veggen. */
export function raster(e) {
    const ute = e.navn === 'Ute', plasser = ute ? Object.values(S.uteplasser).filter(u => u.type !== 'trapp' && Array.isArray(u.hjorner) && u.hjorner.length > 2) : [], inneF = etasjer().filter(x => x.navn !== 'Ute' && x.rom.length), hus = ute && inneF.length ? inneF[inneF.length - 1] : null;
    const husP = hus && (omriss(hus.navn) || (q => [[q.x, q.y], [q.x + q.b, q.y], [q.x + q.b, q.y + q.d], [q.x, q.y + q.d]])(ramme(hus.rom))), q = ramme([...e.rom, ...plasser.map(u => ({ plan: { hjorner: u.hjorner } })), ...(husP ? [{ plan: { hjorner: husP } }] : [])]);
    const x0 = q.x - .4, y0 = q.y - .4, nx = Math.ceil((q.b + .8) / R), ny = Math.ceil((q.d + .8) / R), rom = new Uint8Array(nx * ny), d = new Float32Array(nx * ny).fill(9), linjer = [];
    const kant = p => p.forEach((a, i) => linjer.push([...a, ...p[(i + 1) % p.length]])); if (ute) { plasser.forEach(u => kant(u.hjorner)); e.rom.forEach(r => kant(hjorner(r.plan))); if (husP) kant(husP); } else e.rom.forEach(r => kant(hjorner(r.plan)));
    // Klipp ut dører og åpninger
    let L = linjer; if (!ute) for (const o of apningerI(e.navn)) { if (o.type === 'vindu') continue; const ut = []; for (const l of L) { const len = Math.hypot(l[2] - l[0], l[3] - l[1]); if (len < .01) continue; const dx = (l[2] - l[0]) / len, dy = (l[3] - l[1]) / len, f = (x, y) => [(x - l[0]) * dx + (y - l[1]) * dy, Math.abs((x - l[0]) * -dy + (y - l[1]) * dx)], a = f(o.x1, o.y1), b = f(o.x2, o.y2), t0 = Math.max(0, Math.min(a[0], b[0])), t1 = Math.min(len, Math.max(a[0], b[0])); if (a[1] > .32 || b[1] > .32 || t1 - t0 < .2) { ut.push(l); continue; } if (t0 > .02) ut.push([l[0], l[1], l[0] + dx * t0, l[1] + dy * t0]); if (t1 < len - .02) ut.push([l[0] + dx * t1, l[1] + dy * t1, l[2], l[3]]); } L = ut; }
    for (const [a, b, c, dd] of L) { const i0 = Math.max(0, Math.floor((Math.min(a, c) - x0 - .5) / R)), i1 = Math.min(nx - 1, Math.ceil((Math.max(a, c) - x0 + .5) / R)), j0 = Math.max(0, Math.floor((Math.min(b, dd) - y0 - .5) / R)), j1 = Math.min(ny - 1, Math.ceil((Math.max(b, dd) - y0 + .5) / R)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = seg(x0 + (i + .5) * R, y0 + (j + .5) * R, a, b, c, dd), k = j * nx + i; if (v < d[k]) d[k] = v; } }
    e.rom.forEach((r, n) => { const f = ramme([r]); for (let j = Math.max(0, Math.floor((f.y - y0) / R)); j < Math.min(ny, Math.ceil((f.y + f.d - y0) / R)); j++) for (let i = Math.max(0, Math.floor((f.x - x0) / R)); i < Math.min(nx, Math.ceil((f.x + f.b - x0) / R)); i++) if (inni(r.plan, x0 + (i + .5) * R, y0 + (j + .5) * R)) rom[j * nx + i] = n + 1; });
    return { e, ute, x0, y0, nx, ny, rom, d, q, midt: e.rom.map(r => midten(r.plan)) };
}
/** Et felt med nivå 0–1 per rute, og hvilken av de to fargene det har */
export const felt = r => ({ v: new Float32Array(r.nx * r.ny), h: new Uint8Array(r.nx * r.ny) });
export const sted2 = (r, x, y) => { const i = Math.floor((x - r.x0) / R), j = Math.floor((y - r.y0) / R); return i < 0 || j < 0 || i >= r.nx || j >= r.ny ? -1 : j * r.nx + i; };
/** Legger varme rundt et punkt, bare i rommet punktet står i */
export function glod(r, f, n, x, y, styrke, bredde, farge) {
    const w = bredde * 2.6; for (let j = Math.max(0, Math.floor((y - w - r.y0) / R)); j < Math.min(r.ny, (y + w - r.y0) / R); j++) for (let i = Math.max(0, Math.floor((x - w - r.x0) / R)); i < Math.min(r.nx, (x + w - r.x0) / R); i++) { const k = j * r.nx + i; if (r.rom[k] !== n) continue; const dx = r.x0 + (i + .5) * R - x, dy = r.y0 + (j + .5) * R - y, g = styrke * Math.exp(-(dx * dx + dy * dy) / (2 * bredde * bredde)); if (g > f.v[k] * .6) f.h[k] = farge; f.v[k] = 1 - (1 - f.v[k]) * (1 - Math.min(.97, g)); }
}
/** Lyset fra en lampe ligger oppå det som er der fra før */
export function lampe(r, f, n, x, y, styrke, bredde) {
    const w = bredde * 2.6; for (let j = Math.max(0, Math.floor((y - w - r.y0) / R)); j < Math.min(r.ny, (y + w - r.y0) / R); j++) for (let i = Math.max(0, Math.floor((x - w - r.x0) / R)); i < Math.min(r.nx, (x + w - r.x0) / R); i++) { const k = j * r.nx + i; if (r.rom[k] !== n) continue; const dx = r.x0 + (i + .5) * R - x, dy = r.y0 + (j + .5) * R - y, g = styrke * Math.exp(-(dx * dx + dy * dy) / (2 * bredde * bredde)); if (g > .16) { f.v[k] = f.h[k] ? Math.max(f.v[k], g) : g; f.h[k] = 1; } }
}
export const fyllRom = (r, f, n, v, farge) => { for (let k = 0; k < r.rom.length; k++) if (r.rom[k] === n && v > f.v[k]) { f.v[k] = v; f.h[k] = farge; } };

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** Fargeskala: 256 trinn mellom fargene i lista */
export const skala = l => { const u = new Uint32Array(256), c = l.map(hex); for (let i = 0; i < 256; i++) { const t = i / 255 * (c.length - 1), k = Math.min(c.length - 2, Math.floor(t)), f = t - k, m = n => Math.round(c[k][n] + (c[k + 1][n] - c[k][n]) * f); u[i] = 255 << 24 | m(2) << 16 | m(1) << 8 | m(0); } return u; };
const demp = (c, m) => 255 << 24 | ((c >> 16 & 255) * m) << 16 | ((c >> 8 & 255) * m) << 8 | (c & 255) * m;
const INGEN = skala(['#0f1213', '#0f1213'])[0], AV = skala(['#23292c', '#23292c'])[0], VEGG = skala(['#79868a', '#79868a'])[0], HVIT = skala(['#ffffff', '#ffffff'])[0];

export class Tavle {
    constructor(l) { this.l = l; this.c = l.getContext('2d'); this.liten = document.createElement('canvas'); this.k = this.liten.getContext('2d'); this.maske = document.createElement('canvas'); this.kam = { x: 0, y: 0, s: 20 }; }
    storrelse(W, H, P) {
        const D = Math.min(2, devicePixelRatio || 1); if (this.W === W && this.H === H && this.P === P && this.D === D) return; Object.assign(this, { W, H, P, D });
        for (const l of [this.l, this.maske]) { l.width = Math.round(W * D); l.height = Math.round(H * D); } this.l.style.width = W + 'px'; this.l.style.height = H + 'px';
        this.nx = Math.ceil(W / P); this.ny = Math.ceil(H / P); this.liten.width = this.nx; this.liten.height = this.ny; this.bilde = this.k.createImageData(this.nx, this.ny); this.px = new Uint32Array(this.bilde.data.buffer);
        const t = document.createElement('canvas'); t.width = t.height = Math.round(P * D); const c = t.getContext('2d'), p = t.width; c.fillStyle = '#0b0d0e'; c.fillRect(0, 0, p, p); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(p / 2, p / 2, p * .41, 0, 7); c.fill(); const m = this.maske.getContext('2d'); m.fillStyle = m.createPattern(t, 'repeat'); m.fillRect(0, 0, this.maske.width, this.maske.height);
    }
    pr(x, y) { return [this.W / 2 + (x - this.kam.x) * this.kam.s, this.H / 2 + (y - this.kam.y) * this.kam.s]; }
    fot(X, Y) { return [this.kam.x + (X - this.W / 2) / this.kam.s, this.kam.y + (Y - this.H / 2) / this.kam.s]; }
    /** f: { etasjer: [{ r, ox, oy, naa, for }], skala, skalaFor, bytte 0–1, tid, art, valgt: rommets id eller null, prikker: [{ x, y, lys, stor }] } */
    tegn(f) {
        const { px, nx, ny, P } = this, K = this.kam, m = P / K.s, halv = Math.max(m * .5, .07), tid = f.tid; px.fill(INGEN);
        for (const E of f.etasjer) {
            const r = E.r, X0 = r.x0 + E.ox, Y0 = r.y0 + E.oy, i0 = Math.max(0, Math.floor(((X0 - K.x) * K.s + this.W / 2) / P)), i1 = Math.min(nx, Math.ceil(((X0 + r.nx * R - K.x) * K.s + this.W / 2) / P) + 1), j0 = Math.max(0, Math.floor(((Y0 - K.y) * K.s + this.H / 2) / P)), j1 = Math.min(ny, Math.ceil(((Y0 + r.ny * R - K.y) * K.s + this.H / 2) / P) + 1), valgt = f.valgt ? r.e.rom.findIndex(x => x.id === f.valgt) + 1 : 0;
            for (let j = j0; j < j1; j++) {
                const y = K.y + ((j + .5) * P - this.H / 2) / K.s - E.oy, cy = Math.floor((y - r.y0) / R); if (cy < 0 || cy >= r.ny) continue;
                for (let i = i0; i < i1; i++) {
                    const x = K.x + ((i + .5) * P - this.W / 2) / K.s - E.ox, cx = Math.floor((x - r.x0) / R); if (cx < 0 || cx >= r.nx) continue;
                    const k = cy * r.nx + cx, n = r.rom[k], q = j * nx + i, svak = f.valgt && n !== valgt ? .3 : f.demp ?? 1; let c;
                    if (r.d[k] < halv) c = demp(VEGG, f.valgt && !(valgt && naer(r, cx, cy, valgt, halv)) ? .4 : 1);
                    else if (!n) continue;
                    else {
                        // Skiftet mellom to visninger går som en bølge over tavla
                        const b = f.bytte >= 1 || f.bytte * 1.5 > (i / nx + j / ny) / 2 + .1, F = b ? E.naa : E.for, sk = b ? f.skala : f.skalaFor, kant = f.bytte < 1 && Math.abs(f.bytte * 1.5 - (i / nx + j / ny) / 2 - .1) < .05; let v = F ? F.v[k] : 0;
                        if (v > .01) { const a = b ? f.art : f.artFor; if (a === 'saker') v *= .72 + .28 * Math.sin(tid * 3.2 - (x + y) * 1.7); else if (a === 'nett') v *= .74 + .26 * Math.sin(Math.hypot(x - E.kilde[0], y - E.kilde[1]) * 3.4 - tid * 4); else if (a === 'last') v *= .93 + .07 * Math.sin(tid * 5 + (i * 7 + j * 13) % 11); }
                        c = v > .03 ? sk[F.h[k]][Math.min(255, Math.round(v * 255))] : AV; if (kant) c = sk[0][170]; if (svak < 1) c = demp(c, svak);
                    }
                    px[q] = c;
                }
            }
        }
        for (const p of f.prikker) { const [X, Y] = this.pr(p.x, p.y), i = Math.floor(X / P), j = Math.floor(Y / P), c = p.farge ?? HVIT; const sett = (a, b, f) => { if (a >= 0 && b >= 0 && a < nx && b < ny) px[b * nx + a] = f; }; sett(i, j, p.lys < 1 ? demp(c, p.lys) : c); if (p.stor) { const g = p.puls ? .35 + .65 * Math.abs(Math.sin(tid * 3)) : .8; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sett(i + a, j + b, demp(c, g)); if (p.puls) for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]]) sett(i + a, j + b, demp(c, g * .45)); } }
        this.k.putImageData(this.bilde, 0, 0); const c = this.c, w = nx * P * this.D, hh = ny * P * this.D;
        c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(this.liten, 0, 0, w, hh); c.drawImage(this.maske, 0, 0); c.globalCompositeOperation = 'lighter'; c.globalAlpha = .3; c.imageSmoothingEnabled = true; c.drawImage(this.liten, 0, 0, w, hh); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
}
const naer = (r, cx, cy, n, halv) => { const s = Math.ceil(halv / R) + 1; for (const [a, b] of [[s, 0], [-s, 0], [0, s], [0, -s], [s, s], [-s, -s], [s, -s], [-s, s]]) { const x = cx + a, y = cy + b; if (x >= 0 && y >= 0 && x < r.nx && y < r.ny && r.rom[y * r.nx + x] === n) return true; } return false; };
