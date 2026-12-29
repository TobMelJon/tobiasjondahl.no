// Inngangen til 3D-visningen. Selve modulen (3d/hus3d.js, se DATAMODELL.md) lastes først når noen åpner siden,
// og appen virker som før uten den.
import * as Smart from './smart.js';
const SV = window.SV;
const { S, ui, h, btn, rw, liste } = SV;

const vert = h('div', { class: 'tre-d-flate' });
const st = { hus: null, tilstand: 'av', feil: '', forsok: 0, tapt: 0, nr: -1, etasje: null, kurs: '', valgt: null, lag: { el: true, nett: false, saker: false, tak: true, sol: false, spreng: false, mobler: false } };
const LAG = [['el', 'El'], ['nett', 'Nett'], ['saker', 'Saker'], ['tak', 'Tak'], ['sol', 'Sol'], ['spreng', 'Del opp'], ['mobler', 'Eksempelmøbler']];
/* Utseendet kan velges i adressen (?utseende=kveld), ellers det som sist ble valgt på denne enheten */
const NAVN = [['naturtro', 'Naturtro'], ['papp', 'Hvit modell'], ['strek', 'Strektegning'], ['blakopi', 'Blåkopi'], ['kveld', 'Kveld']];
const husket = (k, l) => { let v = new URLSearchParams(location.search).get(k); if (!l.some((q) => q[0] === v)) try { v = localStorage.getItem('hus.3d.' + k); } catch { v = null; } return l.some((q) => q[0] === v) ? v : l[0][0]; };
const husk = (k, v) => { try { localStorage.setItem('hus.3d.' + k, v); } catch { /* privat vindu */ } const u = new URL(location.href); if (u.searchParams.has(k)) { u.searchParams.delete(k); history.replaceState(history.state, '', u); } };
const FERD = [['snu', 'Snu huset'], ['kart', 'Kart'], ['gaa', 'Gå inne']];
/* Smarthuset oppå modellen: hvilke lys som er på, hvor varmt det er og hva som bruker strøm */
const SMART = [['', 'Av'], ['lys', 'Lys'], ['varme', 'Varme'], ['strom', 'Strøm'], ['apent', 'Åpent']];
st.smart = husket('smart', SMART); st.brikke = null;
const snitt = (l) => l.reduce((a, b) => a + b, 0) / l.length, erTall = (v) => typeof v === 'number' && Number.isFinite(v), watt = (w) => (w >= 1000 ? `${String(Math.round(w / 100) / 10).replace('.', ',')} kW` : `${Math.round(w)} W`);
const lampene = () => Smart.enheter().filter((e) => ['lys', 'dimmer'].includes(e.type) && 'onoff' in e.evner && S.rom[e.rom]), niva = (e) => (!e.evner.onoff ? 0 : erTall(e.evner.dim) ? Math.max(0.15, e.evner.dim) : 1);
let slutt = null, sistSmart = '';
/* Varme, Strøm og Åpent farger gulvene. Med hele huset framme deles det opp, så alle etasjene synes. Slås «Del opp» av, løftes bare taket. */
const innsyn = () => ['varme', 'strom', 'apent'].includes(st.smart) && !st.etasje && st.ferd === 'snu';
const lagNaa = () => (innsyn() ? { ...st.lag, tak: false, spreng: !st.samlet } : st.smart === 'lys' ? { ...st.lag, sol: false } : { ...st.lag });
let sistLag = '';
function visLag() { if (!st.hus) return; const l = lagNaa(), n = JSON.stringify(l); if (n !== sistLag) { sistLag = n; st.hus.settLag(l); } }
function visSmart(ny) {
  const hus = st.hus; if (!hus || !hus.settLamper) return; Smart.koble({ rom: S.rom, punkter: S.punkter });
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
  if (st.smart === 'lys') { hus.settLys(lys); hus.settLamper(brikke.lamper); } else if (st.smart === 'varme') hus.settVarme(varme); else if (st.smart === 'apent') hus.settTilstand(brikke.tilstand); else hus.settStrom(strom); return true;
}
/* Trykk på en lampe eller lysknappen inne. Bare i laget Lys styres ekte lys. */
function brytLys({ rom, punkt, id, paa }) {
  if (st.smart !== 'lys') return false; const her = lampene().filter((e) => e.rom === rom), l = id ? her.filter((e) => e.id === id) : her.filter((e) => punkt && e.punkt === punkt), mal = l.length ? l : her;
  if (!mal.length) SV.toast('Dette rommet har ingen smarte lys.'); for (const e of mal) if (!!e.evner.onoff !== paa) Smart.sett(e.id, 'onoff', paa).catch((x) => SV.toast(x.message || 'Lyset svarte ikke.')); return true;
}
function smartBrikke() {
  const b = st.smart && st.brikke; if (!b) return null;
  return h('p', { class: 'tre-d-smart', role: 'status' }, Smart.kilde() === 'eksempel' ? h('b', { text: 'Eksempel' }) : null, b.tekst ? h('span', { text: b.tekst }) : null, b.skala ? [h('span', { text: '15°' }), h('i', { 'aria-hidden': 'true' }), h('span', { text: '26°' })] : null);
}
const AAR = [['', 'Vanlig'], ['naa', 'Som nå'], ['vaar', 'Vår'], ['sommer', 'Sommer'], ['host', 'Høst'], ['vinter', 'Vinter']];
st.turStart = new URLSearchParams(location.search).get('tur') === '1'; st.aarstid = husket('aarstid', AAR); st.utseende = husket('utseende', NAVN); st.ferd = husket('ferd', FERD);
if (new URLSearchParams(location.search).get('mobler') === '1') st.lag.mobler = true;
/* Kart og gange viser én etasje. Er hele huset valgt, begynner vi i 1. etasje, eller den øverste. */
function settFerd(v) { st.ferd = v; if (!st.hus || !st.hus.settFerd) return; if (v !== 'snu' && !st.etasje) { const l = etasjene(); st.etasje = l.includes('1. etasje') ? '1. etasje' : l[0] || null; st.hus.settEtasje(st.etasje); } if (v !== 'snu') st.lag.spreng = false; visLag(); st.ferd = st.hus.settFerd(v); visLag(); }
const valg = (id, navn, l, verdi, klar, velg) => h('label', { class: 'tre-d-kurs ' + id }, h('span', { text: navn }), h('select', { id, 'aria-label': navn, disabled: !klar, value: verdi, onchange: (e) => { const v = e.target.value; e.target.blur(); velg(v); SV.render(); } }, l.map(([v, t]) => h('option', { value: v }, t))));
const data = () => ({ meta: S.meta, rom: S.rom, punkter: S.punkter, kurser: S.kurser, nett: S.nett, nettmal: S.nettmal, saker: S.saker, apninger: S.apninger, uteplasser: S.uteplasser });
const harPlan = (r) => r.plan && ['x', 'y', 'b', 'd'].every((k) => typeof r.plan[k] === 'number');

/* Modulen lastes etter at siden er åpnet, og da gjelder verken vanlig oppdatering eller Ctrl+Shift+R for den: nettleseren
   kan vise en gammel utgave i ti minutter. Spør derfor tjeneren om nyere filer først. Uten nett brukes det som ligger der. */
async function fersk(url, sett = new Set()) {
  if (sett.has(url) || url.includes('/vendor/')) return; sett.add(url);
  try {
    const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(5000) }); if (!r.ok) return;
    await Promise.all([...(await r.text()).matchAll(/from\s*['"](\.[^'"]+)['"]/g)].map((m) => fersk(new URL(m[1], url).href, sett)));
  } catch { /* uten nett */ }
}
let sjekket = null;
async function last() {
  st.tilstand = 'laster';
  let modul;
  await (sjekket ||= fersk(new URL('../3d/hus3d.js', import.meta.url).href));
  try { modul = await import('../3d/hus3d.js' + (st.forsok ? '?forsok=' + st.forsok : '')); }
  catch (e) { st.tilstand = 'mangler'; st.forsok++; SV.scheduleRender(); return; }
  if (ui.view !== '3d' || !SV.klar()) { st.tilstand = 'av'; return; }
  try {
    st.hus = modul.lagHus3d(vert, { data: data(), utseende: st.smart === 'lys' ? 'kveld' : st.utseende, onLys: brytLys, onVelg: (v) => { st.valgt = v; SV.scheduleRender(); },
      /* gikk i trappa til en annen etasje */
      onEtasje: (e) => { st.etasje = e; SV.scheduleRender(); },
      /* skjermkortet kom ikke tilbake: start på nytt med samme etasje, kurs og lag */
      onTapt: () => { stopp(); if (st.tapt++ < 2) SV.scheduleRender(); else { st.tapt = 0; st.tilstand = 'feil'; SV.scheduleRender(); } } });
    st.nr = SV.dataNr; st.tilstand = 'klar';
    if (st.aarstid && st.hus.settAarstid) st.hus.settAarstid(st.aarstid);
    sistLag = ''; visLag(); st.hus.settEtasje(st.etasje); st.hus.settKurs(st.kurs || null); if (st.ferd !== 'snu') settFerd(st.ferd); sistSmart = ''; if (st.smart) visSmart(true);
    if (st.tilRom) requestAnimationFrame(gaTilRom); else if (st.turStart) { st.turStart = false; setTimeout(visRundt, 300); }
    if (innerWidth > 760 && innerHeight < 520) setTimeout(() => vert.closest('.tre-d')?.scrollIntoView({ block: 'end' }), 0);
  } catch (e) { console.warn('3D-visningen startet ikke:', e); stopp(); st.tilstand = 'feil'; }
  SV.scheduleRender();
}
/* Fra kartet til samme rom i 3D: etasjen vises, og rommet velges med vanlig kamerabevegelse når modellen er klar. */
function gaTilRom() { const id = st.tilRom, r = id && S.rom[id]; st.tilRom = null; if (!r || !harPlan(r) || !st.hus) return; const e = etasjene().includes(r.etasje) ? r.etasje : null; if (st.ferd === 'gaa') settFerd('snu'); if (st.etasje !== e) velgEtasje(e); st.hus.velg({ type: 'rom', id }); st.valgt = { type: 'rom', id }; SV.scheduleRender(); }
SV.visI3D = (id) => SV.go('3d', () => { const r = id && S.rom[id]; if (!r || !harPlan(r)) return; st.tilRom = id; if (st.hus) queueMicrotask(gaTilRom); });
/* Rundturen viser huset uten knapper og punkter. Etterpå er valgene som før, og man står der turen stoppet. */
function visRundt() {
  if (!st.hus || !st.hus.rundtur || st.tur) return; const smart = st.smart; if (innsyn() || (smart && smart !== 'lys')) { st.smart = ''; visSmart(true); }
  st.etasje = null; st.ferd = 'snu'; st.lag.spreng = false; visLag(); st.valgt = null;
  st.tur = st.hus.rundtur(({ etasje, ferd }) => { st.tur = false; st.etasje = etasje; st.ferd = ferd; if (smart !== st.smart) { st.smart = smart; visSmart(true); } sistLag = ''; visLag(); SV.render(); }); SV.render();
}
/* Kontrollene ligger oppå lerretet. På telefon fyller lerretet hele skjermen over menyen nederst. */
const CSS = `
.tre-d{height:max(420px,calc(100vh - 240px));container-type:size}
.tre-d-topp,.tre-d-bunn{position:absolute;left:0;right:0;z-index:4;display:flex;pointer-events:none}.tre-d-topp > *,.tre-d-bunn > *{pointer-events:auto}
.tre-d-topp{top:0;flex-wrap:wrap;gap:8px 10px;padding:10px;justify-content:space-between}.tre-d-bunn{bottom:0;padding:0 10px 10px;justify-content:center}
.tre-d .segment,.tre-d .lagknapp,.tre-d-kurs,.tre-d-kort{box-shadow:0 1px 3px rgba(0,0,0,.2)}
.tre-d-lag{display:flex;gap:6px;align-items:center;max-width:100%}.tre-d-lag > *{flex:none}
.tre-d .lagknapp{min-height:40px;border-color:transparent;background:var(--surface);color:var(--ink)}.tre-d .lagknapp[aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}
.tre-d .segment{border-color:transparent}
.tre-d-kurs{display:flex;align-items:center;gap:7px;height:40px;padding:0 4px 0 11px;border-radius:6px;background:var(--surface);font-size:14px;font-weight:500}.tre-d-kurs i{width:11px;height:11px;border-radius:50%}
.tre-d-kurs select{width:auto;max-width:150px;min-height:0;height:36px;padding-block:0;border:0;background-color:transparent;font-size:14px;text-overflow:ellipsis;field-sizing:content}
.tre-d-kort{position:relative;width:min(440px,100%);padding:11px 52px 12px 15px;border-radius:10px;background:var(--surface)}.tre-d-kort h2{margin:0;font-size:18px;overflow-wrap:anywhere}.tre-d-kort p{margin:1px 0 9px}.tre-d-kort .acts{gap:8px}
.tre-d-smart{display:flex;align-items:center;gap:8px;margin:0;min-height:32px;padding:4px 12px;border-radius:6px;background:var(--surface);box-shadow:0 1px 3px rgba(0,0,0,.2);font-size:13.5px;font-weight:500}.tre-d-smart b{padding:1px 7px;border-radius:4px;background:#ffe2a6;color:#4a3000;font-weight:600}.tre-d-smart i{width:92px;height:10px;border-radius:5px;background:linear-gradient(90deg,#3f6fd1,#4aa3d8 27%,#58b368 55%,#e6b13c 73%,#d9502f)}
.tre-d-tur{display:inline-flex;align-items:center;gap:9px;height:44px;padding:0 17px 0 15px;border:0;border-radius:22px;background:var(--surface);color:var(--ink);box-shadow:0 1px 4px rgba(0,0,0,.24);font:600 15px/1 inherit;font-family:inherit;cursor:pointer}.tre-d-tur i{width:0;height:0;border-left:11px solid var(--accent);border-block:7px solid transparent}.tre-d-tur:hover{background:var(--accent);color:var(--accent-ink)}.tre-d-tur:hover i{border-left-color:currentColor}.tre-d-tur:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tre-d.tur :is(.tre-d-topp,.tre-d-bunn){display:none}
.tre-d-lukk{position:absolute;right:4px;top:4px;width:44px;height:44px;border:0;background:none;color:var(--ink-2);font-size:22px;line-height:1}
.tre-d .bare-tlf{display:none}
@media (max-width:760px){
  html:has(.tre-d-full){overflow:hidden}.tre-d-full .top,.tre-d-full .banner{display:none}
  .tre-d-full .tre-d{position:fixed;z-index:8;left:0;right:0;top:0;bottom:calc(58px + env(safe-area-inset-bottom,0px));height:auto;min-height:0;border:0;border-radius:0}
  .tre-d-topp{padding:calc(8px + env(safe-area-inset-top,0px)) 8px 0;justify-content:center}.tre-d .segment{max-width:100%}
  .tre_ferd{order:-2}.tre_smart{order:-1}.tre_ferd span,.tre_utseende span{display:none}.tre_ferd select,.tre_utseende select{padding-left:4px}
  .tre-d-lag{position:absolute;left:0;right:0;top:calc(100cqh - 56px);padding:4px 8px 8px;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}.tre-d-lag::-webkit-scrollbar{display:none}
  .tre-d .lagknapp,.tre-d-kurs{height:44px;min-height:44px}.tre-d-kurs select{max-width:118px}.tre-d-bunn{bottom:56px;padding:0 8px 2px}.tre-d .bare-tlf{display:inline-flex}
}
@media (min-width:761px){.tre-d .segment{order:-2}.tre-d-tur{order:-1;height:40px}}
@media (max-height:520px) and (min-width:761px){.tre-d{height:calc(100vh - 84px);min-height:240px}}`;
document.head.append(h('style', { text: CSS }));
const full = (paa) => document.body.classList.toggle('tre-d-full', paa);
/* Sier fra til modellen hvor mye av lerretet knappene dekker */
function maalKant() {
  const boks = vert.closest('.tre-d'), hus = st.hus; if (!boks || !hus || !hus.settKant) return; const r = boks.getBoundingClientRect(), del = (k) => boks.querySelector(k), lag = del('.tre-d-lag'), kort = del('.tre-d-kort'), seg = del('.segment'), brikke = del('.tre-d-smart'); if (!r.height || !lag || !seg) return;
  const l = lag.getBoundingClientRect(), nede = l.top - r.top > r.height / 2;
  hus.settKant({ topp: Math.round((brikke || (nede ? seg : lag)).getBoundingClientRect().bottom - r.top), bunn: nede ? Math.round(r.bottom - l.top) : 0, kort: kort ? Math.round(kort.offsetHeight + 4) : 0 });
}
new ResizeObserver(maalKant).observe(vert);
/* Page Up og Page Down går opp og ned en etasje */
vert.addEventListener('keydown', (e) => {
  if (!['PageUp', 'PageDown'].includes(e.key) || !st.hus) return; e.preventDefault(); const l = [null, ...etasjene()], i = l.indexOf(st.etasje), n = l[i + (e.key === 'PageUp' ? -1 : 1)]; if (n !== undefined) velgEtasje(n);
  const f = vert.querySelector('canvas'); if (f) f.focus({ preventScroll: true });
});
const etasjene = () => SV.ETASJER.filter((e) => !['Ikke plassert', 'Ute'].includes(e) && liste('rom').some((r) => r.etasje === e && harPlan(r))).reverse();
const velgEtasje = (e) => { st.etasje = e; if (!e) st.ferd = 'snu'; if (st.hus) { st.hus.settEtasje(e); visLag(); } SV.render(); };

function stopp() {
  full(false); if (slutt) { slutt(); slutt = null; } clearTimeout(st.smartVent); sistSmart = '';
  const hus = st.hus; st.hus = null; st.valgt = null; st.tur = false; st.tilstand = 'av';
  try { if (hus) hus.stopp(); } catch (e) { console.warn(e); }
  vert.replaceChildren();
}
SV.forlat['3d'] = stopp;

function valgtKort() {
  const v = st.valgt; if (!v) return null;
  const x = (S[{ rom: 'rom', punkt: 'punkter', nett: 'nett' }[v.type]] || {})[v.id]; if (!x) return null;
  const r = v.type === 'rom' ? x : S.rom[x.romId], k = S.kurser[x.kursId];
  const linje = v.type === 'rom' ? (harPlan(x) ? `${SV.nb2(x.plan.b)} × ${SV.nb2(x.plan.d)} m${x.plan.malt ? '' : ', omtrentlig'}` : 'Ikke plassert') : [x.type, r && r.navn, v.type === 'punkt' && SV.erEl(x.type) ? (k ? SV.kursTittel(k) : 'ukjent kurs') : '', x.pos && typeof x.pos.x === 'number' ? '' : 'plassering ikke satt'].filter(Boolean).join(' · ');
  return h('div', { class: 'tre-d-bunn' }, h('div', { class: 'tre-d-kort' }, h('h2', { text: x.navn || 'Uten navn' }), h('p', { class: 'meta', text: linje }),
    h('button', { type: 'button', class: 'tre-d-lukk', 'aria-label': 'Lukk', onclick: () => { st.valgt = null; if (st.hus) st.hus.velg(null); SV.render(); } }, '×'),
    h('div', { class: 'acts' }, r ? btn('Vis i planen', () => SV.apneRom(v.type === 'rom' ? v.id : x.romId)) : null,
      rw(btn('Rediger', () => (v.type === 'rom' ? SV.redigerRom(v.id) : v.type === 'punkt' ? SV.redigerPunkt(v.id) : SV.redigerEnhet(v.id)), 'ghost')))));
}
SV.views['3d'] = () => {
  if (st.tilstand === 'av') queueMicrotask(last);
  if (st.hus && st.nr !== SV.dataNr) { st.nr = SV.dataNr; st.hus.oppdater(data()); if (st.smart) visSmart(true); }
  const etasjer = etasjene();
  const borte = liste('rom').filter((r) => !harPlan(r) && r.etasje !== 'Ute').sort(SV.navnSort), kurser = SV.skapSortert().flatMap((k) => SV.kurserI(k.id));
  const klar = st.tilstand === 'klar';
  const borteFra = st.tilstand === 'mangler' || st.tilstand === 'feil', farge = st.kurs && st.hus && st.hus.kursfarge && st.hus.kursfarge(st.kurs);
  full(!borteFra); let lagRad; requestAnimationFrame(() => { if (lagRad && st.rull) lagRad.scrollLeft = st.rull; maalKant(); });
  return [
    h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Huset i 3D' }), h('p', { class: 'lede', text: 'Bygget av målene på plantegningen. Dra for å snu, og trykk på noe for å gå dit.' }))),
    !etasjer.length ? h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom har mål ennå' }), h('p', { text: 'Legg inn mål på rommene i plantegningen, så dukker de opp her.' })) : null,
    borteFra ? h('div', { class: 'empty' }, h('h2', { text: st.tilstand === 'feil' ? '3D virker ikke i denne nettleseren' : 'Får ikke åpnet 3D-visningen' }),
      h('p', { text: st.tilstand === 'feil' ? 'Resten av appen virker som vanlig. Prøv en annen nettleser eller enhet.' : 'Den er ikke på plass ennå, eller nettet er borte. Resten av appen virker som vanlig.' }), btn('Prøv igjen', () => { st.tilstand = 'av'; SV.render(); })) : null,
    h('section', { hidden: borteFra },
      h('div', { class: st.tur ? 'tre-d tur' : 'tre-d' }, vert, klar ? null : h('p', { class: 'tre-d-venter', text: 'Bygger huset …' }),
        h('div', { class: 'tre-d-topp' },
          h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, [[null, 'Hele'], ...etasjer.map((e) => [e, e === 'Kjeller / sokkel' ? 'Sokkel' : e])].map(([e, n]) => h('button', { type: 'button', disabled: !klar, 'aria-pressed': String(st.etasje === e), onclick: () => velgEtasje(e) }, n))),
          lagRad = h('div', { class: 'tre-d-lag', role: 'group', 'aria-label': 'Vis', onscroll: (e) => { st.rull = e.target.scrollLeft; } }, LAG.flatMap(([k, n]) => [h('button', { type: 'button', class: 'btn mini lagknapp', disabled: !klar || (k === 'tak' && innsyn()) || (k === 'sol' && st.smart === 'lys'), 'aria-pressed': String(lagNaa()[k]), onclick: () => { if (k === 'spreng' && innsyn()) st.samlet = !st.samlet; else st.lag[k] = !st.lag[k]; if (k === 'spreng' && st.lag.spreng && (st.etasje || st.ferd !== 'snu')) { st.ferd = 'snu'; st.etasje = null; st.hus.settEtasje(null); } visLag(); SV.render(); } }, n),
            k === 'el' && kurser.length ? h('label', { class: 'tre-d-kurs' }, farge ? h('i', { style: `background:${farge}` }) : null, 'Kurs', h('select', { id: 'tre_kurs', disabled: !klar, value: st.kurs, onchange: (e) => { st.kurs = e.target.value; e.target.blur(); st.hus.settKurs(st.kurs || null); SV.render(); } }, h('option', { value: '' }, 'Alle'), kurser.map((q) => h('option', { value: q.id }, SV.kursTittel(q))))) : null]),
            valg('tre_ferd', 'Bevegelse', FERD, st.ferd, klar, (v) => { settFerd(v); husk('ferd', v); }),
            valg('tre_smart', 'Smart', SMART, st.smart, klar, (v) => { st.smart = v; st.samlet = false; husk('smart', v); visSmart(true); visLag(); }),
            valg('tre_utseende', 'Utseende', NAVN, st.smart === 'lys' ? 'kveld' : st.utseende, klar, (v) => { if (st.smart === 'lys') { st.smart = ''; husk('smart', ''); visSmart(true); visLag(); } st.utseende = v; husk('utseende', v); if (st.hus.settUtseende) st.hus.settUtseende(v); }),
            valg('tre_aarstid', 'Årstid', AAR, st.aarstid, klar, (v) => { st.aarstid = v; husk('aarstid', v); if (st.hus.settAarstid) st.hus.settAarstid(v); }),
            rw(btn('Høyder og tak', () => SV.redigerBygg(), 'mini lagknapp bare-tlf'))), smartBrikke(), klar && !st.etasje && st.ferd === 'snu' && !st.smart && !st.lag.sol && st.hus.rundtur && etasjer.length ? h('button', { type: 'button', class: 'tre-d-tur', onclick: visRundt }, h('i', { 'aria-hidden': 'true' }), 'Vis meg huset') : null),
        valgtKort()),
      borte.length ? h('p', { class: 'small' }, h('b', { text: 'Ikke plassert: ' }), borte.map((r) => r.navn).join(', ') + '. Rom uten mål vises ikke i modellen.') : null),
    h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#plan' }, 'Til plantegningen'), rw(btn('Høyder og tak', () => SV.redigerBygg())))
  ];
};
