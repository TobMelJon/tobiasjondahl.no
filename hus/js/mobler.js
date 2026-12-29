// Møblene på etasjekartet, sett rett ovenfra. De er eksempler til noen flytter på dem i «Flytt ting» eller «Rediger plan». Da ligger stedet i rom.mobler.
// Plassen til hvert møbel kommer fra 3d/mobler.js, så kartet og 3D-visningen alltid viser det samme.
const SV = window.SV;
const { S, s, clone, write } = SV;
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
  if (SV.moblerFrisk || minne.nr !== SV.dataNr) { const form = JSON.stringify([Object.entries(S.rom).map(([id, x]) => [id, x.navn, x.etasje, x.plan, x.mobler]), S.apninger, S.uteplasser, (S.meta || {}).bygg]); if (form === minne.form) minne.nr = SV.dataNr; else minne = { nr: SV.dataNr, form, etasjer: new Map(), hus: null }; if (SV.moblerFrisk) minne.nr = -1; }
  if (!minne.etasjer.has(etasje)) {
    let l = [];
    try { minne.hus ||= modul.lesHus({ meta: S.meta, rom: S.rom, apninger: S.apninger, uteplasser: S.uteplasser, punkter: {}, kurser: {}, nett: {}, nettmal: {}, saker: {} }); const e = minne.hus.etasjer.find((x) => x.navn === etasje); if (e) l = modul.mobler(minne.hus, e); } catch (e) { console.warn('Møblene kunne ikke plasseres:', e); }
    minne.etasjer.set(etasje, l);
  }
  return minne.etasjer.get(etasje);
}
/* «kommode-2» vises som «Kommode 2» */
const navnPaa = (id) => SV.stor(id.replace(/-(\d+)$/, ' $1'));
const ramme = (t) => { const x = t.flate.map((p) => p[0]), y = t.flate.map((p) => p[1]); return { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) }; };
/** Hvor møblene står i et rom, i meter, så navnet kan vike for dem */
SV.moblerFlater = (etasje, romId) => (modul ? iEtasjen(etasje).filter((t) => t.rom.id === romId).map(ramme) : []);
/** Møblene i en etasje som SVG. Første gang hentes plasseringen, og kartet tegnes på nytt når den er klar. */
SV.moblerTegn = (etasje, valgt, punkter = [], radius = 0, rediger = null) => {
  if (!modul) { venter ||= last(); return []; }
  return iEtasjen(etasje).map((t) => {
    const o = t.sted, f = t.flate, b = Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1]), d = Math.hypot(f[3][0] - f[0][0], f[3][1] - f[0][1]);
    const [flate, inni, over, over2] = (TEGN[t.navn] || enkel)(b, d);
    return s('g', { class: 'p-mobel' + (t.flyttet ? ' egen' : '') + (rediger ? ' flyttbar' + (rediger.valgt === t.rom.id + '/' + t.id ? ' valgt' : '') : '') + (!rediger && valgt && t.rom.id !== valgt ? ' svak' : !rediger && punkter.some((p) => { const r = ramme(t); return p.x > r.x0 - radius && p.x < r.x1 + radius && p.y > r.y0 - radius && p.y < r.y1 + radius; }) ? ' under' : ''), ...(rediger ? { 'data-mid': t.id, 'data-mrom': t.rom.id, tabindex: '0', role: 'button', 'aria-pressed': String(rediger.valgt === t.rom.id + '/' + t.id), 'aria-label': `${navnPaa(t.id)} i ${t.rom.navn || 'rommet'}. Piltastene flytter, R dreier.` } : { 'aria-hidden': 'true' }), 'data-mobel': t.navn, transform: `matrix(${o.dx} ${o.dy} ${o.nx} ${o.ny} ${(o.x * M).toFixed(1)} ${(o.y * M).toFixed(1)})` },
      s('path', { d: flate }), inni ? s('path', { d: inni, class: 'inni' }) : null, over ? s('path', { d: over }) : null, over2 ? s('path', { d: over2, class: 'inni' }) : null);
  });
};

/* ---------- flytte på dem: rom.mobler ---------- */
/* Bare det noen har flyttet eller tatt bort, lagres: [{ id, x, y, vinkel }] eller [{ id, borte: true }]. Uten feltet står alt som før. */
const egne = (romId) => { const l = (S.rom[romId] || {}).mobler; return Array.isArray(l) ? l.filter((q) => q && q.id) : []; };
const iRommet = (romId) => (modul && S.rom[romId] ? iEtasjen(S.rom[romId].etasje).filter((t) => t.rom.id === romId) : []);
const medListe = (r, l) => { const ny = clone(r); if (l.length) ny.mobler = l; else delete ny.mobler; return ny; };
const lagre = (romId, l, nokkel) => { const gjor = () => write('rom', romId, medListe(S.rom[romId], l)); return nokkel ? SV.steg.samlet(nokkel, gjor) : gjor(); };
const byttet = (romId, felt) => [...egne(romId).filter((q) => q.id !== felt.id), felt];
/** Rommet slik det blir om møbelet settes der, uten at noe lagres */
function forhand(romId, felt) {
  const k = (v) => Math.max(0, Math.min(1, v));
  return medListe(S.rom[romId], byttet(romId, { id: felt.id, x: k(felt.x), y: k(felt.y), vinkel: felt.vinkel || 0 }));
}
/** Stedet møbelet faktisk får, når det holdes inne i rommet */
function stedet(romId, felt) {
  const gml = S.rom[romId]; S.rom[romId] = forhand(romId, felt); SV.moblerFrisk = true;
  try { const t = iRommet(romId).find((q) => q.id === felt.id && q.flyttet); return t ? { id: t.id, x: t.x, y: t.y, vinkel: t.vinkel } : null; } finally { S.rom[romId] = gml; SV.moblerFrisk = false; }
}
const inniFlate = (f, x, y, luft) => { let v = Infinity; const areal = f.reduce((a, p, i) => { const q = f[(i + 1) % 4]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1; f.forEach((p, i) => { const q = f[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; v = Math.min(v, areal * ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / l); }); return v >= -luft ? v : null; };
SV.mobler = {
  navn: navnPaa, iRommet, egne, forhand,
  borte: (romId) => egne(romId).filter((q) => q.borte === true).map((q) => q.id),
  finn: (romId, id) => iRommet(romId).find((t) => t.id === id) || null,
  /** Har noen flyttet på noe i huset? Da er de ikke lenger bare eksempler. */
  noen: () => Object.values(S.rom).some((r) => Array.isArray(r.mobler) && r.mobler.some((q) => q && q.id && q.borte !== true)),
  tekst: (etasje) => { const l = modul ? iEtasjen(etasje) : [], n = l.filter((t) => t.flyttet).length; return !l.length || n === l.length ? '' : n ? 'Møblene som ikke er flyttet, er eksempler.' : 'Møblene er eksempler.'; },
  /** Møbelet på et sted i meter. luft er hvor langt utenfor fingeren kan være. */
  ved: (etasje, x, y, luft = 0) => (modul ? iEtasjen(etasje) : []).map((t) => ({ t, v: inniFlate(t.flate, x, y, luft) })).filter((o) => o.v != null).sort((a, b) => (b.v >= 0) - (a.v >= 0) || (b.v < 0 ? b.v - a.v : a.v - b.v)).map((o) => o.t)[0] || null,
  /** Gir false når det ikke er plass */
  sett: (romId, felt, nokkel) => { const n = stedet(romId, felt); if (!n) return false; lagre(romId, byttet(romId, n), nokkel); return n; },
  taBort: (romId, id) => lagre(romId, byttet(romId, { id, borte: true })),
  /** Tilbake til plassen appen ville valgt */
  tilbake: (romId, id) => lagre(romId, egne(romId).filter((q) => q.id !== id)),
  nullstill: (romId) => lagre(romId, [])
};
