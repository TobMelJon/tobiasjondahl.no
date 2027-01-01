// Kartet øverst på Steder: en globus som blir til et kart når man kommer nær. Lista under har alt det samme, så kartet er bare en annen vei dit.
// Kystlinjene ligger i kart/kyst.json (se kart/lag-kyst.py) og koordinatene i steder-koordinater.json. Ingenting hentes fra andre nettsteder.
import { h } from './hjelp.js';
import { brett } from './sok.js';
import { FARGER } from './relasjoner.js';

const RAD = Math.PI / 180;
const HJEM = { b: 60.25, l: 5.95 }; // Vestlandet
const klem = (x, a, b) => Math.max(a, Math.min(b, x));
const roligNaa = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Regningen, uten skjerm ---------- */

/** Punkt på kula: x mot null grader lengde, y mot øst og z mot nord */
export const kule = (b, l) => [Math.cos(b * RAD) * Math.cos(l * RAD), Math.cos(b * RAD) * Math.sin(l * RAD), Math.sin(b * RAD)];

/** Kula sett rett ovenfra et sted. Ut kommer [x mot høyre, y nedover, hvor nær]; er det siste under 0, ligger punktet på baksiden. */
export function utsyn({ b, l }) {
  const [cb, sb, cl, sl] = [Math.cos(b * RAD), Math.sin(b * RAD), Math.cos(l * RAD), Math.sin(l * RAD)];
  return (x, y, z) => { const inn = cl * x + sl * y; return [cl * y - sl * x, sb * inn - cb * z, cb * inn + sb * z]; };
}

/** Kobler stedene til koordinatene. Navn på samme punkt («Åsnes» og «Aasnes») blir ett. Et sted uten koordinat gjettes aldri. */
export function plasser(steder, koordinater) {
  const slaa = new Map(Object.entries(koordinater).map(([navn, k]) => [brett(navn), k]));
  const punkter = new Map(), uten = [];
  for (const s of steder) {
    const k = slaa.get(s.id);
    if (!k) { uten.push(s); continue; }
    const p = punkter.get(`${k[0]},${k[1]}`) || punkter.set(`${k[0]},${k[1]}`, { b: k[0], l: k[1], omtrent: true, steder: [], ider: new Set() }).get(`${k[0]},${k[1]}`);
    p.steder.push(s);
    if (k[2] !== 'omtrent') p.omtrent = false;
    for (const id of s.personer.keys()) p.ider.add(id);
  }
  return { punkter: [...punkter.values()].sort((x, y) => y.ider.size - x.ider.size), uten };
}

/** Bobler som ville ligget oppå hverandre, blir én. `punkter` har x og y på skjermen og kommer med den største først; arealet følger antallet. */
export function samleBobler(punkter, stor, radius) {
  let bobler = punkter.map((p) => ({ x: p.x, y: p.y, r: radius(p.ider.size), ider: p.ider, punkter: [p] }));
  for (let endret = true; endret;) {
    endret = false;
    const ut = [];
    for (const q of bobler) {
      const i = ut.findIndex((m) => Math.hypot(m.x - q.x, m.y - q.y) < (m.r + q.r) * .86);
      if (i < 0) { ut.push(q); continue; }
      const m = ut[i], ider = new Set([...m.ider, ...q.ider]);
      ut[i] = { x: m.x, y: m.y, r: radius(ider.size), ider, punkter: [...m.punkter, ...q.punkter] };
      endret = true;
    }
    bobler = ut.sort((a, b) => b.ider.size - a.ider.size);
  }
  return bobler;
}

/* ---------- Dataene ---------- */
let hentet = null;
const pakkUt = (tall, skala) => {
  const ut = new Float32Array(tall.length / 2 * 3);
  let l = 0, b = 0;
  for (let i = 0, n = 0; i < tall.length; i += 2) { l += tall[i]; b += tall[i + 1]; const p = kule(b / skala, l / skala); ut[n++] = p[0]; ut[n++] = p[1]; ut[n++] = p[2]; }
  // Midten og radien, så ringer utenfor flaten kan hoppes over
  const m = [0, 0, 0]; for (let i = 0; i < ut.length; i++) m[i % 3] += ut[i];
  const lengde = Math.hypot(...m) || 1; ut.midt = m.map((x) => x / lengde); ut.ut = 0;
  for (let i = 0; i < ut.length; i += 3) ut.ut = Math.max(ut.ut, Math.hypot(ut[i] - ut.midt[0], ut[i + 1] - ut.midt[1], ut[i + 2] - ut.midt[2]));
  return ut;
};
const hent = () => hentet || (hentet = Promise.all(['../kart/kyst.json', '../steder-koordinater.json'].map((f) => fetch(new URL(f, import.meta.url)).then((r) => { if (!r.ok) throw new Error(f); return r.json(); }))).then(([k, steder]) => ({
  lett: k.lett.flater.map((f) => pakkUt(f, k.lett.skala)), land: k.land.flater.map((f) => pakkUt(f, k.land.skala)), grenser: k.grenser.linjer.map((f) => pakkUt(f, k.grenser.skala)), steder
})).catch((e) => { hentet = null; throw e; }));

/* ---------- Kartet ---------- */
const antall = (n) => `${n} ${n === 1 ? 'person' : 'personer'}`;

/* Tall på lerretet. Vanlig tekst får like brede sifre av stilarket, men et lerret kan ikke be skriften om det.
   Her får derfor hvert siffer samme plass: så mye som det bredeste sifferet i skriften som er valgt på lerretet. */
const SIFRE = [...'0123456789'], siffer = (t) => t.length === 1 && t >= '0' && t <= '9';
const sifferBiter = (c, tekst) => {
  const deler = String(tekst).match(/\d|\D+/g) || [], rute = deler.some(siffer) ? Math.max(...SIFRE.map((s) => c.measureText(s).width)) : 0;
  return deler.map((t) => [t, siffer(t) ? rute : c.measureText(t).width]);
};
/** Bredden teksten får når sifrene står i like brede ruter */
export const tallBredde = (c, tekst) => sifferBiter(c, tekst).reduce((s, d) => s + d[1], 0);
/** Tegner teksten med kant og fyll, slik lerretet er stilt inn, og med like brede sifre */
export function tallTekst(c, tekst, x, y) {
  const biter = sifferBiter(c, tekst), hele = biter.reduce((s, d) => s + d[1], 0), just = c.textAlign;
  const start = x - (just === 'center' ? hele / 2 : just === 'right' || just === 'end' ? hele : 0);
  c.textAlign = 'center';
  for (const slag of ['strokeText', 'fillText']) { let p = start; for (const [t, b] of biter) { c[slag](t, p + b / 2, y); p += b; } }
  c.textAlign = just;
}
const liste = (navn) => navn.length < 2 ? navn.join('') : `${navn.slice(0, -1).join(', ')} og ${navn.at(-1)}`;

/** hvem(id) gir slektskapet, og tilLista(sted) går til stedet i lista under */
export function stedskart(app, steder, { hvem, tilLista, valg }) {
  const lerret = h('canvas', { class: 'kart-lerret', tabindex: '0', role: 'img', 'aria-label': 'Kart over stedene. De samme stedene står i lista under. Med tastatur: piltastene flytter, pluss og minus zoomer.' });
  const kort = h('div', { class: 'kart-kort', hidden: true, role: 'group', 'aria-label': 'Valgt sted' });
  const knapp = (tekst, navn, gjor) => h('button', { type: 'button', 'aria-label': navn, title: navn, onclick: gjor }, tekst);
  const flate = h('div', { class: 'kart-flate' }, lerret, h('div', { class: 'kart-knapper' }, knapp('+', 'Zoom inn', () => zoom(1.9)), knapp('−', 'Zoom ut', () => zoom(1 / 1.9))), kort);
  const tegnforklaring = h('p', { class: 'kart-farger' });
  const under = h('div', { class: 'kart-under' }, h('div', { class: 'kart-hopp' }, h('button', { type: 'button', class: 'lenkeknapp', onclick: () => flyTil(HJEM, naer()) }, 'Vestlandet'), h('button', { type: 'button', class: 'lenkeknapp', onclick: () => flyTil(HJEM, hele()) }, 'Hele globusen')), tegnforklaring);
  const rot = h('section', { class: 'kart', 'aria-label': 'Kart' }, flate, under);
  const c = lerret.getContext('2d');

  let data = null, punkter = [], bobler = [], valgt = null, W = 0, H = 0, bestilt = 0, storst = 1, ferd = null;
  const syn = { ...HJEM, r: 0 };
  // Globusen fyller flaten, og Vestlandet er fra Stad til Jæren
  const hele = () => Math.min(W, H) * .46, naer = () => Math.max(hele() * 1.5, Math.min(W * 1.15, H) * 23), mest = () => 90000;
  const radius = (n) => Math.max(4.5, Math.min(1, Math.sqrt(n / storst)) * (W < 600 ? 28 : 36));
  const side = (id) => { const t = hvem(id).type; return t === 'far' ? 0 : t === 'mor' ? 1 : 2; };
  const sider = (ider) => { const n = [0, 0], hvor = ['på farssiden', 'på morssiden']; for (const id of ider) if (side(id) < 2) n[side(id)]++; return liste(n.flatMap((x, i) => !x ? [] : x === ider.size ? [x > 1 ? `Alle ${hvor[i]}` : `På${hvor[i].slice(2)}`] : [`${x} ${hvor[i]}`])); };
  const bestill = () => { if (!bestilt) bestilt = requestAnimationFrame(tegn); };

  /** Legger en ring på lerretet. Det som ligger bak kula, følger kanten, så fyllet blir riktig. */
  const ring = (p, se, lukk) => {
    let fx = 0, fy = 0, fz = 0, forrigeVinkel = null, begynt = false;
    let sx = 0, sy = 0; // punkter tettere enn en halv piksel er ikke til å se, og koster tid
    const til = (x, y) => { x = W / 2 + x * syn.r; y = H / 2 + y * syn.r; if (begynt && Math.abs(x - sx) < .6 && Math.abs(y - sy) < .6) return; if (begynt) c.lineTo(x, y); else c.moveTo(x, y); begynt = true; sx = x; sy = y; };
    const kant = (x, y) => { // langs kanten i små steg
      const v = Math.atan2(y, x);
      if (forrigeVinkel !== null) { const d = Math.atan2(Math.sin(v - forrigeVinkel), Math.cos(v - forrigeVinkel)), n = Math.ceil(Math.abs(d) / .1); for (let i = 1; i < n; i++) til(Math.cos(forrigeVinkel + d * i / n), Math.sin(forrigeVinkel + d * i / n)); }
      til(Math.cos(v), Math.sin(v)); forrigeVinkel = v;
    };
    for (let i = 0; i < p.length + (lukk ? 3 : 0); i += 3) {
      const j = i % p.length, [x, y, z] = se(p[j], p[j + 1], p[j + 2]);
      if (i && z < 0 !== fz < 0) { const t = fz / (fz - z), kx = fx + (x - fx) * t, ky = fy + (y - fy) * t; if (z >= 0) { if (lukk) kant(kx, ky); else { begynt = false; } } forrigeVinkel = null; if (z < 0 && (lukk || begynt)) kant(kx, ky); }
      if (z >= 0) { til(x, y); forrigeVinkel = null; } else if (lukk) kant(x, y); else begynt = false;
      fx = x; fy = y; fz = z;
    }
    if (lukk && begynt) c.closePath();
  };

  /** En ring som ligger helt på baksiden eller utenfor flaten, trenger ingen strek. */
  const synlig = (p, se) => {
    const [x, y, z] = se(...p.midt);
    return z > -p.ut && Math.abs(x) - p.ut < W / 2 / syn.r && Math.abs(y) - p.ut < H / 2 / syn.r;
  };

  function tegn() {
    bestilt = 0;
    if (!data || !W) return;
    if (ferd) ferd(performance.now());
    const stil = getComputedStyle(rot), farge = (n) => stil.getPropertyValue(n).trim(), tett = lerret.width / W, se = utsyn(syn);
    c.setTransform(tett, 0, 0, tett, 0, 0); c.clearRect(0, 0, W, H);
    const kula = () => { c.beginPath(); if (syn.r > Math.hypot(W, H)) c.rect(0, 0, W, H); else c.arc(W / 2, H / 2, syn.r, 0, 7); };
    kula(); c.fillStyle = farge('--kart-hav'); c.fill(); c.save(); c.clip();
    const flater = (syn.r < H * 1.6 ? data.lett : data.land).filter((p) => synlig(p, se));
    c.beginPath(); for (const p of flater) ring(p, se, true);
    c.fillStyle = farge('--kart-land'); c.fill('evenodd'); c.beginPath(); for (const p of flater) ring(p, se, false);
    c.lineJoin = 'round'; c.lineWidth = 1; c.strokeStyle = farge('--kart-kyst'); c.stroke();
    c.beginPath(); for (const p of data.grenser) if (synlig(p, se)) ring(p, se, false);
    c.globalAlpha = .75; c.setLineDash([4, 4]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    c.restore();
    if (syn.r < Math.hypot(W, H)) { kula(); c.lineWidth = 1; c.strokeStyle = farge('--kart-kyst'); c.stroke(); }

    // Boblene
    const paaSkjermen = [];
    for (const p of punkter) { const [x, y, z] = se(...p.kule); if (z > .12) paaSkjermen.push(Object.assign(p, { x: W / 2 + x * syn.r, y: H / 2 + y * syn.r })); }
    bobler = samleBobler(paaSkjermen, storst, radius).filter((b) => b.x > -b.r && b.y > -b.r && b.x < W + b.r && b.y < H + b.r);
    const blekk = farge('--blekk'), papir = farge('--kart-land'), farger = [FARGER.far, FARGER.mor, FARGER.slektning];
    for (const b of [...bobler].reverse()) {
      const deler = [0, 0, 0]; for (const id of b.ider) deler[side(id)]++;
      const omtrent = b.punkter.every((p) => p.omtrent), her = valgt && b.punkter.includes(valgt);
      if (omtrent) { c.beginPath(); c.arc(b.x, b.y, b.r + 6, 0, 7); c.fillStyle = blekk; c.globalAlpha = .13; c.fill(); } // myk kant: et sted i kommunen eller landet
      let v = -Math.PI / 2;
      deler.forEach((n, i) => { if (!n) return; const v2 = v + n / b.ider.size * 2 * Math.PI; c.beginPath(); if (n < b.ider.size) c.moveTo(b.x, b.y); c.arc(b.x, b.y, b.r, v, v2); c.closePath(); c.fillStyle = farger[i]; c.globalAlpha = omtrent ? .62 : .88; c.fill(); v = v2; });
      c.globalAlpha = 1; c.beginPath(); c.arc(b.x, b.y, b.r + (her ? 3 : .5), 0, 7); c.lineWidth = her ? 2.5 : 1; c.strokeStyle = her ? blekk : papir; c.stroke();
    }
    // Navn ved så mange som får plass, og de største først
    const opptatt = [[W - 62, 0, W, 112], ...bobler.map((b) => [b.x - b.r * .9, b.y - b.r * .9, b.x + b.r * .9, b.y + b.r * .9])], str = W < 600 ? 14 : 15;
    c.font = `${str}px ${stil.fontFamily}`; c.textBaseline = 'middle'; c.lineWidth = 3.5; c.strokeStyle = papir; c.fillStyle = blekk;
    bobler.forEach((b) => {
      if (b.r > 13) { const n = String(b.ider.size); c.save(); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = `600 ${Math.min(17, b.r * .8)}px ${stil.fontFamily}`; c.strokeStyle = 'rgba(20,16,10,.5)'; c.lineWidth = 2.5; tallTekst(c, n, b.x, b.y + 1); c.restore(); }
      const navn = b.punkter[0].steder[0].navn + (b.punkter.length > 1 ? ' m.fl.' : ''), l = tallBredde(c, navn);
      for (const [x, y] of [[b.x + b.r + 6, b.y], [b.x - b.r - 6 - l, b.y], [b.x - l / 2, b.y + b.r + str * .75], [b.x - l / 2, b.y - b.r - str * .75]]) {
        const f = [x - 2, y - str * .6, x + l + 2, y + str * .6];
        if (f[0] < 4 || f[2] > W - 4 || f[1] < 2 || f[3] > H - 2 || opptatt.some((o) => o[0] < f[2] && o[2] > f[0] && o[1] < f[3] && o[3] > f[1])) continue;
        opptatt.push(f); tallTekst(c, navn, x, y + 1); break;
      }
    });
    if (valgt) { const b = bobler.find((x) => x.punkter.includes(valgt)); if (b) visKort(b); else lukk(); }
    Object.assign(valg, { b: syn.b, l: syn.l, r: syn.r / H });
    if (ferd) bestill();
  }

  /* ---------- Å flytte seg ---------- */
  const stopp = () => { ferd = null; };
  const til = (b, l, r) => { syn.b = klem(b, -80, 84); syn.l = ((l + 540) % 360) - 180; syn.r = klem(r, hele(), mest()); bestill(); };
  function flyTil(maal, r, tid = 900) {
    if (roligNaa()) { stopp(); til(maal.b, maal.l, r); return; }
    const fra = { ...syn }, start = performance.now(), dl = ((maal.l - fra.l + 540) % 360) - 180;
    ferd = (naa) => {
      const t = klem((naa - start) / tid, 0, 1), e = t * t * t * (t * (t * 6 - 15) + 10), rr = fra.r * Math.pow(r / fra.r, e);
      // Stedet nærmer seg like fort på skjermen hele veien
      const m = Math.abs(r / fra.r - 1) < .01 ? e : klem((1 / fra.r - 1 / rr) / (1 / fra.r - 1 / r), 0, 1);
      til(fra.b + (maal.b - fra.b) * m, fra.l + dl * m, rr);
      if (t >= 1) stopp();
    };
    bestill();
  }
  const sted = (x, y) => { // hvilket punkt på kula som ligger der på skjermen
    const u = (x - W / 2) / syn.r, v = (y - H / 2) / syn.r, d = u * u + v * v;
    if (d > .98) return null;
    const z = Math.sqrt(1 - d), sb = Math.sin(syn.b * RAD), cb = Math.cos(syn.b * RAD);
    return { b: Math.asin(z * sb - v * cb) / RAD, l: syn.l + Math.atan2(u, z * cb + v * sb) / RAD };
  };
  const zoomVed = (f, x, y) => { stopp(); const foer = sted(x, y); til(syn.b, syn.l, syn.r * f); const etter = foer && sted(x, y); if (etter) til(syn.b + foer.b - etter.b, syn.l + foer.l - etter.l, syn.r); };
  const zoom = (f) => flyTil({ b: syn.b, l: syn.l }, klem(syn.r * f, hele(), mest()), 350);
  const dra = (dx, dy) => til(syn.b + dy / syn.r / RAD, syn.l - dx / syn.r / RAD / Math.max(.25, Math.cos(syn.b * RAD)), syn.r);

  const fingre = new Map(); let flyttet = 0, knip = 0;
  const der = (e) => { const r = lerret.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const finn = (x, y) => bobler.map((b) => [b, Math.hypot(b.x - x, b.y - y) - b.r]).filter(([, d]) => d < 14).sort((a, b) => a[1] - b[1])[0]?.[0];
  lerret.addEventListener('pointerdown', (e) => { if (e.button) return; stopp(); try { lerret.setPointerCapture(e.pointerId); } catch { /* pekeren er alt borte */ } fingre.set(e.pointerId, der(e)); if (fingre.size === 1) flyttet = 0; else { flyttet = 99; knip = 0; } });
  lerret.addEventListener('pointermove', (e) => {
    const naa = der(e), foer = fingre.get(e.pointerId);
    if (!foer) { lerret.style.cursor = finn(...naa) ? 'pointer' : ''; return; }
    fingre.set(e.pointerId, naa);
    const [dx, dy] = [naa[0] - foer[0], naa[1] - foer[1]]; flyttet += Math.hypot(dx, dy);
    if (flyttet < 5) return;
    dra(dx / fingre.size, dy / fingre.size);
    if (fingre.size === 2) { const [a, b] = [...fingre.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (knip) zoomVed(l / knip, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); knip = l; }
  });
  const slipp = (e) => { if (!fingre.delete(e.pointerId)) return; knip = 0; if (e.type === 'pointerup' && flyttet < 5) trykk(finn(...der(e))); };
  lerret.addEventListener('pointerup', slipp); lerret.addEventListener('pointercancel', slipp);
  lerret.addEventListener('dblclick', (e) => { if (!finn(...der(e))) zoomVed(2, ...der(e)); });
  // Hjulet ruller siden som vanlig til man har trykket i kartet
  lerret.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey && document.activeElement !== lerret) return; e.preventDefault(); zoomVed(Math.exp(-klem(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? .01 : .003)), ...der(e)); }, { passive: false });
  lerret.addEventListener('pointerleave', () => { if (!fingre.size && !lerret.matches(':focus-visible')) lerret.blur(); });
  lerret.addEventListener('keydown', (e) => {
    const steg = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (steg) { stopp(); dra(...steg); } else if (e.key === '+' || e.key === '=') zoom(1.6); else if (e.key === '-') zoom(1 / 1.6); else return;
    e.preventDefault();
  });
  rot.addEventListener('keydown', (e) => { if (e.key === 'Escape' && valgt) { const tilbake = kort.contains(document.activeElement); lukk(); bestill(); if (tilbake) lerret.focus({ preventScroll: true }); } });

  /* ---------- Kortet om en boble ---------- */
  let kortFor = '';
  const lukk = () => { valgt = null; kort.hidden = true; kortFor = ''; };
  /** Går det an å skille boblen ved å zoome? */
  const kanDeles = (b) => b.punkter.length > 1 && syn.r < mest() * .98;
  const del = (b) => {
    const a = b.punkter[0], avst = Math.max(...b.punkter.slice(1).map((p) => Math.hypot(p.x - a.x, p.y - a.y)));
    flyTil({ b: a.b, l: a.l }, klem(syn.r * klem(H * .3 / Math.max(1, avst), 1.8, 9), hele(), mest()));
  };
  function trykk(b) {
    if (!b) { lukk(); bestill(); return; }
    if (valgt && b.punkter.includes(valgt)) { if (kanDeles(b)) { lukk(); del(b); } else tilLista(b.punkter[0].steder[0]); return; }
    valgt = b.punkter[0]; bestill();
  }
  function visKort(b) {
    const alle = b.punkter.flatMap((p) => p.steder).sort((x, y) => y.personer.size - x.personer.size), id = alle.map((s) => s.id).join('|');
    if (id !== kortFor) {
      kortFor = id;
      const navn = [...b.ider].map((x) => app.slekt.byId.get(x)).filter(Boolean).sort((x, y) => hvem(x.id).avstand - hvem(y.id).avstand).slice(0, 3).map((p) => p.navn), rest = b.ider.size - navn.length;
      const lenke = (s, tekst) => h('button', { type: 'button', class: 'lenkeknapp', onclick: () => tilLista(s) }, tekst);
      kort.replaceChildren(...[h('button', { type: 'button', class: 'kart-lukk', 'aria-label': 'Lukk', onclick: () => { lukk(); bestill(); lerret.focus({ preventScroll: true }); } }, '×'),
        h('strong', {}, alle.length > 1 ? `${alle[0].navn} og ${alle.length - 1} til` : alle[0].navn), h('p', { class: 'kart-antall' }, antall(b.ider.size), b.punkter.every((p) => p.omtrent) ? ', omtrent her' : ''),
        h('p', { class: 'kart-antall' }, sider(b.ider)), h('p', {}, rest > 0 ? `${navn.join(', ')} og ${rest} til` : liste(navn)),
        alle.length > 1 ? h('ul', {}, alle.slice(0, 5).map((s) => h('li', {}, lenke(s, s.navn), ` ${s.personer.size}`)), alle.length > 5 ? h('li', {}, `og ${alle.length - 5} steder til`) : null) : lenke(alle[0], 'Se det i lista'),
        kanDeles(b) ? h('button', { type: 'button', class: 'lenkeknapp', onclick: () => { lukk(); del(b); } }, 'Zoom inn') : null].filter(Boolean));
    }
    kort.hidden = false;
    if (W < 600) { kort.style.left = kort.style.top = ''; return; }
    const kb = kort.offsetWidth, kh = kort.offsetHeight, hoyre = b.x + b.r + 14 + kb < W - 64;
    kort.style.left = `${klem(hoyre ? b.x + b.r + 14 : b.x - b.r - 14 - kb, 10, W - kb - 10)}px`; kort.style.top = `${klem(b.y - kh / 2, 10, H - kh - 10)}px`;
  }

  /* ---------- Oppstart ---------- */
  const maal = () => {
    const w = flate.clientWidth, hoyde = flate.clientHeight;
    if (!w || (w === W && hoyde === H)) return;
    const foer = H; W = w; H = hoyde;
    const tett = Math.min(devicePixelRatio || 1, 2); lerret.width = Math.round(W * tett); lerret.height = Math.round(H * tett);
    if (syn.r) syn.r = klem(syn.r * H / foer, hele(), mest());
    bestill();
  };
  new ResizeObserver(maal).observe(flate);
  hent().then((d) => {
    const p = plasser(steder, d.steder);
    punkter = p.punkter.map((x) => ({ ...x, kule: kule(x.b, x.l) }));
    if (!punkter.length) { rot.remove(); return; }
    storst = Math.max(12, punkter[0].ider.size); data = d; maal();
    const alle = new Set(punkter.flatMap((x) => [...x.ider])), n = [0, 0, 0]; for (const id of alle) n[side(id)]++;
    if (n[0] || n[1]) tegnforklaring.append(...[['Farssiden', FARGER.far], ['Morssiden', FARGER.mor], ['Andre', FARGER.slektning]].filter((_, i) => n[i]).map(([t, f]) => h('span', {}, h('i', { style: { background: f } }), t)));
    if (punkter.some((x) => x.omtrent)) tegnforklaring.append(h('span', {}, h('i', { class: 'omtrent' }), 'Omtrent her'));
    if (p.uten.length) under.append(h('details', { class: 'kart-uten' }, h('summary', {}, `Ikke på kartet ennå: ${p.uten.length} ${p.uten.length === 1 ? 'sted' : 'steder'}`), h('ul', {}, p.uten.map((s) => h('li', {}, h('button', { type: 'button', class: 'lenkeknapp', onclick: () => tilLista(s) }, s.navn), ` ${s.personer.size}`)))));
    if (valg.r) { til(valg.b, valg.l, valg.r * H); return; } // som da man gikk
    if (roligNaa()) { til(HJEM.b, HJEM.l, naer()); return; }
    til(HJEM.b - 12, HJEM.l, hele());
    setTimeout(() => { if (rot.isConnected && !ferd && syn.r === hele() && !fingre.size) flyTil(HJEM, naer(), 1900); }, 700);
  }).catch(() => { flate.replaceChildren(h('p', { class: 'kart-feil' }, 'Kartet lot seg ikke hente. Alle stedene står i lista under.')); under.remove(); });
  return rot;
}
