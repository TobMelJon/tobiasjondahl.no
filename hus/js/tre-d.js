// Inngangen til 3D-visningen. Selve modulen (3d/hus3d.js, se DATAMODELL.md) lastes først når noen åpner siden,
// og appen virker som før uten den.
import * as Smart from './smart.js';
import { ark } from './sak.js';
import { bakBildene } from './prosjekt.js';
const SV = window.SV;
const { S, ui, h, btn, rw, liste } = SV;

const vert = h('div', { class: 'tre-d-flate' });
const st = { hus: null, tilstand: 'av', feil: '', forsok: 0, tapt: 0, nr: -1, etasje: null, kurs: '', valgt: null, lag: { el: true, nett: false, saker: false, tak: true, sol: false, spreng: false, mobler: false } };
const LAG = [['el', 'El'], ['nett', 'Nett'], ['saker', 'Saker'], ['tak', 'Tak'], ['sol', 'Solkart'], ['spreng', 'Del opp']];
/* Utseendet kan velges i adressen (?utseende=kveld), ellers det som sist ble valgt på denne enheten */
const NAVN = [['naturtro', 'Naturtro'], ['papp', 'Hvit modell'], ['strek', 'Strektegning'], ['blakopi', 'Blåkopi'], ['kveld', 'Kveld']];
const husket = (k, l) => { let v = new URLSearchParams(location.search).get(k); if (!l.some((q) => q[0] === v)) try { v = localStorage.getItem('hus.3d.' + k); } catch { v = null; } return l.some((q) => q[0] === v) ? v : l[0][0]; };
const husk = (k, v) => { try { localStorage.setItem('hus.3d.' + k, v); } catch { /* privat vindu */ } const u = new URL(location.href); if (u.searchParams.has(k)) { u.searchParams.delete(k); history.replaceState(history.state, '', u); } };
const FERD = [['snu', '3D', 'Se huset utenfra eller en etasje på skrå. Dra for å snu.'], ['kart', 'Kart', 'Rett ovenfra, som en plantegning'], ['gaa', 'Inne', 'Gå rundt inne i huset'], ['snitt', 'Snitt', 'Skjær huset i to og se alle etasjene fra siden']];
const FORKLART = { el: 'Vis stikk, lys og andre punkter', nett: 'Vis ruter, wifi og kabler', saker: 'Vis rom med åpne saker', tak: 'Hele huset med eller uten tak', sol: 'Hvor sola skinner', spreng: 'Løft etasjene fra hverandre' };
/* Smarthuset oppå modellen: hvilke lys som er på, hvor varmt det er og hva som bruker strøm */
const SMART = [['', 'Av'], ['lys', 'Lys'], ['varme', 'Temperatur'], ['strom', 'Strømbruk'], ['apent', 'Dører og vinduer'], ['natt', 'God natt'], ['dogn', 'Et døgn']];
/* Det som er skjult i appen, står i SV.AV (kjerne.js). Koden her er den samme, bare inngangene er borte. */
const paa = (k) => (SV.paa ? SV.paa(k) : !(SV.AV || []).includes(k)), smartValg = () => SMART.filter(([k]) => !['natt', 'dogn'].includes(k) || paa(k));
st.smart = husket('smart', smartValg()); st.brikke = null;
const snitt = (l) => l.reduce((a, b) => a + b, 0) / l.length, erTall = (v) => typeof v === 'number' && Number.isFinite(v), watt = (w) => (w >= 1000 ? `${String(Math.round(w / 100) / 10).replace('.', ',')} kW` : `${Math.round(w)} W`);
const lampene = () => Smart.enheter().filter((e) => ['lys', 'dimmer'].includes(e.type) && 'onoff' in e.evner && S.rom[e.rom]), niva = (e) => (!e.evner.onoff ? 0 : erTall(e.evner.dim) ? Math.max(0.15, e.evner.dim) : 1);
/* Rom som andre bor i, er ikke med i «God natt». Valget ligger i rom.godNatt. Er det ikke tatt, foreslås utleiedelen holdt utenfor. */
const utleid = (r) => r.del === 'Utleiedel' || /utleie/i.test(r.navn || ''), medINatt = (id) => { const r = S.rom[id]; return !r || (typeof r.godNatt === 'boolean' ? r.godNatt : !utleid(r)); };
const inneLys = () => lampene().filter((e) => S.rom[e.rom].etasje !== 'Ute' && medINatt(e.rom));
function velgNattrom() {
  const rom = SV.romSortert().filter((r) => r.etasje !== 'Ute'), med = new Set(rom.filter((r) => medINatt(r.id)).map((r) => r.id)), nytt = rom.some((r) => typeof r.godNatt !== 'boolean' && utleid(r)), boks = h('div', { class: 'sak-brikker', role: 'group', 'aria-label': 'Rom som er med' });
  const tegn = () => boks.replaceChildren(...rom.map((r) => h('button', { type: 'button', class: 'btn lagknapp', 'aria-pressed': String(med.has(r.id)), onclick: () => { if (!med.delete(r.id)) med.add(r.id); tegn(); } }, r.navn || 'Uten navn'))); tegn();
  ark('Rom i God natt', h('div', { style: 'grid-column:1/-1' }, h('p', { style: 'margin:0 0 14px', text: 'Knappen slukker bare lys i rommene som er valgt her. De andre rommene telles ikke med.' + (nytt ? ' Utleiedelen er foreslått holdt utenfor.' : '') }), boks), () => {
    /* bare det som er endret eller foreslått, skrives */
    const l = rom.filter((r) => med.has(r.id) !== medINatt(r.id) || (typeof r.godNatt !== 'boolean' && utleid(r))); let g; for (const r of l) if (S.rom[r.id]) { const x = SV.clone(S.rom[r.id]); delete x.id; x.godNatt = med.has(r.id); g = SV.write('rom', r.id, x) || g; }
    if (l.length) { visSmart(); SV.render(); SV.toast('Valget er lagret.', g); } return '';
  });
}
function slukkAlt() { for (const e of inneLys()) if (e.evner.onoff) Smart.sett(e.id, 'onoff', false).catch((x) => SV.toast(x.message || 'Lyset svarte ikke.')); }
let slutt = null, sistSmart = '';
/* Varme, Strøm og Åpent farger gulvene. Med hele huset framme deles det opp, så alle etasjene synes. Slås «Del opp» av, løftes bare taket. */
const innsyn = () => (['varme', 'strom', 'apent', 'natt'].includes(st.smart) || !!st.varme) && !st.etasje && st.ferd === 'snu';
const lagNaa = () => { const l = lagUten(); return st.varme && !st.kurs ? { ...l, el: false, nett: false, saker: false, sol: false } : l; };
const lagUten = () => (st.ferd === 'snitt' ? { ...st.lag, tak: true, spreng: false, el: st.lag.el && !!st.kurs, sol: st.smart === 'dogn' || (st.lag.sol && st.smart !== 'lys') } : innsyn() ? { ...st.lag, el: st.lag.el && (st.smart !== 'natt' || !!st.kurs), tak: false, spreng: !st.samlet } : st.smart === 'dogn' ? { ...st.lag, sol: true, el: false } : { ...st.lag, tak: st.lag.tak && (!st.etasje || st.ferd !== 'snu'), sol: st.lag.sol && st.smart !== 'lys' });
let sistLag = '';
/* Varmekartet på gulvene. Lagene, tallene og fargene er de samme som på Plan (varmekart.js). Smart og varmekart farger de samme gulvene, så bare ett av dem er på. */
const varmelagene = () => (SV.varme && SV.varme.celler ? SV.varme.lagene() : []), varmeNokkel = () => [st.varme, SV.dataNr, SV.varme.st.form, st.varme === 'naa' ? st.varmeNr : ''].join('|');
st.varme = new URLSearchParams(location.search).get('varmekart') || ''; st.varmeNr = 0; let sistVarme = '', varmeSlutt = null;
function visVarme() {
  const hus = st.hus; if (!hus || !hus.settVarmekart) return; if (st.varme && !varmelagene().some((q) => q[0] === st.varme)) st.varme = '';
  if ((st.varme !== 'naa' || !st.varme) && varmeSlutt) { varmeSlutt(); varmeSlutt = null; } if (!st.varme) { if (sistVarme) hus.settVarmekart(null); sistVarme = ''; st.varmeInfo = null; return; }
  if (st.varme === 'naa' && !varmeSlutt) varmeSlutt = Smart.lytt(() => { clearTimeout(st.varmeVent); st.varmeVent = setTimeout(() => { st.varmeNr++; if (st.hus && st.varme === 'naa') SV.scheduleRender(); }, 200); });
  const n = varmeNokkel(); if (n === sistVarme) return; sistVarme = n; const e = Object.fromEntries(etasjene().map((k) => [k, SV.varme.celler(k, { lag: st.varme })])), v = Object.values(e)[0] || SV.varme.celler('', { lag: st.varme }), k = st.varme;
  st.varmeInfo = v; hus.settVarmekart(v.tom ? null : { etasjer: e, farge: (x) => SV.varme.farge(x, k), rom: v.rom });
}
const velgVarme = (v) => { st.varme = v; st.samlet = false; if (v) { if (st.smart) { st.smart = ''; husk('smart', ''); visSmart(true); } if (st.kurs) { st.kurs = ''; st.hus.settKurs(null); } } sistVarme = v ? '' : sistVarme; visVarme(); visLag(); };
function varmeBrikke() {
  const v = st.varme && !st.kurs && st.varmeInfo; if (!v) return null; const k = st.varme;
  if (v.tom) return h('div', { class: 'tre-d-smart tre-d-varme', role: 'status' }, h('p', { text: v.tom }), v.knapp ? rw(btn(v.knapp[0], v.knapp[1], 'mini')) : null);
  return h('div', { class: 'tre-d-smart tre-d-varme', role: 'group', 'aria-label': 'Hva fargene betyr' }, k === 'naa' && SV.smartEksempel && SV.smartEksempel() ? h('b', { text: 'Eksempel' }) : null, h('div', { 'aria-hidden': 'true' }, h('i', { style: `background:linear-gradient(90deg,${[0, 0.33, 0.67, 1].map((x) => SV.varme.farge(x, k)).join()})` }), h('span', null, v.merker.map((t) => h('small', { text: t })))), h('p', { text: v.tekst }));
}
function visLag() { if (!st.hus) return; const l = lagNaa(), n = JSON.stringify(l); if (n !== sistLag) { sistLag = n; st.hus.settLag(l); } }
function visSmart(ny) {
  const hus = st.hus; if (!hus || !hus.settLamper) return; Smart.koble({ rom: S.rom, punkter: S.punkter });
  /* Et døgn er alltid et eksempel, og rører ikke de ekte lysene. Kveld er mørk hele døgnet, så da brukes det vanlige utseendet. */
  if (hus.settDogn) hus.settDogn(false);
  if (st.smart === 'dogn') { if (slutt) { slutt(); slutt = null; } hus.settLamper(null); hus.settVarme(null); hus.settLys(null); sistSmart = 'dogn'; st.brikke = null; hus.settUtseende(st.utseende === 'kveld' ? 'naturtro' : st.utseende); visLag(); if (hus.settDogn) hus.settDogn(true); return; }
  if (!st.smart) { if (slutt) { slutt(); slutt = null; } if (sistSmart) { hus.settLamper(null); hus.settVarme(null); hus.settLys(null); } sistSmart = ''; st.brikke = null; hus.settUtseende(st.utseende); return; }
  if (!slutt) slutt = Smart.lytt(() => { clearTimeout(st.smartVent); st.smartVent = setTimeout(() => { if (st.hus && visSmart()) SV.scheduleRender(); }, 30); });
  const alle = Smart.enheter(), lys = {}, varme = {}, strom = {}; let brikke;
  if (st.smart === 'lys') {
    /* Bare det som er på, lyser. Rom uten smarte lys er mørke. */
    for (const id in S.rom) lys[id] = 0; const l = lampene(); for (const e of l) lys[e.rom] = Math.max(lys[e.rom], niva(e)); const paa = l.filter((e) => e.evner.onoff).length;
    brikke = { lamper: l.map((e) => ({ id: e.id, rom: e.rom, punkt: e.punkt, navn: e.navn, paa: !!e.evner.onoff })), lys, tekst: l.length ? `${paa} av ${l.length} lys er på` : 'Ingen smarte lys i rommene' };
  } else if (st.smart === 'varme') {
    /* En føler i rommet er bedre enn termostaten, som kan måle i gulvet */
    const m = alle.filter((e) => S.rom[e.rom] && erTall(e.evner.measure_temperature)); for (const id of new Set(m.map((e) => e.rom))) { const her = m.filter((e) => e.rom === id), f = her.filter((e) => e.type === 'føler'); varme[id] = Math.round(snitt((f.length ? f : her).map((e) => e.evner.measure_temperature)) * 10) / 10; }
    brikke = { varme, tekst: m.length ? '' : 'Ingen målere i rommene', skala: m.length > 0 };
  } else if (st.smart === 'natt') {
    /* Runden før du legger deg: lys som er på inne, åpne vinduer, åpne og ulåste dører. Utelyset får stå. */
    const igjen = {}, sett = {}, ting = (e, tekst, niva = 'obs') => { (igjen[e.rom] ||= []).push(tekst); if (sett[e.rom] !== 'fare') sett[e.rom] = niva; }, navn = (l) => [...new Set(l.map((e) => (S.rom[e.rom] || {}).navn || e.navn))].join(', ');
    const l = inneLys(), paa = l.filter((e) => e.evner.onoff), her = alle.filter((e) => medINatt(e.rom)), apne = her.filter((e) => e.evner.alarm_contact), ulaast = her.filter((e) => e.evner.locked === false), fare = alle.filter((e) => e.evner.alarm_water || e.evner.alarm_smoke);
    for (const e of [...l, ...her.filter((e) => ['alarm_contact', 'locked', 'alarm_water', 'alarm_smoke'].some((k) => k in e.evner))]) sett[e.rom] ||= 'ok';
    for (const e of fare) ting(e, e.evner.alarm_smoke ? 'Røyk' : 'Vann', 'fare'); for (const e of apne) ting(e, e.type === 'vindu' ? 'Vindu åpent' : 'Dør åpen'); for (const e of ulaast) ting(e, 'Ulåst'); for (const r of new Set(paa.map((e) => e.rom))) ting({ rom: r }, 'Lys på');
    const tilstand = {}; for (const id in sett) if (S.rom[id]) tilstand[id] = { tekst: igjen[id] ? [...new Set(igjen[id])].map((x, i) => (i ? x.toLowerCase() : x)).join(', ') : 'Klart', niva: sett[id], stille: sett[id] === 'ok' };
    const mangler = [fare.length && `${fare.some((e) => e.evner.alarm_smoke) ? 'Røyk' : 'Vann'}: ${navn(fare)}`, apne.length && `Åpent: ${navn(apne)}`, ulaast.length && `Ulåst: ${navn(ulaast)}`, paa.length && `${paa.length} lys på`].filter(Boolean);
    brikke = { tilstand, tekst: mangler.join(' · ') || (Object.keys(sett).length ? 'Alt er lukket og slukket. God natt!' : 'Ingen lys eller følere i rommene'), slukk: paa.length, rom: true };
  } else if (st.smart === 'apent') {
    /* Føleren vet hvilket rom den står i, men ikke hvilket vindu. Derfor står det på rommet. */
    const tilstand = {}, sett = (id, tekst, niva) => { const o = tilstand[id], v = { ok: 0, obs: 1, fare: 2 }; if (!o || v[niva] > v[o.niva]) tilstand[id] = { tekst, niva }; else if (v[niva] === v[o.niva] && niva !== 'ok' && !o.tekst.includes(tekst)) o.tekst += ', ' + tekst.toLowerCase(); }, m = alle.filter((e) => ['alarm_contact', 'alarm_motion', 'alarm_water', 'alarm_smoke'].some((k) => k in e.evner)), apne = m.filter((e) => e.evner.alarm_contact), antall = m.filter((e) => 'alarm_contact' in e.evner).length, fare = m.filter((e) => e.evner.alarm_water || e.evner.alarm_smoke), rom = (e) => (S.rom[e.rom] || {}).navn || e.navn;
    for (const e of m) if (S.rom[e.rom]) { const v = e.evner; if (v.alarm_smoke) sett(e.rom, 'Røyk', 'fare'); else if (v.alarm_water) sett(e.rom, 'Vann', 'fare'); else if (v.alarm_contact) sett(e.rom, e.type === 'vindu' ? 'Vindu åpent' : 'Dør åpen', 'obs'); else if (v.alarm_motion) sett(e.rom, 'Bevegelse', 'ok'); else if ('alarm_contact' in v) sett(e.rom, 'Lukket', 'ok'); else sett(e.rom, 'Alt i orden', 'ok'); if (v.alarm_motion && tilstand[e.rom].niva === 'ok') tilstand[e.rom].tekst = 'Bevegelse'; }
    brikke = { tilstand, tekst: [fare.length && `${fare.some((e) => e.evner.alarm_smoke) ? 'Røyk' : 'Vann'}: ${[...new Set(fare.map(rom))].join(', ')}`, apne.length ? `Åpent: ${[...new Set(apne.map(rom))].join(', ')}` : antall ? `Lukket ved ${antall} av ${antall} følere` : ''].filter(Boolean).join(' · ') || 'Ingen følere i rommene' };
  } else {
    const m = alle.filter((e) => e.type !== 'strømmåler' && erTall(e.evner.measure_power)), ute = m.filter((e) => !S.rom[e.rom] && e.evner.measure_power >= 5), hele = alle.find((e) => e.type === 'strømmåler' && erTall(e.evner.measure_power)); for (const e of m) if (S.rom[e.rom]) strom[e.rom] = (strom[e.rom] || 0) + e.evner.measure_power;
    brikke = { strom, tekst: [hele && `Hele huset ${watt(hele.evner.measure_power)}`, ...ute.map((e) => `${e.navn} ${watt(e.evner.measure_power)}`)].filter(Boolean).join(' · ') || (m.length ? '' : 'Ingen strømmålere i rommene') };
  }
  const nokkel = JSON.stringify([st.smart, brikke]); if (!ny && nokkel === sistSmart) return false; const f = sistSmart; sistSmart = nokkel; st.brikke = brikke;
  hus.settUtseende(st.smart === 'lys' ? 'kveld' : st.utseende); if (!f || !f.startsWith(`["${st.smart}"`) || ny) { if (st.smart !== 'lys') { hus.settLamper(null); hus.settLys(null); } if (st.smart === 'lys') hus.settVarme(null); }
  if (st.smart === 'lys') { hus.settLys(lys); hus.settLamper(brikke.lamper); } else if (st.smart === 'varme') hus.settVarme(varme); else if (st.smart === 'apent' || st.smart === 'natt') hus.settTilstand(brikke.tilstand); else hus.settStrom(strom); return true;
}
/* Trykk på en lampe eller lysknappen inne. Bare i laget Lys styres ekte lys. */
function brytLys({ rom, punkt, id, paa }) {
  if (st.smart !== 'lys') return false; const her = lampene().filter((e) => e.rom === rom), l = id ? her.filter((e) => e.id === id) : her.filter((e) => punkt && e.punkt === punkt), mal = l.length ? l : her;
  if (!mal.length) SV.toast('Dette rommet har ingen smarte lys.'); for (const e of mal) if (!!e.evner.onoff !== paa) Smart.sett(e.id, 'onoff', paa).catch((x) => SV.toast(x.message || 'Lyset svarte ikke.')); return true;
}
function smartBrikke() {
  const b = st.smart && st.brikke; if (!b) return null;
  return h('p', { class: 'tre-d-smart', role: 'status' }, Smart.kilde() === 'eksempel' ? h('b', { text: 'Eksempel' }) : null, b.tekst ? h('span', { text: b.tekst }) : null, b.slukk ? h('button', { type: 'button', class: 'tre-d-slukk', onclick: slukkAlt }, b.slukk === 1 ? 'Slukk lyset' : 'Slukk lysene') : null, b.rom && !SV.ui.readOnly ? h('button', { type: 'button', class: 'tre-d-velgrom', onclick: velgNattrom }, 'Velg rom') : null, b.skala ? [h('span', { text: '15°' }), h('i', { 'aria-hidden': 'true' }), h('span', { text: '26°' })] : null);
}
const AAR = [['', 'Vanlig'], ['naa', 'Som nå'], ['vaar', 'Vår'], ['sommer', 'Sommer'], ['host', 'Høst'], ['vinter', 'Vinter']];
st.kursStart = new URLSearchParams(location.search).get('kurs'); st.solStart = new URLSearchParams(location.search).get('solkart'); if (st.solStart) st.lag.sol = true; st.turStart = new URLSearchParams(location.search).get('tur') === '1'; st.aarstid = husket('aarstid', AAR); st.utseende = husket('utseende', NAVN); st.ferd = husket('ferd', FERD);
if (new URLSearchParams(location.search).get('mobler') === '1') st.lag.mobler = true;
/* Kart og gange viser én etasje. Er hele huset valgt, begynner vi i 1. etasje, eller den øverste. */
function settFerd(v) { st.ferd = v; if (!st.hus || !st.hus.settFerd) return; if (v === 'snitt') { st.etasje = null; } else if (v !== 'snu' && !st.etasje) { const l = etasjene(); st.etasje = l.includes('1. etasje') ? '1. etasje' : l[0] || null; st.hus.settEtasje(st.etasje); } if (v !== 'snu') st.lag.spreng = false; visLag(); st.ferd = st.hus.settFerd(v); visLag(); }
const valg = (id, navn, l, verdi, klar, velg) => h('label', { class: 'tre-d-kurs ' + id }, h('span', { text: navn }), h('select', { id, 'aria-label': navn, disabled: !klar, value: verdi, onchange: (e) => { const v = e.target.value; e.target.blur(); velg(v); SV.render(); } }, l.map(([v, t]) => h('option', { value: v }, t))));
/* Skapet står beskrevet med ord. Rommet ordene nevner, brukes. 3D trenger bare rom, navn og sted, så de følger med kursen. */
const kursene = () => Object.fromEntries(Object.entries(S.kurser || {}).map(([id, k]) => { const s = (S.skap || {})[k.skapId]; const romId = s && (S.rom[s.romId] ? s.romId : SV.hvor?.romI?.(s.plassering || '') || ''); return [id, s ? { ...k, skap: { navn: s.navn, pos: s.pos, romId, romNavn: (S.rom[romId] || {}).navn || '' } } : k]; }));
/* Brukeren trykket der punktet er. Bare stedet på gulvet endres, og det kan angres. */
function settPaaPlass(id, pos) {
  const p = S.punkter[id]; if (!p) return; const ny = { ...(p.pos || {}), ...pos }; if (ny.z === null) delete ny.z; /* null: vanlig høyde for typen */
  SV.toast(`${p.navn || 'Punktet'} er satt på plass.`, SV.write('punkter', id, { ...p, pos: ny }));
}
/* Fra El-siden: åpner 3D med kursen tent. Kan bare brukes når minst ett punkt på kursen har plass i modellen. */
SV.kanKursI3D = (id) => !!id && Object.values(S.punkter || {}).some((p) => p.kursId === id && S.rom[p.romId] && harPlan(S.rom[p.romId]));
SV.visKursI3D = (id) => { st.varme = ''; st.kurs = id; st.lag.el = true; st.etasje = null; st.ferd = 'snu'; st.lag.spreng = false; st.smart = ''; SV.go('3d', () => { if (st.hus) { visVarme(); visSmart(true); settFerd('snu'); visLag(); st.hus.settEtasje(null); st.hus.settKurs(id, true); } }); };
/* Sendes bare når det finnes bilder fra før en vegg ble lukket */
const bakBilder = () => { if (!paa('prosjekt')) return {}; const l = liste('dokumenter').filter((d) => d.fase === 'åpen' && d.romId && d.fil).map((d) => ({ id: d.id, romId: d.romId, flate: d.flate || '' })); return l.length ? { bak: l } : {}; };
const data = () => ({ meta: S.meta, rom: S.rom, punkter: S.punkter, kurser: kursene(), nett: S.nett, nettmal: S.nettmal, saker: S.saker, apninger: S.apninger, uteplasser: S.uteplasser, ...bakBilder() });
/* Bildene bak en flate: ett åpnes rett opp med målene, flere vises samlet */
function visBak(ider, flate, romId) {
  const l = ider.map((id) => S.dokumenter[id] && { ...S.dokumenter[id], id }).filter(Boolean); if (l.length < 2) { if (l.length) SV.visBilde(l[0].id); return; }
  const d = SV.$('dlg'), bilder = h('div', { class: 'form-body' }, h('div', { style: 'grid-column:1/-1' }, bakBildene(l, false))); bilder.addEventListener('click', (e) => { if (e.target.closest('button')) d.close(); }, true);
  d.replaceChildren(h('div', { class: 'form sak-ark' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: `Bak veggen i ${(S.rom[romId] || {}).navn || 'rommet'}` })), btn('Lukk', () => d.close(), 'ghost')), bilder)); d.showModal();
}
const harPlan = (r) => r.plan && ['x', 'y', 'b', 'd'].every((k) => typeof r.plan[k] === 'number');

/* Modulen lastes etter at siden er åpnet, og da gjelder verken vanlig oppdatering eller Ctrl+Shift+R for den: nettleseren
   kan vise en gammel utgave i ti minutter. Spør derfor tjeneren om nyere filer først. Uten nett brukes det som ligger der. */
async function fersk(url, sett = new Set()) {
  if (sett.has(url) || url.includes('/vendor/')) return; sett.add(url);
  try {
    const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(5000) }); if (!r.ok) { sett.delete(url); return; }
    await Promise.all([...(await r.text()).matchAll(/from\s*['"](\.[^'"]+)['"]/g)].map((m) => fersk(new URL(m[1], url).href, sett)));
  } catch { /* uten nett */ }
}
let sjekket = null;
/* Alt hentes samtidig: tegnebiblioteket med en gang, og filene vi kjenner fra forrige gang uten å vente på den som ber om dem. */
async function hentFiler() {
  const inn = new URL('../3d/hus3d.js', import.meta.url).href, LISTE = 'hus-3d-filer', sett = new Set(); let kjent = [];
  document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href: new URL('../3d/vendor/three.js', import.meta.url).href }));
  try { kjent = JSON.parse(localStorage.getItem(LISTE)) || []; } catch { /* første gang */ }
  await Promise.all([inn, ...(Array.isArray(kjent) ? kjent : []).filter((u) => typeof u === 'string' && u.startsWith(new URL('..', inn).href))].map((u) => fersk(u, sett)));
  try { localStorage.setItem(LISTE, JSON.stringify([...sett])); } catch { /* privat modus */ }
}
async function last() {
  st.tilstand = 'laster';
  let modul;
  await (sjekket ||= hentFiler());
  try { modul = await import('../3d/hus3d.js' + (st.forsok ? '?forsok=' + st.forsok : '')); }
  catch (e) { st.tilstand = 'mangler'; st.forsok++; SV.scheduleRender(); return; }
  if (ui.view !== '3d' || !SV.klar()) { st.tilstand = 'av'; return; }
  try {
    st.hus = modul.lagHus3d(vert, { data: data(), utseende: st.smart === 'lys' ? 'kveld' : st.utseende, onLys: brytLys, onSkap: () => SV.go('kurser'), onPlass: settPaaPlass, onBilder: visBak, onPlasser: (rom) => SV.go('kartlegg/' + encodeURIComponent(rom)), onMaalt: () => { st.maal = false; SV.render(); }, onVelg: (v) => { st.valgt = v; SV.scheduleRender(); },
      /* gikk i trappa til en annen etasje */
      onEtasje: (e) => { st.etasje = e; SV.scheduleRender(); },
      /* skjermkortet kom ikke tilbake: start på nytt med samme etasje, kurs og lag */
      onTapt: () => { stopp(); if (st.tapt++ < 2) SV.scheduleRender(); else { st.tapt = 0; st.tilstand = 'feil'; SV.scheduleRender(); } } });
    st.nr = SV.dataNr; st.tilstand = 'klar';
    if (st.aarstid && st.hus.settAarstid) st.hus.settAarstid(st.aarstid);
    /* ?kurs=3 åpner med kurs nummer 3 tent */
    if (st.kursStart) { const k = Object.entries(S.kurser || {}).map(([id, q]) => ({ ...q, id })).filter((q) => String(q.nr ?? '').trim() === st.kursStart.trim()).sort((a, c) => ((S.skap || {})[a.skapId]?.sort ?? 99) - ((S.skap || {})[c.skapId]?.sort ?? 99))[0]; st.kursStart = null; if (k) { st.kurs = k.id; st.lag.el = true; } }
    if (st.solStart && st.hus.settSolkart) st.hus.settSolkart(st.solStart);
    sistLag = ''; visLag(); st.hus.settEtasje(st.etasje); st.hus.settKurs(st.kurs || null); if (st.ferd !== 'snu') settFerd(st.ferd); sistSmart = ''; if (st.varme) st.smart = ''; if (st.smart) visSmart(true); sistVarme = ''; visVarme(); visLag();
    if (st.tilRom) requestAnimationFrame(gaTilRom); else if (st.turStart) { st.turStart = false; setTimeout(visRundt, 300); }
    if (innerWidth > 760 && innerHeight < 520) setTimeout(() => vert.closest('.tre-d')?.scrollIntoView({ block: 'end' }), 0);
  } catch (e) { console.warn('3D-visningen startet ikke:', e); stopp(); st.tilstand = 'feil'; }
  SV.scheduleRender();
}
/* Fra kartet til samme rom i 3D: etasjen vises, og rommet velges med vanlig kamerabevegelse når modellen er klar. */
function gaTilRom() { const id = st.tilRom, r = id && S.rom[id]; st.tilRom = null; if (!r || !harPlan(r) || !st.hus) return; if (st.maal) visMaal(false); const e = etasjene().includes(r.etasje) ? r.etasje : null; if (st.ferd === 'gaa') settFerd('snu'); if (st.etasje !== e) velgEtasje(e); st.hus.velg({ type: 'rom', id }); st.valgt = { type: 'rom', id }; SV.scheduleRender(); }
SV.visI3D = (id) => SV.go('3d', () => { const r = id && S.rom[id]; if (!r || !harPlan(r)) return; st.tilRom = id; if (st.hus) queueMicrotask(gaTilRom); });
/* Rundturen viser huset uten knapper og punkter. Etterpå er valgene som før, og man står der turen stoppet. */
function visRundt() {
  if (!st.hus || !st.hus.rundtur || st.tur) return; const smart = st.smart, varme = st.varme; if (varme) { st.varme = ''; visVarme(); } if (innsyn() || (smart && smart !== 'lys')) { st.smart = ''; visSmart(true); }
  st.etasje = null; st.ferd = 'snu'; st.lag.spreng = false; st.panel = st.finn = false; if (st.maal) { st.maal = false; st.hus.settMaal(false); } visLag(); st.valgt = null;
  st.tur = st.hus.rundtur(({ etasje, ferd }) => { st.tur = false; st.etasje = etasje; st.ferd = ferd; if (smart !== st.smart) { st.smart = smart; visSmart(true); } if (varme) { st.varme = varme; visVarme(); } sistLag = ''; visLag(); SV.render(); }); SV.render();
}
/* Kontrollene ligger oppå lerretet. På telefon fyller lerretet hele skjermen over menyen nederst. */
const CSS = `
.tre-d{height:max(420px,calc(100vh - var(--tre-topp,150px)));container-type:size}.tre-d-hode{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.tre-d-topp,.tre-d-bunn{position:absolute;left:0;right:0;z-index:4;display:flex;pointer-events:none}.tre-d-topp > *,.tre-d-bunn > *{pointer-events:auto}
.tre-d-topp{top:0;flex-wrap:wrap;gap:8px 10px;padding:10px;justify-content:space-between}.tre-d-bunn{bottom:0;padding:0 10px 10px;justify-content:center}
.tre-d .segment,.tre-d .lagknapp,.tre-d-kurs,.tre-d-kort{box-shadow:0 1px 3px rgba(0,0,0,.2)}
.tre-d-lag{display:flex;gap:6px;align-items:center;max-width:100%}.tre-d-lag > *{flex:none}
.tre-d .lagknapp{min-height:40px;border-color:transparent;background:var(--surface);color:var(--ink)}.tre-d .lagknapp[aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}
.tre-d .segment{border-color:transparent}
.tre-d-ferd{display:flex;gap:2px;min-width:0;margin:0;padding:3px;border:0;border-radius:8px;background:var(--surface);box-shadow:0 1px 3px rgba(0,0,0,.2)}.tre-d-ferd button{min-width:44px;min-height:34px;padding:0 12px;border:0;border-radius:6px;background:none;color:var(--ink);font:600 14px/1 var(--font-body);cursor:pointer}.tre-d-ferd button:hover{background:var(--surface-2)}.tre-d-ferd button[aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}.tre-d-ferd button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
#tre_kursav i{width:11px;height:11px;border-radius:50%}#tre_kursav b{margin-left:2px;font-size:19px;line-height:1;font-weight:400}.tre-d-valg select{width:100%;min-height:44px;font-size:16px}
.tre-d-kurs{display:flex;align-items:center;gap:7px;height:40px;padding:0 4px 0 11px;border-radius:6px;background:var(--surface);font-size:14px;font-weight:500}.tre-d-kurs i{width:11px;height:11px;border-radius:50%}
.tre-d-kurs select{width:auto;max-width:150px;min-height:0;height:36px;padding-block:0;border:0;background-color:transparent;font-size:14px;text-overflow:ellipsis;field-sizing:content}
.tre-d:has(.h3d[data-nettopp]) .tre-d-kort{pointer-events:none}.tre-d-kort{position:relative;box-sizing:border-box;width:min(540px,100%);padding:11px 52px 12px 15px;border-radius:10px;background:var(--surface)}.tre-d-kort h2{margin:0;font-size:18px;overflow-wrap:anywhere}.tre-d-kort p{margin:1px 0 9px}.tre-d-kort .acts{gap:8px}
.tre-d-smart{display:flex;align-items:center;gap:8px;margin:0;min-height:32px;padding:4px 12px;border-radius:6px;background:var(--surface);box-shadow:0 1px 3px rgba(0,0,0,.2);font-size:13.5px;font-weight:500}.tre-d-smart b{padding:1px 7px;border-radius:4px;background:#ffe2a6;color:#4a3000;font-weight:600}.tre-d-smart i{width:92px;height:10px;border-radius:5px;background:linear-gradient(90deg,#3f6fd1,#4aa3d8 27%,#58b368 55%,#e6b13c 73%,#d9502f)}
.tre-d-varme{flex-wrap:wrap;max-width:min(430px,100%);box-sizing:border-box;padding:7px 12px}.tre-d-varme p{margin:0;flex:1 1 170px;font-weight:400;font-size:13px;line-height:1.35}.tre-d-varme i{display:block;width:128px}.tre-d-varme div > span{display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-2)}
.tre-d-velgrom{min-height:36px;margin:0;padding:0 6px;border:0;background:none;color:var(--accent);font:600 13.5px/1 var(--font-body);text-decoration:underline;text-underline-offset:3px;cursor:pointer;white-space:nowrap}.tre-d-slukk{min-height:36px;margin:0 -6px 0 2px;padding:0 13px;border:0;border-radius:6px;background:var(--accent);color:var(--accent-ink);font:600 13.5px/1 var(--font-body);cursor:pointer;white-space:nowrap}.tre-d-slukk:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tre-d-tur{display:inline-flex;align-items:center;gap:9px;height:44px;padding:0 17px 0 15px;border:0;border-radius:22px;background:var(--surface);color:var(--ink);box-shadow:0 1px 4px rgba(0,0,0,.24);font:600 15px/1 inherit;font-family:inherit;cursor:pointer}.tre-d-tur i{width:0;height:0;border-left:11px solid var(--accent);border-block:7px solid transparent}.tre-d-tur:hover{background:var(--accent);color:var(--accent-ink)}.tre-d-tur:hover i{border-left-color:currentColor}.tre-d-tur:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tre-d-panel{position:absolute;right:10px;top:108px;z-index:5;width:min(372px,calc(100% - 20px));box-sizing:border-box;padding:13px 14px 12px;border-radius:12px;background:var(--surface);box-shadow:0 4px 18px rgba(0,0,0,.24);display:grid;grid-template-columns:minmax(0,1fr);gap:13px}
.tre-d-valg{min-width:0}.tre-d-valg b{display:block;margin-bottom:6px;font-size:13.5px}.tre-d-valg div{display:flex;flex-wrap:wrap;gap:6px}.tre-d-valg button{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 12px;border:1px solid var(--line-2,rgba(128,128,128,.4));border-radius:8px;background:none;color:var(--ink);font:500 14px/1 inherit;font-family:inherit;cursor:pointer}.tre-d-valg button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}.tre-d-valg button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tre-d-valg i{width:18px;height:18px;border-radius:4px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.18);background:linear-gradient(#8fbbe6 48%,#8aa766 48%)}.tre-d-valg [data-v=papp] i{background:linear-gradient(135deg,#fff 50%,#d9d4ca 50%)}.tre-d-valg [data-v=strek] i{background:repeating-linear-gradient(135deg,#fff 0 3px,#3a4048 3px 4px)}.tre-d-valg [data-v=blakopi] i{background:repeating-linear-gradient(90deg,#1c4d8d 0 4px,#8fb4e2 4px 5px)}.tre-d-valg [data-v=kveld] i{background:radial-gradient(circle at 60% 66%,#ffc765 0 22%,transparent 24%),linear-gradient(#18244a,#7d5f80)}
.tre-d-bilde{min-height:44px;padding:0 16px;border:1px solid var(--line-strong);border-radius:8px;background:none;color:inherit;font:600 14.5px/1 var(--font-body);cursor:pointer}.tre-d-bilde:hover{border-color:var(--accent)}.tre-d-bilde:disabled{opacity:.6}
.tre-d-bryter{display:grid;grid-template-columns:auto 1fr;gap:0 10px;align-items:center;min-height:44px;cursor:pointer;font-size:14.5px;font-weight:500}.tre-d-bryter input{width:20px;height:20px;margin:0;accent-color:var(--accent);grid-row:1/3}.tre-d-bryter small{color:var(--ink-2);font-size:12.5px;font-weight:400}
.tre-d-rad{display:flex;gap:6px;margin:0 -52px 8px -15px;padding:2px 15px;overflow-x:auto;scrollbar-width:none}.tre-d-rad::-webkit-scrollbar{display:none}.tre-d-rad button{flex:none;display:inline-flex;align-items:center;gap:7px;min-height:38px;max-width:220px;padding:0 11px;border:1px solid var(--line-2,rgba(128,128,128,.4));border-radius:8px;background:none;color:var(--ink);font:500 13.5px/1.2 var(--font-body);white-space:nowrap;cursor:pointer}.tre-d-rad button span{overflow:hidden;text-overflow:ellipsis}.tre-d-rad i{flex:none;width:11px;height:11px;border-radius:50%;background:var(--ink-2)}.tre-d-rad button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}.tre-d-rad button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.tre-d-finn{gap:8px;padding:10px;max-height:min(420px,calc(100% - 124px));grid-template-rows:auto minmax(0,1fr)}.tre-d-finn input{width:100%;min-height:44px;box-sizing:border-box;padding-right:48px;font-size:16px}.tre-d-finn .tre-d-lukk{right:10px;top:10px}.tre-d-treff{overflow-y:auto;display:grid;align-content:start}.tre-d-treff button{display:grid;gap:2px;min-height:48px;padding:6px 8px;border:0;border-radius:8px;background:none;color:var(--ink);text-align:left;font:600 15px/1.2 var(--font-body);cursor:pointer}.tre-d-treff small{font-weight:400;font-size:13px;color:var(--ink-2)}.tre-d-treff button:is(:hover,:focus-visible){background:var(--surface-2)}.tre-d-treff p{margin:8px}
#tre_sok{display:inline-flex;align-items:center;gap:7px}#tre_sok svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
.tre-d.tur :is(.tre-d-panel,.tre-d-topp,.tre-d-bunn){display:none}
.tre-d-lukk{position:absolute;right:4px;top:4px;width:44px;height:44px;border:0;background:none;color:var(--ink-2);font-size:22px;line-height:1}
.tre-d .bare-tlf{display:none}.tre-d-valg button:disabled{opacity:.45}
@media (max-width:760px){
  html:has(.tre-d-full){overflow:hidden}body.tre-d-full #toast{bottom:calc(128px + env(safe-area-inset-bottom,0px))}.tre-d-full .top,.tre-d-full .banner{display:none}
  .tre-d-full .tre-d{position:fixed;z-index:8;left:0;right:0;top:0;bottom:calc(58px + env(safe-area-inset-bottom,0px));height:auto;min-height:0;border:0;border-radius:0}
  .tre-d-topp{padding:calc(8px + env(safe-area-inset-top,0px)) 8px 0;justify-content:center}.tre-d .segment{max-width:100%}
  #tre_sok{order:-3;flex:none;width:44px;padding:0;justify-content:center}#tre_sok span{display:none}.tre-d-topp .segment{flex:0 1 auto;min-width:0;max-width:calc(100% - 52px)}.tre-d-topp{gap:8px}
  .tre-d-kort .acts{flex-wrap:nowrap}@media (max-width:374px){.tre-d-topp .segment button{padding:0 8px}.tre-d-kort .acts .btn{padding-inline:11px}}
  @media (max-height:700px){.tre-d-rader{display:flex;margin:0 -52px 8px -15px;overflow-x:auto;scrollbar-width:none}.tre-d-rader::-webkit-scrollbar{display:none}.tre-d-rader .tre-d-rad{flex:none;margin:0;padding-right:0;overflow:visible}.tre-d-rader .tre-d-rad:last-child{padding:2px 15px 2px 6px}}
  .tre-d .i-mer,.tre-d .tre_smart,.tre-d .tre_varme,.tre-d .bare-pc{display:none}.tre-d-ferd{height:44px;box-sizing:border-box}.tre-d-ferd button{min-width:42px;min-height:38px;padding:0 9px}.tre-d #tre_kursav{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}.tre-d-lag{justify-content:safe center;scroll-padding-right:72px}#tre_panel{position:sticky;right:0;padding-inline:14px}@media (max-width:374px){.tre-d-lag .tre-d-kurs{padding-left:7px}.tre-d-lag .tre-d-kurs select{font-size:13px}.tre-d-lag{gap:4px;padding-inline:5px}.tre-d-lag .lagknapp{padding-inline:9px;font-size:13px}}
  .tre-d-lag{position:absolute;left:0;right:0;top:calc(100cqh - 56px);padding:4px 8px 8px;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}.tre-d-lag::-webkit-scrollbar{display:none}
  .tre-d .lagknapp,.tre-d-kurs{height:44px;min-height:44px}.tre-d-lag .tre-d-kurs{padding:0 8px 0 11px}.tre-d-lag .tre-d-kurs select{max-width:112px;padding:0 17px 0 0;appearance:none;color:var(--ink);background:linear-gradient(45deg,transparent 50%,currentColor 50%) right 7px center/5px 5px no-repeat,linear-gradient(-45deg,transparent 50%,currentColor 50%) right 2px center/5px 5px no-repeat}.tre-d-bunn{bottom:56px;padding:0 8px 2px}.tre-d .bare-tlf{display:block}.tre-d-panel{left:8px;right:8px;top:62px;bottom:auto;width:auto;max-height:calc(100% - 124px);overflow-y:auto}.tre-d-valg button{min-height:44px;flex:none}
  @media (max-width:374px){.tre-d-ferd button{min-width:36px;padding:0 6px;font-size:13px}#tre_kursav{gap:5px}}
}
@media (min-width:761px){#tre_sok,.tre-d-topp>[data-maal]{order:-1}.tre-d-rad{flex-wrap:wrap;margin-right:-37px;max-height:88px;overflow-y:auto}.tre-d-topp{justify-content:flex-start}.tre-d .segment{order:-2}.tre-d-tur{order:-1;height:40px}.tre-d-smart{order:-1}.tre-d-lag{flex:1 0 100%;min-width:0;flex-wrap:wrap}.tre-d-lag [data-lag=tak],.tre-d-lag .tre_smart,.tre-d-lag #tre_panel,.tre-d-lag [data-lag=el]{margin-left:8px}.tre-d .tre-d-topp .lagknapp{min-width:44px}.tre-d .lagknapp:not(:disabled):not([aria-pressed=true]):hover{background:var(--surface-2)}}
@media (max-height:520px) and (min-width:761px){.tre-d{height:calc(100vh - 84px);min-height:240px}}
@media (max-height:520px) and (orientation:landscape){.tre-d .tre-d-panel{left:auto;right:8px;top:8px;width:min(330px,52%);max-height:calc(100% - 70px);box-sizing:border-box;overflow-y:auto;gap:7px;padding:9px 14px 6px}.tre-d-valg b{margin-bottom:2px}.tre-d-valg div{flex-wrap:nowrap;overflow-x:auto;margin:0 -14px;padding:2px 14px}.tre-d-valg button{flex:none}}`;
document.head.append(h('style', { text: CSS }));
const full = (paa) => document.body.classList.toggle('tre-d-full', paa);
/* På PC går flaten fra der den begynner og ned til bunnen av skjermen */
function maalHoyde() { const boks = vert.closest('.tre-d'); if (boks && innerWidth > 760) boks.style.setProperty('--tre-topp', Math.round(boks.getBoundingClientRect().top + scrollY) + 14 + 'px'); }
addEventListener('resize', maalHoyde);
/* Sier fra til modellen hvor mye av lerretet knappene dekker */
function maalKant() {
  const boks = vert.closest('.tre-d'), hus = st.hus; if (!boks || !hus || !hus.settKant) return; const r = boks.getBoundingClientRect(), del = (k) => boks.querySelector(k), lag = del('.tre-d-lag'), kort = del('.tre-d-kort'), seg = del('.segment'), brikke = del('.tre-d-smart'); if (!r.height || !lag || !seg) return;
  const l = lag.getBoundingClientRect(), nede = l.top - r.top > r.height / 2;
  hus.settKant({ topp: Math.round(Math.max(...[seg, brikke, nede ? null : lag].filter(Boolean).map((e) => e.getBoundingClientRect().bottom)) - r.top), fri: Math.round(r.right - Math.max(...[seg, brikke].filter(Boolean).map((e) => e.getBoundingClientRect().right))), bunn: nede ? Math.round(r.bottom - l.top) : 0, kort: kort ? Math.round(kort.offsetHeight + 4) : 0 });
}
new ResizeObserver(maalKant).observe(vert);
/* Page Up og Page Down går opp og ned en etasje */
vert.addEventListener('keydown', (e) => {
  if (!['PageUp', 'PageDown'].includes(e.key) || !st.hus) return; e.preventDefault(); const l = [null, ...etasjene()], i = l.indexOf(st.etasje), n = l[i + (e.key === 'PageUp' ? -1 : 1)]; if (n !== undefined) velgEtasje(n);
  const f = vert.querySelector('canvas'); if (f) f.focus({ preventScroll: true });
});
const etasjene = () => SV.ETASJER.filter((e) => !['Ikke plassert', 'Ute'].includes(e) && liste('rom').some((r) => r.etasje === e && harPlan(r))).reverse();
const velgEtasje = (e) => { st.etasje = e; if (!e ? st.ferd !== 'snitt' : st.ferd === 'snitt') st.ferd = 'snu'; if (st.hus) { st.hus.settEtasje(e); visLag(); } SV.render(); };

function stopp() {
  full(false); if (slutt) { slutt(); slutt = null; } if (varmeSlutt) { varmeSlutt(); varmeSlutt = null; } sistVarme = ''; clearTimeout(st.smartVent); sistSmart = '';
  const hus = st.hus; st.hus = null; st.valgt = null; st.tur = st.maal = st.finn = false; st.tilstand = 'av';
  try { if (hus) hus.stopp(); } catch (e) { console.warn(e); }
  vert.replaceChildren();
}
SV.forlat['3d'] = stopp;

/* Alt som bare gjelder hvordan huset ser ut, samlet på ett sted */
const lukkPanel = () => { if (st.panel || st.finn) { st.panel = st.finn = false; SV.scheduleRender(); } };
/* Har noen flyttet på et møbel, er de ikke lenger bare eksempler */
const flyttet = () => !!(SV.mobler && SV.mobler.noen && SV.mobler.noen());
/* Telefonen får delearket, der bildet kan legges i bilderullen. Ellers lastes det ned. Navnet på fila sier ikke noe om huset. */
async function lagreBilde() {
  if (st.lagrer || !st.hus) return; st.lagrer = true; SV.render();
  try {
    await new Promise((ok) => setTimeout(ok, 30));
    const fot = [ui.demo ? 'Oppdiktet eksempelhus.' : '', st.smart && Smart.kilde() === 'eksempel' ? 'Smart-tallene er oppdiktede eksempler.' : '', st.kurs ? 'Stiplet vei er antatt.' : '', st.lag.mobler ? st.hus.moblertekst() : ''].filter(Boolean).join(' ');
    const d = new Date(), b = await st.hus.bildefil(fot), navn = `hus-3d-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.png`, fil = new File([b], navn, { type: 'image/png' });
    let delt = false; if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [fil] })) try { await navigator.share({ files: [fil] }); delt = true; } catch (e) { delt = e.name === 'AbortError'; }
    if (!delt) { const u = URL.createObjectURL(b), a = h('a', { href: u, download: navn }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); SV.toast('Bildet er lagret.'); }
  } catch (e) { console.warn(e); SV.toast('Fikk ikke laget bildet. Prøv igjen.'); }
  st.lagrer = false; SV.scheduleRender();
}
/* Solkartet ligger rundt hele huset. Ellers viser laget bare sola. */
const solkartet = () => st.ferd === 'snu' && !st.etasje && !innsyn();
const PAA_RAD = ['sol']; /* på telefon ligger de andre lagene i panelet, så raden får plass uten å rulles */
/* Taket synes bare på hele huset. Ellers går knappen dit, så et trykk alltid viser noe. */
const medTak = () => st.ferd === 'snu' && !st.etasje && !innsyn();
function trykkLag(k) {
  if (k === 'spreng' && innsyn()) st.samlet = !st.samlet;
  else if (k === 'tak' && !medTak()) { st.lag.tak = true; if (st.ferd !== 'snu') settFerd('snu'); st.etasje = null; st.hus.settEtasje(null); }
  else st.lag[k] = !st.lag[k];
  if (k === 'sol' && st.hus.settSolkart) st.hus.settSolkart(st.lag.sol && solkartet() ? 'dag' : '');
  if (k === 'spreng' && st.lag.spreng) { if (st.maal) visMaal(false); if (st.etasje || st.ferd !== 'snu') { st.ferd = 'snu'; st.etasje = null; st.hus.settEtasje(null); } }
  if (st.lag[k] && ['nett', 'saker'].includes(k)) { const her = (x) => (!st.etasje || (S.rom[x.romId] || {}).etasje === st.etasje) && iModellen(x), l = liste(k).filter((x) => (k === 'nett' || x.status !== 'løst') && her(x)); if (!l.length) SV.toast(`${k === 'nett' ? 'Ikke noe nettutstyr' : 'Ingen åpne saker'} ${st.etasje ? 'i denne etasjen' : 'i rommene'}.`); }
  visLag(); SV.render();
}
const lagKnapp = (k, navn, klasse) => h('button', { type: 'button', class: klasse, 'data-lag': k, title: FORKLART[k], disabled: st.tilstand !== 'klar' || (!!st.varme && !st.kurs && ['el', 'nett', 'saker', 'sol'].includes(k)) || (k === 'tak' && innsyn()) || (k === 'el' && st.ferd === 'snitt' && !st.kurs) || (k === 'el' && innsyn() && st.smart === 'natt' && !st.kurs) || (k === 'sol' && ['lys', 'dogn'].includes(st.smart)) || (k === 'el' && st.smart === 'dogn'), 'aria-pressed': String(k === 'tak' ? medTak() && st.lag.tak : lagNaa()[k]), onclick: () => trykkLag(k) }, k === 'sol' && !solkartet() ? 'Sol' : navn);
/* Måten å se huset på. Alle fire er synlige, så ingen må lete etter dem. */
const ferdvalg = (klar) => h('fieldset', { id: 'tre_ferd', class: 'tre-d-ferd', 'aria-label': 'Visning', disabled: !klar }, FERD.map(([v, n, t]) => h('button', { type: 'button', 'data-v': v, title: t, disabled: !klar, 'aria-pressed': String(st.ferd === v), onclick: () => { settFerd(v); husk('ferd', v); SV.render(); } }, n)));
const velgKurs = (id) => { tennKurs(id); SV.render(); };
const kursprikk = () => { const f = st.kurs && st.hus && st.hus.kursfarge && st.hus.kursfarge(st.kurs); return f ? h('i', { style: `background:${f}`, 'aria-hidden': 'true' }) : null; };
const kursvalg = (id, kurser, klar) => h('select', { id, 'aria-label': 'Kurs', disabled: !klar, value: st.kurs, onchange: (e) => { e.target.blur(); velgKurs(e.target.value); } }, h('option', { value: '' }, 'Velg kurs'), kurser.map((q) => h('option', { value: q.id }, SV.kursTittel(q))));
const kursene3d = () => [...SV.skapSortert().flatMap((k) => SV.kurserI(k.id)), ...liste('kurser').filter((k) => !S.skap[k.skapId]).sort((a, c) => (parseFloat(a.nr) || 1e6) - (parseFloat(c.nr) || 1e6))];
/* Den tente kursen på telefon: står i raden, og et trykk slår den av */
const kursbrikken = () => { const k = S.kurser[st.kurs]; return k ? h('button', { type: 'button', id: 'tre_kursav', class: 'btn mini lagknapp bare-tlf', 'aria-label': `Slå av ${SV.kursTittel(k)}`, onclick: () => velgKurs('') }, kursprikk(), h('span', { text: k.nr ? `Kurs ${k.nr}` : SV.kursTittel(k) }), h('b', { 'aria-hidden': 'true' }, '×')) : null; };
const velgSmart = (v) => { if (v && st.varme) { st.varme = ''; visVarme(); } st.smart = v; st.samlet = false; husk('smart', v); visSmart(true); visLag(); };
const varmevalg = () => [['', 'Av'], ...varmelagene()];
function utseendePanel() {
  const rad = (id, navn, l, verdi, velg) => h('div', { id, class: 'tre-d-valg', role: 'group', 'aria-label': navn }, h('b', { text: navn }), h('div', null, l.map(([v, t]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(v === verdi), onclick: () => { velg(v); SV.render(); } }, id !== 'tre_utseende' ? null : h('i', { 'aria-hidden': 'true' }), t))));
  return h('div', { id: 'tre_panelet', class: 'tre-d-panel', role: 'region', 'aria-label': 'Flere valg', onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); st.panel = false; SV.render(); document.getElementById('tre_panel')?.focus(); } } },
    h('div', { id: 'tre_lagene', class: 'tre-d-valg bare-tlf', role: 'group', 'aria-label': 'Vis' }, h('b', { text: 'Vis' }), h('div', null, LAG.filter(([k]) => !PAA_RAD.includes(k) || st.kurs).map(([k, n]) => lagKnapp(k, n, '')), maalKnapp(''))),
    kursene3d().length ? h('div', { class: 'tre-d-valg bare-tlf' }, h('b', { text: 'Sikring' }), kursvalg('tre_kursvalg', kursene3d(), true)) : null,
    h('div', { class: 'bare-tlf' }, rad('tre_smartvalg', 'Fra smarthuset', smartValg(), st.smart, velgSmart)),
    varmelagene().length ? h('div', { class: 'bare-tlf' }, rad('tre_varmevalg', 'Varmekart', varmevalg(), st.varme, velgVarme)) : null,
    rad('tre_utseende', 'Utseende', NAVN, st.smart === 'lys' ? 'kveld' : st.utseende, (v) => { if (st.smart === 'lys') { st.smart = ''; husk('smart', ''); visSmart(true); visLag(); } st.utseende = v; husk('utseende', v); if (st.hus.settUtseende) st.hus.settUtseende(v); }),
    rad('tre_aarstid', 'Årstid', AAR, st.aarstid, (v) => { st.aarstid = v; husk('aarstid', v); if (st.hus.settAarstid) st.hus.settAarstid(v); }),
    h('label', { class: 'tre-d-bryter' }, h('input', { type: 'checkbox', id: 'tre_mobler', checked: st.lag.mobler, onchange: (e) => { st.lag.mobler = e.target.checked; visLag(); SV.render(); } }), h('span', { text: flyttet() ? 'Møbler' : 'Eksempelmøbler' }), h('small', { text: flyttet() ? 'De du ikke har flyttet, er eksempler' : SV.tegner() ? 'Bare for målestokk. Flytt dem i «Rediger plan»' : 'Bare for målestokk' })),
    st.hus && st.hus.bildefil ? h('button', { type: 'button', id: 'tre_bilde', class: 'tre-d-bilde', disabled: st.lagrer, onclick: lagreBilde }, st.lagrer ? 'Lager bildet …' : 'Lagre bilde') : null,
    SV.tegner() ? rw(h('button', { type: 'button', class: 'tre-d-bilde bare-tlf', onclick: () => SV.redigerBygg() }, 'Høyder og tak')) : null,
    h('button', { type: 'button', class: 'tre-d-lukk', 'aria-label': 'Lukk', onclick: () => { st.panel = false; SV.render(); } }, '×'));
}
vert.addEventListener('pointerdown', lukkPanel);
/* ---------- finn: rom, punkter, nettutstyr og sikringer ---------- */
const IKON_SOK = () => SV.s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, SV.s('path', { d: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l5 5' }));
const iModellen = (x) => !!(x && (x.uteplassId ? S.uteplasser[x.uteplassId] : S.rom[x.romId] && harPlan(S.rom[x.romId])));
/* Målebåndet går ikke med huset delt opp, der ligger ikke etasjene på plass */
function visMaal(paa) { st.maal = paa; if (paa) { st.valgt = null; st.panel = st.finn = false; if (st.lag.spreng) st.lag.spreng = false; if (innsyn()) velgSmart(''); visLag(); } st.hus.settMaal(paa); SV.render(); }
const maalKnapp = (klasse) => h('button', { type: 'button', class: klasse, 'data-maal': '', title: 'Mål avstanden mellom to steder', disabled: st.tilstand !== 'klar', 'aria-pressed': String(!!st.maal), onclick: () => visMaal(!st.maal) }, 'Mål');
/* Går til en ting: riktig etasje, laget den hører til, og kameraet dit. Er man inne i samme etasje, går man dit. */
function gaTilTing(type, id) {
  if (st.maal) visMaal(false);
  const x = (type === 'punkt' ? S.punkter : S.nett)[id]; if (!st.hus || !iModellen(x)) return; const r = S.rom[x.romId], e = r && !x.uteplassId && etasjene().includes(r.etasje) ? r.etasje : null;
  if (st.varme) velgVarme(''); if (st.kurs && x.kursId !== st.kurs) tennKurs(''); st.lag[type === 'nett' ? 'nett' : 'el'] = true; if (st.etasje !== e) { if (st.ferd !== 'snu') settFerd('snu'); velgEtasje(e); } visLag();
  st.hus.velg({ type, id }); st.valgt = { type, id }; SV.render();
}
function tennKurs(id) { st.kurs = id; if (id) { st.lag.el = true; if (st.varme) velgVarme(''); visLag(); } st.hus.settKurs(id || null); }
function finn(q) {
  const ren = (t) => String(t || '').toLowerCase(), ord = ren(q).split(/\s+/).filter(Boolean); if (!ord.length) return [];
  const ut = [], sted = (x) => (S.rom[x.romId] || {}).navn || '', prov = (navn, mer, x) => { const n = ren(navn), alt = n + ' ' + ren(mer); if (ord.every((o) => alt.includes(o))) ut.push({ navn, ...x, p: (n.startsWith(ord[0]) ? 0 : n.includes(ord[0]) ? 1 : 2) + x.vekt }); };
  for (const r of liste('rom')) if (r.etasje !== 'Ute') prov(r.navn || 'Uten navn', r.etasje, { under: harPlan(r) ? r.etasje : 'Har ikke mål, så rommet vises ikke i 3D', vekt: 0, fn: harPlan(r) ? () => { st.tilRom = r.id; gaTilRom(); } : null });
  for (const [type, l] of [['punkt', liste('punkter')], ['nett', liste('nett')]]) for (const x of l) { const k = S.kurser[x.kursId]; prov(x.navn || x.type || 'Uten navn', [x.type, sted(x), k ? SV.kursTittel(k) : ''].join(' '), { under: [sted(x), k ? SV.kursTittel(k) : '', iModellen(x) ? '' : 'vises ikke i 3D'].filter(Boolean).join(' · ') || x.type, vekt: 0.1, fn: iModellen(x) ? () => gaTilTing(type, x.id) : null }); }
  for (const k of liste('kurser')) prov(SV.kursTittel(k), 'kurs sikring', { under: SV.kanKursI3D(k.id) ? 'Sikring. Vis alt på den' : 'Sikring uten punkter i 3D', vekt: 0.3, fn: SV.kanKursI3D(k.id) ? () => SV.visKursI3D(k.id) : null });
  return ut.sort((a, b) => a.p - b.p || SV.navnSort(a, b)).slice(0, 12);
}
function finnPanel() {
  const treff = h('div', { class: 'tre-d-treff', 'aria-live': 'polite' }), lukk = (tilbake) => { st.finn = false; st.q = ''; SV.render(); if (tilbake) document.getElementById('tre_sok')?.focus(); }, velg = (t) => { st.finn = false; st.q = ''; document.activeElement?.blur(); t.fn(); SV.render(); };
  let l = []; const vis = () => { l = finn(st.q || ''); treff.replaceChildren(...(l.length ? l.map((t) => h('button', { type: 'button', disabled: !t.fn, onclick: () => velg(t) }, h('span', { text: t.navn }), h('small', { text: t.under }))) : st.q ? [h('p', { class: 'meta', text: `Fant ikke «${st.q}».` })] : [])); };
  const felt = h('input', { type: 'text', id: 'tre_finn', value: st.q || '', placeholder: 'Rom, ting eller sikring', 'aria-label': 'Finn i huset', autocomplete: 'off', enterkeyhint: 'go', oninput: (e) => { st.q = e.target.value.trimStart(); vis(); }, onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); lukk(true); } else if (e.key === 'Enter') { e.preventDefault(); const t = l.find((q) => q.fn); if (t) velg(t); } } });
  vis(); return h('div', { class: 'tre-d-panel tre-d-finn', role: 'search' }, h('div', null, felt, h('button', { type: 'button', class: 'tre-d-lukk', 'aria-label': 'Lukk', onclick: () => lukk(true) }, '×')), treff);
}
/* Det som er i rommet: sikringene som gjelder her, og tingene. Et trykk tenner sikringen eller går til tingen. */
const kursbrikke = (id) => h('button', { type: 'button', 'data-kurs': id, 'aria-pressed': String(st.kurs === id), onclick: () => { tennKurs(st.kurs === id ? '' : id); SV.render(); } }, h('i', { style: st.hus && st.hus.kursfarge && st.hus.kursfarge(id) ? `background:${st.hus.kursfarge(id)}` : null, 'aria-hidden': 'true' }), h('span', { text: SV.kursTittel(S.kurser[id]) }));
function iRommet(id) {
  const her = (l) => l.filter((x) => x.romId === id && !x.uteplassId).sort(SV.navnSort), p = her(liste('punkter')), n = her(liste('nett')), k = [...new Set(p.map((x) => x.kursId))].filter((q) => S.kurser[q]).sort((a, b) => (parseFloat(S.kurser[a].nr) || 1e6) - (parseFloat(S.kurser[b].nr) || 1e6)), saker = liste('saker').filter((x) => x.romId === id && x.status !== 'løst');
  const ting = [...p.map((x) => ['punkt', x]), ...n.map((x) => ['nett', x])];
  if (!k.length && !ting.length && !saker.length) return null;
  return h('div', { class: 'tre-d-rader' }, k.length ? h('div', { class: 'tre-d-rad', role: 'group', 'aria-label': 'Sikringer i rommet' }, k.map(kursbrikke)) : null,
    ting.length || saker.length ? h('div', { class: 'tre-d-rad', role: 'group', 'aria-label': 'I rommet' }, saker.length ? h('button', { type: 'button', onclick: () => (saker.length === 1 ? SV.apneSak(saker[0].id) : SV.go('saker')) }, h('b', { text: saker.length === 1 ? '1 åpen sak' : `${saker.length} åpne saker` })) : null, ting.map(([t, x]) => h('button', { type: 'button', 'data-ting': x.id, onclick: () => gaTilTing(t, x.id) }, h('span', { text: x.navn || x.type || 'Uten navn' })))) : null);
}
const gaaInn = (id) => { const e = S.rom[id].etasje; if (st.etasje !== e) velgEtasje(e); st.hus.velg({ type: 'rom', id }); settFerd('gaa'); st.valgt = null; st.hus.velg(null); SV.render(); };
function valgtKort() {
  const v = st.valgt; if (!v) return null;
  const x = (S[{ rom: 'rom', punkt: 'punkter', nett: 'nett' }[v.type]] || {})[v.id]; if (!x) return null;
  const r = v.type === 'rom' ? x : S.rom[x.romId], k = S.kurser[x.kursId];
  const linje = v.type === 'rom' ? (harPlan(x) ? `${x.etasje} · ${SV.nb2(x.plan.b)} × ${SV.nb2(x.plan.d)} m${x.plan.malt ? '' : ', omtrentlig'}` : 'Ikke plassert') : [x.type, r && r.navn, v.type === 'punkt' && SV.erEl(x.type) ? (k ? SV.kursTittel(k) : 'ukjent kurs') : '', x.pos && typeof x.pos.x === 'number' ? '' : 'plassering ikke satt'].filter(Boolean).join(' · ');
  return h('div', { class: 'tre-d-bunn' }, h('div', { class: 'tre-d-kort' }, h('h2', { text: x.navn || 'Uten navn' }), h('p', { class: 'meta', text: linje }),
    h('button', { type: 'button', class: 'tre-d-lukk', 'aria-label': 'Lukk', onclick: () => { st.valgt = null; if (st.hus) st.hus.velg(null); SV.render(); } }, '×'),
    v.type === 'rom' ? iRommet(v.id) : k && v.type === 'punkt' ? h('div', { class: 'tre-d-rad' }, kursbrikke(x.kursId)) : null,
    h('div', { class: 'acts' }, v.type === 'rom' && harPlan(x) && st.ferd !== 'gaa' && etasjene().includes(x.etasje) ? btn('Gå inn', () => gaaInn(v.id), 'primary') : null, v.type === 'punkt' && r && harPlan(r) && !x.uteplassId && !(x.pos && typeof x.pos.x === 'number') && st.hus && st.hus.settUt ? rw(btn('Sett på plass', () => st.hus.settUt([v.id]))) : null, r ? btn('Vis i planen', () => SV.apneRom(v.type === 'rom' ? v.id : x.romId)) : null,
      rw(btn('Rediger', () => (v.type === 'rom' ? SV.redigerRom(v.id) : v.type === 'punkt' ? SV.redigerPunkt(v.id) : SV.redigerEnhet(v.id)), 'ghost')))));
}
SV.views['3d'] = () => {
  if (st.tilstand === 'av') queueMicrotask(last);
  if (st.hus && st.nr !== SV.dataNr) { st.nr = SV.dataNr; st.hus.oppdater(data()); if (st.smart) visSmart(true); }
  if (st.hus && st.varme) visVarme();
  const etasjer = etasjene();
  const borte = liste('rom').filter((r) => !harPlan(r) && r.etasje !== 'Ute').sort(SV.navnSort), kurser = kursene3d();
  const klar = st.tilstand === 'klar';
  const borteFra = st.tilstand === 'mangler' || st.tilstand === 'feil';
  full(!borteFra); let lagRad; requestAnimationFrame(() => { if (lagRad && st.rull) lagRad.scrollLeft = st.rull; maalHoyde(); maalKant(); });
  return [
    h('h1', { class: 'tre-d-hode', text: 'Huset i 3D' }),
    !etasjer.length ? h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom har mål ennå' }), h('p', { text: SV.tegner() ? 'Legg inn mål på rommene i plantegningen, så dukker de opp her.' : 'Modellen kommer når rommene har mål.' })) : null,
    borteFra ? h('div', { class: 'empty' }, h('h2', { text: st.tilstand === 'feil' ? '3D virker ikke i denne nettleseren' : 'Får ikke åpnet 3D-visningen' }),
      h('p', { text: st.tilstand === 'feil' ? 'Resten av appen virker som vanlig. Prøv en annen nettleser eller enhet.' : 'Den er ikke på plass ennå, eller nettet er borte. Resten av appen virker som vanlig.' }), btn('Prøv igjen', () => { st.tilstand = 'av'; SV.render(); })) : null,
    h('section', { hidden: borteFra },
      h('div', { class: st.tur ? 'tre-d tur' : 'tre-d' }, vert, klar ? null : h('p', { class: 'tre-d-venter', text: 'Bygger huset …' }),
        h('div', { class: 'tre-d-topp' },
          h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, [[null, 'Hele'], ...etasjer.map((e) => [e, e === 'Kjeller / sokkel' ? 'Sokkel' : e])].map(([e, n]) => h('button', { type: 'button', disabled: !klar, 'aria-pressed': String(st.etasje === e), onclick: () => velgEtasje(e) }, n))),
          lagRad = h('div', { class: 'tre-d-lag', role: 'group', 'aria-label': 'Vis', onscroll: (e) => { st.rull = e.target.scrollLeft; } }, ferdvalg(klar), LAG.flatMap(([k, n]) => [lagKnapp(k, n, 'btn mini lagknapp' + (PAA_RAD.includes(k) && !st.kurs ? '' : ' i-mer')),
            k === 'el' && kurser.length ? h('label', { class: 'tre-d-kurs i-mer' }, kursprikk(), kursvalg('tre_kurs', kurser, klar)) : null]), kursbrikken(),
            valg('tre_smart', 'Smart', smartValg(), st.smart, klar, velgSmart),
            varmelagene().length ? valg('tre_varme', 'Varmekart', varmevalg(), st.varme, klar, velgVarme) : null,
            h('button', { type: 'button', id: 'tre_panel', class: 'btn mini lagknapp', disabled: !klar, 'aria-expanded': String(!!st.panel), 'aria-controls': 'tre_panelet', onclick: () => { st.panel = !st.panel; st.finn = false; SV.render(); } }, h('span', { class: 'bare-pc', text: 'Utseende' }), h('span', { class: 'bare-tlf', text: 'Valg' })),
            ), h('button', { type: 'button', id: 'tre_sok', title: 'Finn rom, ting eller sikring', class: 'btn mini lagknapp', disabled: !klar, 'aria-label': 'Finn i huset', 'aria-expanded': String(!!st.finn), onclick: () => { st.finn = !st.finn; st.panel = false; st.q = ''; SV.render(); document.getElementById('tre_finn')?.focus(); } }, IKON_SOK(), h('span', { text: 'Finn' })), maalKnapp('btn mini lagknapp i-mer'), smartBrikke(), varmeBrikke(), !st.panel && klar && !st.etasje && st.ferd === 'snu' && !st.smart && !st.varme && !st.kurs && !st.lag.sol && st.hus.rundtur && etasjer.length ? h('button', { type: 'button', class: 'tre-d-tur', onclick: visRundt }, h('i', { 'aria-hidden': 'true' }), 'Vis meg huset') : null),
        klar && st.finn && !st.tur ? finnPanel() : klar && st.panel && !st.tur ? utseendePanel() : valgtKort()),
      borte.length ? h('p', { class: 'small' }, h('b', { text: 'Ikke plassert: ' }), borte.map((r) => r.navn).join(', ') + '. Rom uten mål vises ikke i modellen.') : null),
    h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#plan' }, 'Til plantegningen'), SV.tegner() ? rw(btn('Høyder og tak', () => SV.redigerBygg())) : null)
  ];
};
