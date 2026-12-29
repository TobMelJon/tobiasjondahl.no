// Eksempelmøbler på etasjekartet, sett rett ovenfra. De er ikke fra dataene, og er av til noen slår på laget.
// Plassen til hvert møbel kommer fra 3d/mobler.js, så kartet og 3D-visningen alltid viser det samme.
const SV = window.SV;
const { S, s } = SV;
const M = 40;
let modul = null, venter = null, minne = { nr: -1, etasjer: new Map() };
SV.moblerNr = 0;

const n = (v) => +(v * M).toFixed(1);
/* Alt tegnes i møbelets egne mål: u langs veggen, v ut fra den */
const boks = (u, v, b, d, r = 0.03) => { const k = Math.min(r, b / 2, d / 2); return `M${n(u + k)} ${n(v)}h${n(b - 2 * k)}q${n(k)} 0 ${n(k)} ${n(k)}v${n(d - 2 * k)}q0 ${n(k)} ${n(-k)} ${n(k)}h${n(2 * k - b)}q${n(-k)} 0 ${n(-k)} ${n(-k)}v${n(2 * k - d)}q0 ${n(-k)} ${n(k)} ${n(-k)}z`; };
const oval = (u, v, a, b = a) => `M${n(u - a)} ${n(v)}a${n(a)} ${n(b)} 0 1 0 ${n(2 * a)} 0a${n(a)} ${n(b)} 0 1 0 ${n(-2 * a)} 0z`;
const strek = (...p) => 'M' + p.map(([u, v]) => `${n(u)} ${n(v)}`).join('L');
/* [flaten, strekene inni] for et møbel med bredden b og dybden d */
const TEGN = {
  seng: (b, d) => [boks(0, 0, b, d, 0.05), (b > 1.3 ? [[0.1, b / 2 - 0.15], [b / 2 + 0.05, b / 2 - 0.15]] : [[0.12, b - 0.24]]).map(([u, w]) => boks(u, 0.12, w, 0.4, 0.08)).join('') + strek([0, 0.72], [b, 0.72]) + strek([0, 1.1], [b * 0.4, 0.72])],
  sofa: (b) => [boks(0, 0, b, 0.9, 0.1) + boks(b / 2 - 0.5, 1.35, 1, 0.55, 0.05), strek([0.2, 0.9], [0.2, 0.22], [b - 0.2, 0.22], [b - 0.2, 0.9]) + strek([b / 2, 0.22], [b / 2, 0.9])],
  'tv-benk': (b, d) => [boks(0, 0, b, d), boks(0.18, 0.15, b - 0.36, 0.06, 0.01)],
  spisebord: (b) => { const m = Math.max(2, Math.round(b / 0.64)), st = Array.from({ length: m }, (_, i) => b * (i + 0.5) / m - 0.21); return [st.map((u) => boks(u, 0.22, 0.42, 0.42, 0.1) + boks(u, 1.31, 0.42, 0.42, 0.1)).join(''), '', boks(0, 0.55, b, 0.85, 0.05)]; },
  'kjøkkenbenk': (b, d) => { const u = 0.62 + (b - 0.62) * 0.55; return [boks(0, 0, b, d, 0.01), strek([0.62, 0], [0.62, d]) + strek([0.06, 0.06], [0.56, 0.56]) + strek([0.56, 0.06], [0.06, 0.56]) + boks(u, 0.05, 0.56, 0.5) + [[0.15, 0.17], [0.41, 0.17], [0.15, 0.42], [0.41, 0.42]].map(([x, y]) => oval(u + x, y, 0.08)).join('')]; },
  vaskemaskiner: () => [boks(0, 0, 0.61, 0.6) + boks(0.62, 0, 0.61, 0.6), oval(0.305, 0.33, 0.19) + oval(0.925, 0.33, 0.19) + strek([0, 0.1], [0.61, 0.1]) + strek([0.62, 0.1], [1.23, 0.1])],
  servant: (b, d) => [boks(0, 0, b, d), oval(b / 2, d * 0.56, Math.min(0.24, b * 0.34), d * 0.3) + strek([b / 2, 0.03], [b / 2, d * 0.36])],
  toalett: () => [boks(0.02, 0, 0.36, 0.18, 0.04) + oval(0.2, 0.42, 0.17, 0.24), oval(0.2, 0.43, 0.11, 0.16)],
  dusj: (b, d) => [boks(0, 0, b, d, 0.02), strek([0, 0], [b, d]) + strek([b, 0], [0, d]) + oval(b / 2, d / 2, 0.05)],
  klesskap: (b, d) => [boks(0, 0, b, d, 0.01), strek([0.04, d / 2], [b - 0.04, d / 2]) + Array.from({ length: Math.floor(b / 0.2) }, (_, i) => strek([0.12 + i * 0.2, d * 0.2], [0.09 + i * 0.2, d * 0.8])).join('')],
  pult: (b, d) => { const t = d > 1.1 ? 0.7 : 0.6; return [boks(b / 2 - 0.22, t - 0.02, 0.44, 0.44, 0.14), '', boks(0, 0, b, t), boks(b / 2 - 0.28, 0.13, 0.56, 0.05, 0.01)]; },
  hylle: (b, d) => [boks(0, 0, b, d, 0.01), strek([b / 3, 0], [b / 3, d]) + strek([b * 2 / 3, 0], [b * 2 / 3, d])],
  plante: () => [oval(0.25, 0.25, 0.2), [0, 1, 2, 3, 4, 5].map((i) => { const a = i * Math.PI / 3; return strek([0.25, 0.25], [0.25 + Math.cos(a) * 0.19, 0.25 + Math.sin(a) * 0.19]); }).join('')]
};
TEGN.benk = TEGN.servant;
const enkel = (b, d) => [boks(0, 0, b, d, 0.01), strek([0, d - 0.06], [b, d - 0.06])];

async function last() {
  try { const [a, b] = await Promise.all([import('../3d/modell.js'), import('../3d/mobler.js')]); modul = { lesHus: a.lesHus, mobler: b.moblerEtasje }; SV.moblerNr++; SV.scheduleRender(); }
  catch { venter = null; if (!SV.moblerFeil) { SV.moblerFeil = true; SV.toast('Fikk ikke hentet møblene. Prøv igjen når du har nett.'); } }
}
function iEtasjen(etasje) {
  /* bare rom, dører, trapper og høyder flytter på møblene, ikke at et punkt er lagret */
  if (minne.nr !== SV.dataNr) { const form = JSON.stringify([Object.entries(S.rom).map(([id, x]) => [id, x.navn, x.etasje, x.plan]), S.apninger, S.uteplasser, (S.meta || {}).bygg]); if (form === minne.form) minne.nr = SV.dataNr; else minne = { nr: SV.dataNr, form, etasjer: new Map(), hus: null }; }
  if (!minne.etasjer.has(etasje)) {
    let l = [];
    try { minne.hus ||= modul.lesHus({ meta: S.meta, rom: S.rom, apninger: S.apninger, uteplasser: S.uteplasser, punkter: {}, kurser: {}, nett: {}, nettmal: {}, saker: {} }); const e = minne.hus.etasjer.find((x) => x.navn === etasje); if (e) l = modul.mobler(minne.hus, e); } catch (e) { console.warn('Møblene kunne ikke plasseres:', e); }
    minne.etasjer.set(etasje, l);
  }
  return minne.etasjer.get(etasje);
}
const ramme = (t) => { const x = t.flate.map((p) => p[0]), y = t.flate.map((p) => p[1]); return { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) }; };
/** Hvor møblene står i et rom, i meter, så navnet kan vike for dem */
SV.moblerFlater = (etasje, romId) => (modul ? iEtasjen(etasje).filter((t) => t.rom.id === romId).map(ramme) : []);
/** Møblene i en etasje som SVG. Første gang hentes plasseringen, og kartet tegnes på nytt når den er klar. */
SV.moblerTegn = (etasje, valgt, punkter = [], radius = 0) => {
  if (!modul) { venter ||= last(); return []; }
  return iEtasjen(etasje).map((t) => {
    const o = t.sted, f = t.flate, b = Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1]), d = Math.hypot(f[3][0] - f[0][0], f[3][1] - f[0][1]);
    const [flate, inni, over, over2] = (TEGN[t.navn] || enkel)(b, d);
    return s('g', { class: 'p-mobel' + (valgt && t.rom.id !== valgt ? ' svak' : punkter.some((p) => { const r = ramme(t); return p.x > r.x0 - radius && p.x < r.x1 + radius && p.y > r.y0 - radius && p.y < r.y1 + radius; }) ? ' under' : ''), 'aria-hidden': 'true', 'data-mobel': t.navn, transform: `matrix(${o.dx} ${o.dy} ${o.nx} ${o.ny} ${(o.x * M).toFixed(1)} ${(o.y * M).toFixed(1)})` },
      s('path', { d: flate }), inni ? s('path', { d: inni, class: 'inni' }) : null, over ? s('path', { d: over }) : null, over2 ? s('path', { d: over2, class: 'inni' }) : null);
  });
};
