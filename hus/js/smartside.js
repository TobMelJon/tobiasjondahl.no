// Siden «Smart»: huset slik det er nå, og planen for det som kan bli smart. Gir også etasjekartet laget «Smart».
// Tallene kommer fra smart.js. Er kilden eksempelet, står det over dem. Planen ligger i meta/smart.
import * as smart from './smart.js';
import { vEnheter } from './enheter.js';
const SV = window.SV;
const { S, ui, h, s, btn, rw, liste, clone, write, toast, nb } = SV;

const st = ui.smart = { fane: 'naa', feil: '' }, hk = { adresse: '', nokkel: '', svar: null, tester: false };
const er = () => smart.kilde() === 'eksempel';

/* ---------- følge med ---------- */
let stopp = null, koblet = -1, venter = 0;
function foelg(paa) {
  if (koblet !== SV.dataNr) { koblet = SV.dataNr; smart.koble({ rom: S.rom, punkter: S.punkter }); }
  if (paa && !stopp) stopp = smart.lytt(() => { if (venter) return; venter = setTimeout(() => { venter = 0; SV.smartNr = (SV.smartNr || 0) + 1; if (ui.view === 'smart' || (ui.view === 'plan' && (ui.plan.lag.smart || SV.nattStand || SV.varme.smart()))) SV.scheduleRender(); }, 60); });
  else if (!paa && stopp) { stopp(); stopp = null; }
}
smart.lyttStatus(() => { if (ui.view === 'smart') SV.scheduleRender(); });
/* Det kartet trenger per rom */
SV.smartLag = (paa) => {
  foelg(paa); if (!paa) return null;
  const ut = new Map(), r = (id) => { if (!ut.has(id)) ut.set(id, { temp: null, lys: [], apne: [], varsel: [] }); return ut.get(id); };
  for (const e of smart.enheter()) { if (!e.rom) continue; const o = r(e.rom), v = e.evner; if (typeof v.measure_temperature === 'number' && (o.temp == null || e.type === 'føler')) o.temp = v.measure_temperature; if (erLys(e) && v.onoff) o.lys.push(e); if (v.alarm_contact) o.apne.push(e); if (v.alarm_water || v.alarm_smoke) o.varsel.push(e); }
  return ut;
};
SV.smartEksempel = er;
/* Varmekartets «Strøm nå»: apparatene som melder watt i et rom. I et ekte hus bare når Homey er koblet til. Måleren for hele huset er ikke med. */
SV.smartStrom = { kan: () => !er() || ui.demo, les: () => smart.enheter().filter((e) => e.type !== 'strømmåler' && !e.borte && e.rom && e.evner.measure_power > 0).map((e) => ({ id: e.id, punkt: e.punkt, rom: e.rom, watt: e.evner.measure_power })) };
const erLys = (e) => e.type === 'lys' || e.type === 'dimmer';
/* Kald blå til varm rød, med nøytral midt i. 21 grader er midten. */
SV.smartFarge = (t) => (t < 16 ? '#3f7fd0' : t < 19 ? '#6fb1e0' : t < 21 ? '#8ccfb0' : t < 23 ? '#f0c95c' : t < 25 ? '#ee9a48' : '#d9583c');
async function sett(e, k, v) {
  /* å låse opp døra med et bomtrykk skal ikke gå an */
  if (k === 'locked' && !v && !(st.opp && st.opp.id === e.id && Date.now() - st.opp.tid < 5000)) { st.opp = { id: e.id, tid: Date.now() }; toast(`Trykk én gang til for å låse opp ${e.navn.toLowerCase()}.`); return; }
  st.opp = null; try { await smart.sett(e.id, k, v); st.feil = ''; } catch (x) { toast(x.message); } SV.smartNr = (SV.smartNr || 0) + 1; SV.render();
}

/* ---------- nå ---------- */
const grad = (t) => nb(Math.round(t * 10) / 10) + '°', watt = (w) => (w >= 1000 ? nb(Math.round(w / 100) / 10) + ' kW' : Math.round(w) + ' W');
/* En som bare kan lese, får se, men ikke styre et ekte hus. Eksempelet kan alle prøve. smart.sett() sier også nei, uansett hva som vises her. */
const bareSe = () => ui.readOnly && !er();
const bryter = (e, k = 'onoff', ord = ['på', 'av']) => h('button', { type: 'button', role: 'switch', class: 'vippe', id: `sm_${e.id}_${k}`, 'aria-checked': String(!!e.evner[k]), 'aria-label': `${e.navn}, ${e.evner[k] ? ord[0] : ord[1]}`, disabled: bareSe(), onclick: () => sett(e, k, !e.evner[k]) }, h('i'));
function enhetsrad(e) {
  const v = e.evner, alarm = v.alarm_water || v.alarm_smoke, tekst = [
    'alarm_water' in v ? (v.alarm_water ? 'Vann oppdaget' : 'Tørt') : '', 'alarm_smoke' in v ? (v.alarm_smoke ? 'Røyk oppdaget' : 'Ingen røyk') : '', 'alarm_contact' in v ? (v.alarm_contact ? (e.type === 'vindu' ? 'Åpent' : 'Åpen') : 'Lukket') : '', 'alarm_motion' in v ? (v.alarm_motion ? 'Bevegelse nå' : 'Ingen bevegelse') : '', 'locked' in v ? (v.locked ? 'Låst' : 'Ulåst') : '',
    'measure_temperature' in v ? grad(v.measure_temperature) : '', 'measure_humidity' in v ? v.measure_humidity + ' % fukt' : '', 'windowcoverings_set' in v ? (v.windowcoverings_set > 0.95 ? 'Oppe' : v.windowcoverings_set < 0.05 ? 'Nede' : Math.round(v.windowcoverings_set * 100) + ' % oppe') : '', 'measure_power' in v ? 'bruker ' + watt(v.measure_power) : '', e.borte ? 'svarer ikke' : ''].filter(Boolean).join(' · ');
  return h('div', { class: 'sm-rad' + (alarm ? ' alarm' : ''), 'data-enhet': e.id }, h('span', { class: 'rad-main' }, h('b', { text: e.navn }), h('span', { class: 'meta', text: tekst || (v.onoff ? 'På' : 'Av') })),
    'dim' in v && v.onoff ? h('input', { type: 'range', min: 5, max: 100, step: 5, value: Math.round(v.dim * 100), 'aria-label': 'Lysstyrke, ' + e.navn, disabled: bareSe(), onchange: (x) => { const n = Number(x.target.value) / 100; x.target.blur(); sett(e, 'dim', n); } }) : null,
    'target_temperature' in v ? h('span', { class: 'sm-varme', role: 'group', 'aria-label': 'Ønsket temperatur, ' + e.navn }, h('button', { type: 'button', id: `sm_${e.id}_ned`, 'aria-label': 'Kaldere', disabled: bareSe(), onclick: () => sett(e, 'target_temperature', v.target_temperature - 0.5) }, '−'), h('output', { text: grad(v.target_temperature) }), h('button', { type: 'button', id: `sm_${e.id}_opp`, 'aria-label': 'Varmere', disabled: bareSe(), onclick: () => sett(e, 'target_temperature', v.target_temperature + 0.5) }, '+')) : null,
    'windowcoverings_set' in v && !bareSe() ? btn(v.windowcoverings_set > 0.5 ? 'Ned' : 'Opp', () => sett(e, 'windowcoverings_set', v.windowcoverings_set > 0.5 ? 0 : 1), 'mini') : null,
    'locked' in v ? bryter(e, 'locked', ['låst', 'ulåst']) : null, 'onoff' in v ? bryter(e) : null);
}
/* Strømmen i dag: én søyle per time, og de tre som bruker mest nå. Ingen priser, for dem vet vi ikke. */
const kwh = (x) => nb(Math.round(x * 10) / 10) + ' kWh', kl = (t) => String(t).padStart(2, '0');
function vStrom(l, maler) {
  const f = smart.forbruk(), naa = maler ? maler.evner.measure_power || 0 : 0, bruker = l.filter((e) => e !== maler && e.type !== 'strømmåler' && !e.borte && e.evner.measure_power > 0).sort((a, b) => b.evner.measure_power - a.evner.measure_power), tre = bruker.slice(0, 3), mest = Math.max(naa, ...tre.map((e) => e.evner.measure_power)); if (!f && !tre.length) return null;
  const liste3 = tre.length ? h('div', { class: 'st-tre' }, h('h3', { text: 'Bruker mest nå' }), tre.map((e) => h('div', { class: 'st-rad' }, h('span', { class: 'rad-main' }, h('b', { text: e.navn }), h('span', { class: 'meta', text: (S.rom[e.rom] || {}).navn || 'Hele huset' })), h('span', { class: 'st-w', text: watt(e.evner.measure_power) }), h('i', { style: `--del:${(e.evner.measure_power / mest * 100).toFixed(1)}%`, 'aria-hidden': 'true' }))), maler ? h('p', { class: 'small dim', text: `Hele huset bruker ${watt(naa)}.` }) : null) : null;
  if (!f) return h('section', { class: 'sheet blk' }, liste3);
  const topp = Math.max(...f.map((x) => x.kwh), 0.1), steg = [0.5, 1, 2, 4, 5, 10, 20].find((x) => topp / x <= 2.5) || 50, tak = Math.ceil(topp / steg) * steg, sum = f.reduce((a, x) => a + x.kwh, 0), siste = f.length - 1, i = st.time != null && st.time <= siste ? st.time : null, v = i == null ? null : f[i];
  const velg = (t) => { st.time = t; SV.render(); }, hopp = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const t = Math.max(0, Math.min(siste, Number(e.currentTarget.dataset.t) + d)); velg(t); const b = document.getElementById('st_' + t); if (b) b.focus(); };
  return h('section', { class: 'sheet blk st' }, h('div', { class: 'st-graf' }, h('h2', { text: 'Strømmen i dag' }), h('p', { class: 'st-tall', role: 'status' }, h('b', { text: kwh(v ? v.kwh : sum) }), h('span', { class: 'meta', text: v ? `kl. ${kl(i)}–${kl(i + 1)}${v.hel ? '' : ', så langt'}` : 'siden midnatt' })),
    h('div', { class: 'st-soyler', role: 'group', 'aria-label': 'Forbruk time for time' }, Array.from({ length: Math.round(tak / steg) }, (_, n) => h('span', { class: 'st-linje', style: `bottom:${((n + 1) * steg / tak * 100).toFixed(2)}%`, 'aria-hidden': 'true' }, h('small', { text: nb((n + 1) * steg) + (n + 1 === Math.round(tak / steg) ? ' kWh' : '') }))),
      Array.from({ length: 24 }, (_, t) => { const x = f[t]; return x ? h('button', { type: 'button', id: 'st_' + t, 'data-t': t, tabindex: t === (i == null ? siste : i) ? 0 : -1, class: (x.hel ? '' : 'delvis') + (t === i ? ' valgt' : ''), 'aria-pressed': String(t === i), 'aria-label': `Klokka ${t} til ${t + 1}: ${kwh(x.kwh)}${x.hel ? '' : ' så langt'}`, title: `${kl(t)}–${kl(t + 1)}: ${kwh(x.kwh)}`, onclick: () => velg(t === i ? null : t), onkeydown: hopp }, h('i', { style: `height:${(x.kwh / tak * 100).toFixed(2)}%` })) : h('span', null); })),
    h('div', { class: 'st-akse', 'aria-hidden': 'true' }, [0, 6, 12, 18, 24].map((t) => h('small', { style: `left:${t / 24 * 100}%`, text: kl(t) })))), liste3);
}
function vNaa() {
  const l = smart.enheter(), sta = smart.status(), lys = l.filter((e) => erLys(e) && e.evner.onoff), apne = l.filter((e) => e.evner.alarm_contact), varsel = l.filter((e) => e.evner.alarm_water || e.evner.alarm_smoke), maler = l.find((e) => e.type === 'strømmåler'), f = l.filter((e) => e.type === 'føler' && 'measure_temperature' in e.evner);
  const rom = SV.romSortert().filter((r) => l.some((e) => e.rom === r.id)), uten = l.filter((e) => !e.rom || !S.rom[e.rom]);
  const kort = (navn, verdi, under, knapp, cls) => h('div', { class: 'sm-kort ' + (cls || '') }, h('span', { class: 'meta', text: navn }), h('b', { text: verdi }), under ? h('span', { class: 'meta', text: under }) : null, knapp || null);
  return [er() ? h('p', { class: 'sm-merke' }, h('b', { text: 'Eksempel. ' }), 'Tallene og enhetene er oppdiktet, og ingenting i huset blir styrt. ', h('a', { href: '#innstillinger' }, 'Koble til Homey')) : sta.ok === false ? h('p', { class: 'sm-merke', role: 'status' }, h('b', { text: 'Får ikke kontakt med Homey. ' }), sta.feil + (sta.tid ? ` Viser det som var sist kjent ${new Date(sta.tid).toLocaleString('nb-NO', { dateStyle: 'short', timeStyle: 'short' })}.` : '')) : null,
    varsel.length ? h('p', { class: 'flag crit', role: 'alert', text: varsel.map((e) => e.navn + ': ' + (e.evner.alarm_water ? 'vann oppdaget' : 'røyk oppdaget')).join('. ') }) : null,
    l.length ? h('div', { class: 'sm-korter' }, maler ? kort('Strøm nå', watt(maler.evner.measure_power || 0)) : null, f.length ? kort('Inne', grad(f.reduce((a, e) => a + e.evner.measure_temperature, 0) / f.length), 'snitt av ' + f.length + (f.length === 1 ? ' føler' : ' følere')) : null,
      kort('Lys på', String(lys.length), lys.map((e) => e.navn).join(', ') || 'Alt er av', lys.length && !bareSe() ? btn('Slå av alt lys', async () => { try { for (const e of lys) await smart.sett(e.id, 'onoff', false); } catch (x) { toast(x.message); } SV.render(); }, 'mini') : null), kort('Åpne dører og vinduer', String(apne.length), apne.map((e) => e.navn).join(', ') || 'Alt er lukket')) : h('div', { class: 'empty' }, h('h2', { text: 'Ingen enheter ennå' }), h('p', { text: sta.ok === null ? 'Henter enhetene fra Homey …' : 'Homey svarte uten noen enheter.' })),
    vEnheter(l),
    vStrom(l, maler),
    h('p', null, h('button', { type: 'button', class: 'btn', onclick: () => { ui.plan.lag.smart = true; SV.go('plan'); } }, 'Vis i etasjekartet')),
    h('div', { class: 'sm-romliste' }, rom.map((r) => h('section', { class: 'sheet' }, h('header', { class: 'sheet-head' }, h('h2', { text: r.navn || 'Rom uten navn' })), l.filter((e) => e.rom === r.id).map(enhetsrad))), uten.length ? h('section', { class: 'sheet' }, h('header', { class: 'sheet-head' }, h('h2', { text: rom.length ? 'Hele huset' : 'Enheter' })), uten.map(enhetsrad)) : null)];
}

/* ---------- kveld ---------- */
/* Det du vil vite og gjøre fra senga: hva som står på eller åpent, og én knapp som ordner det. Alltid mørk. */
const ute = (e) => ((S.rom[e.rom] || {}).etasje || e.etasje || (/^ute/i.test(e.navn) ? 'Ute' : '')) === 'Ute';
async function godNatt(lys, laaser) {
  const jobber = [...lys.map((e) => [e, 'onoff', false]), ...laaser.map((e) => [e, 'locked', true])], svar = await Promise.allSettled(jobber.map(([e, k, v]) => smart.sett(e.id, k, v))), feilet = jobber.filter((_, i) => svar[i].status === 'rejected').map(([e]) => e.navn);
  if (feilet.length) toast('Gikk ikke: ' + feilet.join(', ') + '.'); SV.smartNr = (SV.smartNr || 0) + 1; SV.render();
}
/* Huset slik det er tegnet, etasje over etasje, med lys i rommene der det er på og en ramme rundt det som står åpent */
function kveldshus(inne, aapne) {
  const M = 40, paa = new Set(inne.map((e) => e.rom)), ap = new Set(aapne.map((e) => e.rom)), rom = liste('rom').filter((r) => SV.geo.harPlan(r) && !['Ute', 'Ikke plassert'].includes(r.etasje)); if (!rom.length) return null;
  const x0 = Math.min(...rom.map((r) => r.plan.x)), x1 = Math.max(...rom.map((r) => r.plan.x + r.plan.b)), y0 = Math.min(...rom.map((r) => r.plan.y)), y1 = Math.max(...rom.map((r) => r.plan.y + r.plan.d)), etasjer = SV.ETASJER.filter((e) => rom.some((r) => r.etasje === e)).reverse();
  return h('div', { class: 'kv-hus', role: 'img', 'aria-label': paa.size ? 'Lys på i ' + [...paa].map((id) => (S.rom[id] || {}).navn).filter(Boolean).join(', ') : 'Huset er mørkt' }, etasjer.map((e) => h('div', null, h('small', { text: e }), s('svg', { viewBox: `${(x0 - 0.3) * M} ${(y0 - 0.3) * M} ${(x1 - x0 + 0.6) * M} ${(y1 - y0 + 0.6) * M}`, 'aria-hidden': 'true' },
    s('defs', null, s('radialGradient', { id: 'kv-lys', r: '.75' }, s('stop', { offset: '0', 'stop-color': '#f2b25a' }), s('stop', { offset: '1', 'stop-color': '#8a4d1a' }))), rom.filter((r) => r.etasje === e).map((r) => s('path', { d: SV.kart.vei(SV.geo.hjorner(r.plan)), class: ap.has(r.id) ? 'aapen' : '', fill: paa.has(r.id) ? 'url(#kv-lys)' : 'var(--surface-2)' }))))));
}
function vKveld() {
  const l = smart.enheter(), sta = smart.status(), v = (k) => l.filter((e) => k in e.evner), lys = l.filter((e) => erLys(e) && e.evner.onoff && !e.borte), inne = lys.filter((e) => !ute(e)), utelys = lys.filter(ute), aapne = v('alarm_contact').filter((e) => e.evner.alarm_contact), ulaast = v('locked').filter((e) => !e.evner.locked && !e.borte), staar = (e) => aapne.some((d) => d.type === 'dør' && (d.rom === e.rom || !d.rom || !e.rom)), kanLaases = ulaast.filter((e) => !staar(e)), alarm = l.filter((e) => e.evner.alarm_water || e.evner.alarm_smoke), borte = l.filter((e) => e.borte);
  const hvor = (e) => (S.rom[e.rom] ? S.rom[e.rom].navn : ''), rad = (navn, under, knapp, cls) => h('div', { class: 'kv-rad ' + (cls || '') }, h('span', { class: 'rad-main' }, h('b', { text: navn }), under ? h('span', { class: 'meta', text: under }) : null), knapp || null), laast = ui.readOnly && !er();
  /* en dør som står åpen, skal ikke låses: da går bolten ut i løse lufta */
  /* en temperatur per rom, føleren først, soverommene øverst */
  const temp = new Map(); for (const e of v('measure_temperature')) if (S.rom[e.rom] && !ute(e) && (!temp.has(e.rom) || e.type === 'føler')) temp.set(e.rom, e.evner.measure_temperature);
  const uteT = v('measure_temperature').filter((e) => ute(e) && !e.borte).sort((a, b) => (b.type === 'føler') - (a.type === 'føler'))[0];
  const temper = [...temp].sort(([a], [b]) => /sov/i.test(S.rom[b].navn || '') - /sov/i.test(S.rom[a].navn || '')), kan = inne.length || kanLaases.length, tell = (n, en, fl) => (n === 1 ? en : `${n} ${fl}`), gjor = [inne.length ? `slå av ${tell(inne.length, 'ett lys', 'lys')}` : '', kanLaases.length ? `lås ${tell(kanLaases.length, 'døra', 'dører')}` : ''].filter(Boolean).join(' og ');
  const n = inne.length + ulaast.length + aapne.length, gammelt = sta.ok === false;
  const hus = l.length ? kveldshus(inne, aapne) : null;
  return [er() ? h('p', { class: 'sm-merke' }, h('b', { text: 'Eksempel. ' }), 'Ingenting i huset blir styrt. ', h('a', { href: '#innstillinger' }, 'Koble til Homey')) : gammelt ? h('p', { class: 'sm-merke', role: 'status' }, h('b', { text: 'Får ikke kontakt med Homey. ' }), sta.tid ? `Viser det som var kjent ${new Date(sta.tid).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : sta.feil) : null,
    alarm.length ? h('p', { class: 'flag crit kv-alarm', role: 'alert', text: alarm.map((e) => `${e.navn}: ${e.evner.alarm_water ? 'vann oppdaget' : 'røyk oppdaget'}`).join('. ') }) : null,
    !l.length ? h('div', { class: 'empty' }, h('h3', { text: 'Ingen enheter' }), h('p', { text: 'Homey har ikke sendt noen enheter ennå.' })) : [
      hus,
      h('p', { class: 'kv-stor', role: 'status', text: alarm.length ? 'Se til huset' : n ? `${n === 1 ? 'Én ting' : n + ' ting'} før du sover` : gammelt ? 'Alt var i orden sist' : 'Alt er i orden' }),
      kan ? h('button', { type: 'button', class: 'btn primary kv-natt', id: 'kv_natt', disabled: laast || gammelt, onclick: () => godNatt(inne, kanLaases) }, h('b', { text: 'God natt' }), h('span', { text: gjor[0].toUpperCase() + gjor.slice(1) })) : null,
      h('section', { class: 'sheet kv-liste' }, aapne.map((e) => rad(e.navn, [e.type === 'vindu' ? 'Åpent' : 'Åpen', hvor(e)].filter(Boolean).join(' · '), null, 'obs')), ulaast.map((e) => rad(e.navn, staar(e) ? 'Ulåst · lukk døra først' : 'Ulåst', laast || gammelt || staar(e) ? null : btn('Lås', () => sett(e, 'locked', true), 'mini'), 'obs')),
        inne.map((e) => rad(e.navn, 'På', laast || gammelt ? null : btn('Slå av', () => sett(e, 'onoff', false), 'mini'), 'obs')),
        v('alarm_contact').length && !aapne.length ? rad('Dører og vinduer', 'Alt er lukket') : null, v('locked').length && !ulaast.length ? rad('Lås', 'Låst') : null, l.some(erLys) && !inne.length ? rad('Lys inne', 'Alt er av') : null, utelys.length ? rad('Utelys', 'På') : null, borte.length ? rad('Svarer ikke', borte.map((e) => e.navn).join(', ')) : null),
      temper.length || uteT ? h('div', { class: 'kv-temp', role: 'group', 'aria-label': 'Temperatur' }, temper.map(([id, t]) => h('div', null, h('b', { text: grad(t) }), h('span', { class: 'meta', text: S.rom[id].navn || 'Rom' }))), uteT ? h('div', { class: 'ute' }, h('b', { text: grad(uteT.evner.measure_temperature) }), h('span', { class: 'meta', text: 'Ute' })) : null) : null]];
}

/* ---------- drømmen ---------- */
/* hvem: 'selv' eller 'elektriker'. Fast installasjon er alltid elektriker. Ingen priser og ingen produkter. */
const SLAG = {
  lys: ['Lys som styrer seg selv', 'Tennes ved bevegelse eller solnedgang, og slukkes når dere går.', 'Smarte pærer i lampene, når bryteren får stå på.', 'selv'],
  bryter: ['Smart bryter eller dimmer i veggen', 'Bryteren virker som før, og lyset kan styres i tillegg.', 'Bryter eller dimmer som passer til lampene og Homey.', 'elektriker'],
  plugg: ['Smartplugg', 'Slår av det som står på, og viser hva det bruker.', 'Plugg mellom stikk og apparat. Sjekk at den tåler effekten.', 'selv'],
  termostat: ['Smart termostat', 'Senker varmen om natta og når dere er borte.', 'Termostat som passer til varmekabelen eller ovnen, og Homey.', 'elektriker'],
  varmepumpe: ['Styre varmepumpa', 'Senker og hever varmen etter klokka og hvem som er hjemme.', 'Homey kan sende infrarødt. Sjekk om pumpa di kan styres slik eller over nett.', 'selv'],
  dor: ['Føler på dør', 'Sier fra når døra står åpen, og kan tenne lys.', 'Batteriføler som limes på karmen.', 'selv'],
  vindu: ['Føler på vindu', 'Sier fra når det regner eller dere går, og vinduet er åpent.', 'Batteriføler som limes på karmen.', 'selv'],
  las: ['Smart lås', 'Låser seg etter dere, og kan starte «vi går».', 'Lås som passer til døra. Sjekk mål og hva forsikringen krever.', 'selv'],
  lekkasje: ['Lekkasjevarsler', 'Sier fra med en gang det kommer vann på gulvet.', 'Batteriføler på gulvet, under benken eller ved sluket.', 'selv'],
  klima: ['Temperatur og fukt', 'Viser inneklimaet, og kan styre varme og vifte.', 'Batteriføler på veggen, ikke i sola eller over ovnen.', 'selv'],
  bevegelse: ['Bevegelse', 'Tenner lyset for deg, og svakere om natta.', 'Batteriføler i et hjørne, vendt bort fra ovn og vindu.', 'selv'],
  royk: ['Koblet røykvarsler', 'Går én, går alle, og Homey kan tenne lyset.', 'Røykvarslere som kan kobles sammen og til Homey.', 'selv'],
  utelys: ['Utelys etter sola', 'På når det blir mørkt, av når det lysner.', 'Smart bryter eller relé på kursen til utelyset.', 'elektriker'],
  lader: ['Elbillading når strømmen er billig', 'Lader om natta, og venter når huset bruker mye.', 'Lader som kan styres fra Homey.', 'elektriker'],
  maler: ['Strømmen i hele huset', 'Viser forbruket nå, og sier fra når det er høyt.', 'Leser til HAN-porten på strømmåleren. Porten må åpnes hos nettselskapet.', 'selv'],
  hjemme: ['Hvem som er hjemme', 'Grunnlaget for «vi går» og «velkommen hjem».', 'Homey-appen på telefonene til dem som bor der.', 'selv']
};
const FLYT = [
  ['Når siste dør låses, slå av alt lys og senk varmen.', ['las', 'lys', 'termostat']], ['Når noen kommer hjem etter at det er blitt mørkt, tenn i gangen.', ['hjemme', 'lys']], ['Når det er bevegelse på badet om natta, tenn svakt lys i fem minutter.', ['bevegelse', 'lys']],
  ['Når det kommer vann på gulvet, send varsel til alle telefonene.', ['lekkasje']], ['Når et vindu har stått åpent i ti minutter og det er kaldt ute, senk varmen i rommet.', ['vindu', 'termostat']], ['Når sola går ned, tenn utelyset. Klokka 23, slå det av.', ['utelys']],
  ['Når fukten på badet blir høy, sett vifta på fullt til den er nede igjen.', ['klima']], ['Når huset bruker mye strøm, la elbilen vente.', ['maler', 'lader']], ['Når røykvarsleren går, tenn alt lys og lås opp døra.', ['royk', 'lys', 'las']], ['Når vi sier god natt, slå av alt, lås døra og senk varmen på soverommet.', ['lys', 'las', 'termostat']]
];
const STATUS = [['vil', 'Vil ha'], ['bestilt', 'Bestilt'], ['paa', 'På plass']], valgt = () => ((S.meta.smart || {}).valg) || {};
function settValg(k, v) { const g = clone(S.meta.smart || {}), l = { ...(g.valg || {}) }; if (l[k] === v) delete l[k]; else l[k] = v; write('meta', 'smart', { ...g, valg: l }); SV.render(); }
/* Forslagene bygger på det som er lagt inn: punktene, dørene og vinduene i rommet, og hva slags rom det er */
export function forslag(r) {
  const p = liste('punkter').filter((x) => x.romId === r.id), n = (t) => p.filter((x) => x.type === t).length, navn = r.navn || '', ut = [], flere = (k, a, b) => `${k} ${k === 1 ? a : b}`, legg = (slag, hva) => ut.push({ slag, hva }), ute = r.etasje === 'Ute';
  const ap = SV.geo.harPlan(r) ? liste('apninger').filter((a) => a.etasje === r.etasje && ['x1', 'y1', 'x2', 'y2'].every((k) => typeof a[k] === 'number') && SV.geo.vegger(r.plan).some((v) => SV.geo.paaVegg(a, v))) : [], andre = liste('rom').filter((x) => x.id !== r.id && x.etasje === r.etasje && SV.geo.harPlan(x)), ytre = (a) => !andre.some((x) => SV.geo.vegger(x.plan).some((v) => SV.geo.paaVegg(a, v)));
  const dorer = ap.filter((a) => a.type === 'dør' && ytre(a)).length, vinduer = ap.filter((a) => a.type === 'vindu').length, vat = /bad|vask|toalett|\bwc\b|dusj|kjøkken|teknisk/i.test(navn) || n('Vann') + n('Avløp') > 0;
  if (ute) { if (n('Lys')) legg('utelys', flere(n('Lys'), 'lyspunkt', 'lyspunkter')); return ut; }
  if (n('Lys')) { legg('lys', flere(n('Lys'), 'lyspunkt', 'lyspunkter')); legg('bryter', n('Bryter') ? flere(n('Bryter'), 'bryter', 'brytere') : 'bryter ikke lagt inn ennå'); } if (n('Stikkontakt')) legg('plugg', flere(n('Stikkontakt'), 'stikkontakt', 'stikkontakter'));
  const varme = p.filter((x) => x.type === 'Varme'); if (varme.some((x) => /varmepumpe/i.test(x.navn || ''))) legg('varmepumpe', 'varmepumpe'); if (varme.some((x) => !/varmepumpe/i.test(x.navn || ''))) legg('termostat', varme.filter((x) => !/varmepumpe/i.test(x.navn || '')).map((x) => x.navn).join(', '));
  if (dorer) { legg('las', flere(dorer, 'ytterdør', 'ytterdører')); legg('dor', flere(dorer, 'ytterdør', 'ytterdører')); } if (vinduer) legg('vindu', flere(vinduer, 'vindu', 'vinduer')); if (vat) legg('lekkasje', 'vann i rommet'); if (/bad|dusj|stue|soverom|kjeller|hybel|gjest|barn/i.test(navn)) legg('klima', ''); if (/gang|entr|trapp|bad|toalett|bod|vask/i.test(navn)) legg('bevegelse', ''); if (/gang|stue|soverom|kjøkken|hybel|loft/i.test(navn)) legg('royk', ''); return ut;
}
const huset = () => [{ slag: 'maler', hva: '' }, { slag: 'hjemme', hva: '' }, { slag: 'lader', hva: '' }];
const hvemChip = (s) => h('span', { class: 'chip' + (SLAG[s][3] === 'selv' ? ' ok' : ' warn'), text: SLAG[s][3] === 'selv' ? 'Kan gjøres selv' : 'Elektriker' });
function forslagsrad(k, f) {
  const [navn, gir, trengs] = SLAG[f.slag], v = valgt()[k];
  return h('div', { class: 'sm-forslag' }, h('div', { class: 'rad-main' }, h('span', { class: 'sm-tittel' }, h('b', { text: navn }), hvemChip(f.slag)), h('span', { text: gir }), h('span', { class: 'meta', text: (f.hva ? 'Finnes: ' + f.hva + '. ' : '') + 'Trengs: ' + trengs })),
    rw(h('div', { class: 'segment sm-status', role: 'group', 'aria-label': navn }, STATUS.map(([s, t]) => h('button', { type: 'button', id: `sv_${k}_${s}`, 'aria-pressed': String(v === s), onclick: () => settValg(k, s) }, t)))));
}
function vDrom() {
  const grupper = [{ id: 'huset', navn: 'Hele huset', l: huset() }, ...SV.romSortert().map((r) => ({ id: r.id, navn: r.navn || 'Rom uten navn', l: forslag(r) }))].filter((g) => g.l.length), alle = grupper.flatMap((g) => g.l.map((f) => ({ k: g.id + ':' + f.slag, slag: f.slag, rom: g.navn, v: valgt()[g.id + ':' + f.slag] }))), har = alle.filter((x) => x.v), slag = new Set(har.map((x) => x.slag)), st0 = ui.smart;
  const del = (v, t) => { const l = har.filter((x) => x.v === v); return l.length ? h('div', { class: 'sm-samlet' }, h('h3', { text: `${t} (${l.length})` }), ['selv', 'elektriker'].map((hv) => { const m = l.filter((x) => SLAG[x.slag][3] === hv); return m.length ? h('p', null, h('b', { text: hv === 'selv' ? 'Selv: ' : 'Elektriker: ' }), m.map((x) => `${SLAG[x.slag][0].toLowerCase()} (${x.rom.toLowerCase()})`).join(', ') + '.') : null; })) : null; };
  return [h('p', { class: 'lede', text: 'Forslagene bygger på punktene, dørene og vinduene som er lagt inn. Merk det du vil ha, så samles det i én liste.' }),
    h('section', { class: 'sheet blk' }, h('h2', { text: 'Listen din' }), har.length ? [del('vil', 'Vil ha'), del('bestilt', 'Bestilt'), del('paa', 'På plass'), btn('Kopier listen', () => navigator.clipboard.writeText(har.map((x) => `${STATUS.find((s) => s[0] === x.v)[1]}: ${SLAG[x.slag][0]}, ${x.rom} (${SLAG[x.slag][3]})`).join('\n')).then(() => toast('Kopiert.'), () => toast('Fikk ikke kopiert.')), 'mini')] : h('p', { class: 'small dim', text: 'Tom ennå. Trykk «Vil ha» på noe under.' })),
    h('p', { class: 'small' }, h('b', { text: 'Fast installasjon krever registrert elektriker. ' }), 'Det gjelder brytere, termostater og annet som kobles i veggen eller i skapet. Plugger, pærer og batterifølere kan du sette opp selv.'),
    h('div', { class: 'sm-grupper' }, grupper.map((g) => { const n = g.l.filter((f) => valgt()[g.id + ':' + f.slag]).length; return h('details', { class: 'sheet sm-gruppe', open: st0.apne && st0.apne.has(g.id), ontoggle: (e) => { st0.apne = st0.apne || new Set(); if (e.target.open) st0.apne.add(g.id); else st0.apne.delete(g.id); } }, h('summary', null, h('b', { text: g.navn }), h('span', { class: 'meta', text: `${g.l.length} forslag${n ? `, ${n} valgt` : ''}` })), g.l.map((f) => forslagsrad(g.id + ':' + f.slag, f))); })),
    h('section', null, h('h2', { text: 'Ideer til flyter' }), h('p', { class: 'small dim', text: 'En flyt er en regel i Homey: når noe skjer, gjør noe annet.' }), h('div', { class: 'sheet' }, FLYT.map(([t, k]) => { const mangler = k.filter((x) => !slag.has(x)); return h('div', { class: 'sm-rad' }, h('span', { class: 'rad-main' }, h('span', { text: t }), h('span', { class: 'meta', text: mangler.length ? 'Trenger også: ' + mangler.map((x) => SLAG[x][0].toLowerCase()).join(', ') : 'Alt den trenger, er på listen din' })), mangler.length ? null : h('span', { class: 'chip ok', text: 'Klar' })); })))];
}
SV.views.smart = () => {
  /* #smart/kveld og #smart/drom kan lagres som egne snarveier */
  st.fane = ['kveld', 'drom'].includes(ui.sub) ? ui.sub : 'naa'; document.documentElement.classList.toggle('kveld', st.fane === 'kveld');
  foelg(st.fane !== 'drom');
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Smart' })), h('div', { class: 'segment', role: 'group', 'aria-label': 'Del av siden' }, [['naa', 'Nå'], ['kveld', 'Kveld'], ['drom', 'Drømmen']].filter(([k]) => k !== 'kveld' || SV.paa('kveld')).map(([k, t]) => h('button', { type: 'button', id: 'smf_' + k, 'aria-pressed': String(st.fane === k), onclick: () => SV.go(k === 'naa' ? 'smart' : 'smart/' + k) }, t)))), ...(st.fane === 'naa' ? vNaa() : st.fane === 'kveld' ? [h('div', { class: 'kv' }, vKveld())] : vDrom())];
};
SV.forlat.smart = () => { foelg(false); document.documentElement.classList.remove('kveld'); };

/* ---------- oppsettet, bare på denne enheten ---------- */
SV.vHomey = () => {
  const paa = !er(), sta = smart.status();
  /* Eksempelhuset har ingen innlogging. En nøkkel der kunne blitt brukt av alle som åpner siden i denne nettleseren, så den tas ikke imot. */
  if (ui.demo) return h('section', { id: 'homey' }, h('h2', { text: 'Homey Pro' }), h('p', { class: 'lede small', text: 'Dette er eksempelhuset, så her vises oppdiktede enheter. Homey kobler du til når du er logget inn i ditt eget hus.' }));
  return h('section', { id: 'homey' }, h('h2', { text: 'Homey Pro' }), h('p', { class: 'lede small', text: 'Virker når du er på nettet hjemme og logget inn her. Adressen og nøkkelen lagres bare i denne nettleseren, og slettes når du logger ut.' }),
    paa ? h('div', { class: 'sheet blk' }, h('p', { role: 'status', text: sta.ok === false ? 'Koblet til, men får ikke kontakt nå. ' + sta.feil : 'Koblet til.' }), btn('Koble fra og glem nøkkelen', () => { smart.glemHomey(); toast('Nøkkelen er slettet fra denne enheten.'); SV.render(); }))
      : h('form', { class: 'sheet blk sm-homey', onsubmit: async (e) => { e.preventDefault(); if (hk.tester) return; hk.tester = true; hk.svar = null; document.activeElement.blur(); SV.render(); hk.svar = await smart.testHomey(hk.adresse, hk.nokkel); hk.tester = false; SV.render(); } },
        h('ol', { class: 'hk-steg' }, h('li', null, 'Åpne ', h('a', { href: 'https://my.homey.app', target: '_blank', rel: 'noopener noreferrer', text: 'my.homey.app' }), ' og velg «Settings» i menyen til venstre.'), h('li', { text: 'Under «General», «System Information» står IP-adressen, for eksempel 192.168.86.20. Skriv den inn her.' }),
          h('li', { text: 'Gå til «API Keys» og trykk «New API Key». Kall den Huset.' }), h('li', { text: 'Gi den lov til å se og styre enheter (Devices) og se soner (Zones). Ikke mer.' }), h('li', { text: 'Trykk «Create», kopier nøkkelen og lim den inn her. Homey viser den bare én gang.' }), h('li', { text: 'Trykk «Test forbindelsen». Spør nettleseren om lov til å nå enheter på nettet hjemme, svarer du ja.' })),
        h('label', { class: 'field' }, h('span', { text: 'IP-adressen til Homey' }), h('input', { id: 'hk_adresse', value: hk.adresse, placeholder: '192.168.1.20', inputmode: 'decimal', autocomplete: 'off', oninput: (e) => { hk.adresse = e.target.value; hk.svar = null; } })),
        h('label', { class: 'field' }, h('span', { text: 'API-nøkkel' }), h('input', { id: 'hk_nokkel', type: 'password', value: hk.nokkel, autocomplete: 'off', oninput: (e) => { hk.nokkel = e.target.value; hk.svar = null; } }), h('span', { class: 'hint', text: 'Lim den bare inn her. Send den aldri til noen.' })),
        hk.svar ? h('p', { class: hk.svar.ok ? '' : 'flag warn', role: 'status', text: hk.svar.tekst }) : null,
        h('div', { class: 'acts' }, h('button', { type: 'submit', class: 'btn', disabled: hk.tester }, hk.tester ? 'Tester …' : 'Test forbindelsen'), hk.svar && hk.svar.ok ? btn('Bruk Homey på denne enheten', () => { if (smart.brukHomey(hk.adresse, hk.nokkel)) { hk.nokkel = ''; hk.svar = null; toast('Homey er koblet til.'); } else toast('Nettleseren vil ikke lagre nøkkelen.'); SV.render(); }, 'primary') : null)));
};
