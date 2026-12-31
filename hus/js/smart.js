/* Smarthuset: én felles kilde for kartet, 3D og forslagene. Ingen avhengigheter.
   kilde() er 'eksempel' til noen selv har koblet til en Homey på denne enheten. Eksempelet er oppdiktet og skal merkes slik der det vises.
   Navnene på evnene er de samme som i Homey: onoff, dim, measure_temperature … Se hus/HOMEY.md. */

/* ---------- eksempelhuset ---------- */
/* rom og punkt er id-ene i eksempelhuset. «passer» finner samme slags rom i et annet hus, se koble(). */
const R = {
  stue: ['stue', /^stue|stue$/i], kjokken: ['kjokken', /kjøkken/i], bad: ['bad', /^bad/i], gang: ['gang', /^gang$|^entr|vindfang|^hall/i],
  vaskerom: ['vaskerom', /vaskerom/i], sov1: ['sov1', /soverom/i], kontor: ['kontor', /kontor/i], terrasse: ['terrasse', /terrasse/i], ingen: ['', null]
};
const E = (id, navn, type, rom, punkt, evner) => ({ id: 'eks-' + id, navn, type, rom, punkt, evner });
const EKSEMPEL = [
  E('stue-lys', 'Taklys stue', 'dimmer', 'stue', 'p8', { onoff: 0, dim: 0 }), E('stue-tv', 'TV-stikk', 'stikk', 'stue', 'p7', { onoff: 0, measure_power: 0 }),
  E('stue-varme', 'Varmepumpe', 'termostat', 'stue', 'p5', { onoff: 0, target_temperature: 0, measure_temperature: 0, measure_power: 0 }), E('stue-luft', 'Føler i stua', 'føler', 'stue', '', { measure_temperature: 0, measure_humidity: 0 }),
  E('stue-persienne', 'Persienne stue', 'persienne', 'stue', '', { windowcoverings_set: 0 }), E('kjokken-lys', 'Taklys kjøkken', 'lys', 'kjokken', 'p4', { onoff: 0 }),
  E('kjokken-lekkasje', 'Lekkasjevarsler benk', 'lekkasje', 'kjokken', '', { alarm_water: 0 }), E('kjokken-royk', 'Røykvarsler', 'røyk', 'kjokken', '', { alarm_smoke: 0 }),
  E('bad-varme', 'Gulvvarme bad', 'termostat', 'bad', 'p9', { onoff: 0, target_temperature: 0, measure_temperature: 0, measure_power: 0 }), E('bad-luft', 'Føler på badet', 'føler', 'bad', '', { measure_temperature: 0, measure_humidity: 0 }),
  E('gang-las', 'Lås inngangsdør', 'lås', 'gang', '', { locked: 0 }), E('gang-dor', 'Inngangsdør', 'dør', 'gang', '', { alarm_contact: 0 }), E('gang-bevegelse', 'Bevegelse i gangen', 'bevegelse', 'gang', '', { alarm_motion: 0 }),
  E('vaskerom-lekkasje', 'Lekkasjevarsler vaskerom', 'lekkasje', 'vaskerom', '', { alarm_water: 0 }), E('sov-vindu', 'Vindu soverom', 'vindu', 'sov1', '', { alarm_contact: 0 }), E('sov-varme', 'Termostat soverom', 'termostat', 'sov1', '', { onoff: 0, target_temperature: 0, measure_temperature: 0, measure_power: 0 }),
  E('kontor-lys', 'Taklys kontor', 'lys', 'kontor', 'p20', { onoff: 0 }), E('ute-lys', 'Utelys', 'lys', 'terrasse', '', { onoff: 0 }),
  E('lader', 'Elbillader', 'elbillader', 'ingen', '', { onoff: 0, measure_power: 0 }), E('maler', 'Strømmåler', 'strømmåler', 'ingen', '', { measure_power: 0, meter_power: 0 })
];
const satt = {};
let klokke = () => new Date(), steder = null;
const mellom = (t, a, b) => (a <= b ? t >= a && t < b : t >= a || t < b), rund = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
const bolge = (d, minutter, fase = 0) => Math.sin((d.getTime() / 60000 / minutter) * 2 * Math.PI + fase);
/* Hele eksempelet regnes ut fra klokka. Da er det likt i alle vinduer, og ingenting lagres. */
function eksempelVerdier(d, uten) {
  const t = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600, hjemme = mellom(t, 16, 23.2) || mellom(t, 6.5, 8), kveld = mellom(t, 16, 23.2), ut = {};
  const e = (id, v) => { ut['eks-' + id] = { ...v, ...(!uten && satt['eks-' + id] || {}) }; return ut['eks-' + id]; }, inne = 21.2 + 0.7 * Math.sin((t - 11) / 24 * 2 * Math.PI);
  const varme = (id, mal, na, watt) => { const v = e(id, { onoff: true, target_temperature: mal, measure_temperature: rund(na, 1), measure_power: 0 }); v.measure_power = v.onoff && v.target_temperature > v.measure_temperature - 0.4 ? Math.round(watt * (0.75 + 0.25 * bolge(d, 7))) : 0; return v; };
  const lys = e('stue-lys', { onoff: kveld, dim: t >= 21 ? 0.35 : 0.8 }); e('kjokken-lys', { onoff: mellom(t, 16, 19.5) || mellom(t, 6.5, 7.8) }); e('kontor-lys', { onoff: mellom(t, 19, 21.5) }); e('ute-lys', { onoff: mellom(t, 16, 7.5) });
  const tv = e('stue-tv', { onoff: true, measure_power: 0 }); tv.measure_power = tv.onoff ? (mellom(t, 19, 23) ? Math.round(118 + 14 * bolge(d, 3)) : 1) : 0;
  const v1 = varme('stue-varme', t >= 23 || t < 6 ? 19 : 22, inne, 900); e('stue-luft', { measure_temperature: rund(inne + 0.2 * bolge(d, 11), 1), measure_humidity: Math.round(38 + 3 * bolge(d, 47)) }); e('stue-persienne', { windowcoverings_set: mellom(t, 8, 17) ? 1 : 0 });
  e('kjokken-lekkasje', { alarm_water: false }); e('kjokken-royk', { alarm_smoke: false }); e('vaskerom-lekkasje', { alarm_water: false });
  const dusj = mellom(t, 6.8, 7.6), v2 = varme('bad-varme', 24, 23.6 + 0.3 * bolge(d, 23), 620); e('bad-luft', { measure_temperature: rund(23.1 + 0.3 * bolge(d, 23), 1), measure_humidity: dusj ? 74 : Math.round(46 + 4 * bolge(d, 61)) });
  const gjennom = hjemme && bolge(d, 9) > 0.93; e('gang-bevegelse', { alarm_motion: hjemme && bolge(d, 4) > 0.55 }); e('gang-dor', { alarm_contact: gjennom }); e('gang-las', { locked: !gjennom && !mellom(t, 16, 22) });
  const v3 = varme('sov-varme', 17, 17.2 + 0.3 * bolge(d, 33), 350); e('sov-vindu', { alarm_contact: mellom(t, 22, 6.5) });
  const l = e('lader', { onoff: mellom(t, 0, 5), measure_power: 0 }); l.measure_power = l.onoff ? Math.round(6900 + 120 * bolge(d, 13)) : 0;
  const pa = ['stue-lys', 'kjokken-lys', 'kontor-lys', 'ute-lys'].filter(i => ut['eks-' + i].onoff).length * 9 * (lys.dim < 0.5 ? 0.8 : 1), sum = tv.measure_power + v1.measure_power + v2.measure_power + v3.measure_power + l.measure_power + pa + 260 + (kveld && t < 18.5 ? 1400 : 0) + 40 * bolge(d, 5);
  const start = new Date(d.getFullYear(), 0, 1); e('maler', { measure_power: Math.round(sum), meter_power: rund(1.9 * (d - start) / 3600000, 1) }); return ut;
}
function eksempelEnheter() {
  const v = eksempelVerdier(klokke()), sist = klokke().toISOString();
  return EKSEMPEL.map(e => { const s = steder && steder[e.id]; return { id: e.id, navn: e.navn, type: e.type, rom: s ? s.rom : R[e.rom][0], punkt: s ? s.punkt : e.punkt, etasje: s ? s.etasje : ETASJE[e.rom] || '', evner: v[e.id], sist }; });
}
const ETASJE = { stue: '1. etasje', kjokken: '1. etasje', bad: '1. etasje', gang: '1. etasje', vaskerom: 'Kjeller / sokkel', sov1: '2. etasje', kontor: '2. etasje', terrasse: 'Ute' };

/* ---------- Homey Pro på hjemmenettet ---------- */
/* Adressen og nøkkelen ligger bare i denne nettleseren. De sendes aldri til databasen, og nøkkelen går bare til en adresse på hjemmenettet. */
const LAGER = 'hus-homey', SIST = 'hus-homey-sist', HVERT = 5000, FRIST = 6000;
/* Nøkkelen hører til den som limte den inn, og brukes bare mens den personen er logget inn. Appen sier hvem som er inne med hvem():
   id-en til den som er logget inn, eller null når ingen er det. Eksempelhuset har ingen innlogging, så der brukes nøkkelen aldri.
   Uten dette kunne hvem som helst ved denne nettleseren styrt huset fra eksempelhuset, uten å logge inn.
   styr = false er en som bare kan lese: da vises enhetene, men ingenting kan styres. */
let inne = null, kanStyre = false;
const les = k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } }, skriv = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
/* 192.168.1.20, 192-168-1-20.homey.homeylocal.com og hele adressen godtas. Alt utenfor hjemmenettet gir ''. */
export function homeyAdresse(tekst) {
  const m = /^(?:https?:\/\/)?(\d{1,3})[.-](\d{1,3})[.-](\d{1,3})[.-](\d{1,3})(?:\.homey\.homeylocal\.com)?\/?$/i.exec(String(tekst || '').trim()); if (!m) return '';
  const [a, b, c, d] = m.slice(1).map(Number); if ([a, b, c, d].some(x => x > 255) || !(a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31))) return '';
  return `https://${a}-${b}-${c}-${d}.homey.homeylocal.com`;
}
class HomeyFeil extends Error { constructor(kode, tekst) { super(tekst); this.kode = kode; } }
const TEKST = {
  adresse: 'Adressen må være en på hjemmenettet, for eksempel 192.168.1.20.', nokkel: 'Lim inn nøkkelen fra Homey.', funnet: 'Fant ikke Homey på den adressen. Er du på hjemmenettet, og er adressen riktig? Spør nettleseren om lov til å nå enheter på nettet hjemme, må du svare ja.',
  nektet: 'Homey svarer, men nettleseren får ikke lese svaret. Da kan ikke denne siden snakke rett med Homey fra denne nettleseren.', feilnokkel: 'Homey svarer, men godtar ikke nøkkelen. Lag en ny i Homey og lim den inn.', rettighet: 'Nøkkelen mangler en rettighet i Homey.', svar: 'Homey svarte med en feil. Prøv igjen om litt.'
};
const feil = k => new HomeyFeil(k, TEKST[k]);
async function hent(url, valg = {}) {
  const c = new AbortController(), ur = setTimeout(() => c.abort(), FRIST);
  try { return await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', ...valg, signal: c.signal }); } finally { clearTimeout(ur); }
}
async function kall(k, metode, sti, kropp) {
  const base = homeyAdresse(k.adresse); if (!base) throw feil('adresse'); if (!k.nokkel) throw feil('nokkel'); let r;
  try { r = await hent(base + '/api/manager/' + sti, { method: metode, headers: { Authorization: 'Bearer ' + k.nokkel, ...(kropp ? { 'Content-Type': 'application/json' } : {}) }, body: kropp ? JSON.stringify(kropp) : undefined }); } catch { throw feil(await naas(base) ? 'nektet' : 'funnet'); }
  if (r.status === 401) throw feil('feilnokkel'); if (r.status === 403) throw feil('rettighet'); if (!r.ok) throw feil('svar'); return r.status === 204 ? null : r.json().catch(() => null);
}
/* Svarer boksen i det hele tatt? Et lukket svar sier ja uten at vi får lese det. */
const naas = base => hent(base + '/api/manager/system/ping', { mode: 'no-cors' }).then(() => true, () => false);
const TYPER = { light: 'lys', socket: 'stikk', thermostat: 'termostat', heater: 'termostat', heatpump: 'termostat', airconditioning: 'termostat', lock: 'lås', evcharger: 'elbillader', windowcoverings: 'persienne', blinds: 'persienne', curtain: 'persienne', sunshade: 'persienne', shutterblinds: 'persienne' };
function typeAv(d, evner) {
  const har = k => k in evner, vindu = /vindu|window/i.test(d.name || ''), t = TYPER[d.class];
  if (t === 'lys') return har('dim') ? 'dimmer' : 'lys'; if (t) return t; if (har('alarm_water')) return 'lekkasje'; if (har('alarm_smoke')) return 'røyk'; if (har('alarm_contact')) return vindu ? 'vindu' : 'dør'; if (har('alarm_motion')) return 'bevegelse'; if (har('locked')) return 'lås'; if (har('windowcoverings_set')) return 'persienne'; if (har('target_temperature')) return 'termostat'; if (har('meter_power') && !har('onoff')) return 'strømmåler'; if (har('onoff')) return har('dim') ? 'dimmer' : 'stikk'; return 'føler';
}
function fraHomey(liste, soner) {
  return Object.values(liste || {}).filter(d => d && d.id).map(d => {
    const evner = {}; let sist = ''; for (const [k, c] of Object.entries(d.capabilitiesObj || {})) { if (!c || c.value == null) continue; evner[k] = c.value; if (String(c.lastUpdated || '') > sist) sist = String(c.lastUpdated); }
    return { id: d.id, navn: d.name || 'Uten navn', type: typeAv(d, evner), sone: ((soner || {})[d.zone] || {}).name || '', rom: '', punkt: '', etasje: '', evner, sist, borte: d.available === false };
  });
}
let homeyListe = null, tilstand = { ok: null, feil: '', kode: '', tid: 0 };
const nokkelen = () => { const k = inne ? les(LAGER) : null; return k && k.paa && k.bruker === inne ? k : null; };
async function hentHomey() {
  const k = nokkelen(); if (!k) return;
  try { const [d, z] = await Promise.all([kall(k, 'GET', 'devices/device'), kall(k, 'GET', 'zones/zone').catch(() => ({}))]); const naa = nokkelen(); if (!naa || naa.adresse !== k.adresse) return; const foer = homeyListe; homeyListe = fraHomey(d, z); tilstand = { ok: true, feil: '', kode: '', tid: Date.now() }; skriv(SIST, { tid: tilstand.tid, enheter: homeyListe, bruker: k.bruker }); meld(foer, homeyListe); } catch (e) { tilstand = { ...tilstand, ok: false, feil: e.message, kode: e.kode || 'svar' }; }
  for (const f of statusLyttere) f(status());
}
/* Homey vet ikke om rommene våre. En kobling som er lagt inn i husdataene (homey: '<id>') vinner, ellers brukes navnet på sonen. */
let husdata = null; const likt = s => String(s || '').trim().toLowerCase();
function kobletTil(id) {
  const rom = husdata.rom || {}, pkt = husdata.punkter || {}, p = Object.keys(pkt).find(i => pkt[i].homey === id), r = p ? pkt[p].romId : Object.keys(rom).find(i => [].concat(rom[i].homey || []).includes(id));
  return p || r ? { punkt: p || '', rom: r || '', etasje: (rom[r] || {}).etasje || '' } : null;
}
function medSted(l) {
  if (!husdata) return l; const rom = husdata.rom || {};
  return l.map(e => { const fast = kobletTil(e.id); if (fast) return { ...e, ...fast }; const r = Object.keys(rom).find(i => e.sone && likt(rom[i].navn) === likt(e.sone)); return { ...e, punkt: '', rom: r || '', etasje: r && rom[r] ? rom[r].etasje || '' : '' }; });
}

/* ---------- det de andre bruker ---------- */
/* 'eksempel' eller 'homey'. Er kilden eksempel, skal det stå der tallene vises. */
export function kilde() { return nokkelen() ? 'homey' : 'eksempel'; }
/* Alle enhetene slik de er nå. Listen er en kopi og kan endres fritt. */
export function enheter() {
  if (kilde() === 'eksempel') return eksempelEnheter();
  if (!homeyListe) { const g = les(SIST), s = g && g.bruker === inne ? g : null; homeyListe = s && Array.isArray(s.enheter) ? s.enheter : []; if (s && !tilstand.tid) tilstand.tid = s.tid || 0; }
  return medSted(homeyListe).map(e => ({ ...e, evner: { ...e.evner } }));
}
/* Strømmen i dag, time for time: [{ time, kwh, hel }], siste er timen vi er i. null når kilden ikke har historikk: Homey gir oss bare det som er nå. */
let dagen = null;
export function forbruk() {
  if (kilde() !== 'eksempel') return null; const naa = klokke(), STEG = 5, n = Math.floor((naa.getHours() * 60 + naa.getMinutes()) / STEG), nr = naa.toDateString() + n; if (dagen && dagen.nr === nr) return dagen.l.map(x => ({ ...x }));
  const l = []; for (let i = 0; i <= n; i++) { const t = Math.floor(i * STEG / 60); if (!l[t]) l[t] = { time: t, kwh: 0, hel: t < naa.getHours() }; if (i < n) l[t].kwh += eksempelVerdier(new Date(naa.getFullYear(), naa.getMonth(), naa.getDate(), 0, i * STEG), true)['eks-maler'].measure_power * STEG / 60000; }
  for (const x of l) x.kwh = rund(x.kwh, 2); dagen = { nr, l }; return l.map(x => ({ ...x }));
}
const lyttere = new Set(), statusLyttere = new Set(); let ur = 0, forrige = null;
function meld(foer, etter) {
  const g = new Map((foer || []).map(e => [e.id, JSON.stringify(e.evner)])), l = etter.filter(e => g.get(e.id) !== JSON.stringify(e.evner)); if (!l.length) return;
  const ut = new Map(enheter().map(e => [e.id, e])); for (const e of l) for (const f of [...lyttere]) try { f(ut.get(e.id)); } catch (x) { console.error(x); }
}
function slag() { if (kilde() === 'homey') { hentHomey(); return; } const naa = eksempelEnheter(); meld(forrige, naa); forrige = naa; }
/* Går bare når noen lytter og siden er synlig */
function drift() {
  const paa = lyttere.size > 0 && (typeof document === 'undefined' || !document.hidden);
  if (paa && !ur) { if (kilde() === 'homey') hentHomey(); else forrige = eksempelEnheter(); ur = setInterval(slag, HVERT); if (ur.unref) ur.unref(); } else if (!paa && ur) { clearInterval(ur); ur = 0; }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', drift);
const omstart = () => { clearInterval(ur); ur = 0; forrige = null; drift(); };
/* fn(enhet) hver gang en enhet endrer seg. Svaret er en funksjon som slutter å lytte. */
export function lytt(fn) { const f = e => fn(e); lyttere.add(f); drift(); return () => { lyttere.delete(f); drift(); }; }
const KAN_SETTES = { onoff: 'boolean', locked: 'boolean', dim: 'number', target_temperature: 'number', windowcoverings_set: 'number' };
export const kanSettes = evne => evne in KAN_SETTES;
/* Slår av eller på, demper, stiller varmen. Eksempelet endres bare i minnet. Avvises med en feil som kan vises til brukeren. */
export async function sett(id, evne, verdi) {
  const e = enheter().find(x => x.id === id); if (!e || !(evne in e.evner) || typeof verdi !== KAN_SETTES[evne] || Number.isNaN(verdi)) throw new HomeyFeil('verdi', 'Dette kan ikke styres herfra.');
  if (evne === 'dim' || evne === 'windowcoverings_set') verdi = Math.max(0, Math.min(1, verdi)); if (evne === 'target_temperature') verdi = Math.max(5, Math.min(30, verdi));
  if (kilde() === 'eksempel') { const foer = eksempelEnheter(); satt[id] = { ...(satt[id] || {}), [evne]: verdi }; if (evne === 'dim' && 'onoff' in e.evner) satt[id].onoff = verdi > 0; forrige = eksempelEnheter(); meld(foer, forrige); return; }
  if (!kanStyre) throw new HomeyFeil('lese', 'Du kan bare se her.');
  await kall(nokkelen(), 'PUT', `devices/device/${encodeURIComponent(id)}/capability/${encodeURIComponent(evne)}`, { value: verdi });
  const foer = homeyListe; homeyListe = homeyListe.map(x => (x.id === id ? { ...x, evner: { ...x.evner, [evne]: verdi } } : x)); meld(foer, homeyListe);
}
/* Gi modulen husdataene ({ rom, punkter }), så enhetene havner i riktige rom også i et annet hus enn eksempelhuset. */
export function koble(S) {
  husdata = S || null; steder = null; const rom = (S || {}).rom, pkt = (S || {}).punkter || {}; if (!rom) return; steder = {};
  for (const e of EKSEMPEL) { const fast = kobletTil(e.id); if (fast) { steder[e.id] = fast; continue; } const [id, re] = R[e.rom], r = rom[id] ? id : (re && Object.keys(rom).sort().find(i => re.test(rom[i].navn || ''))) || ''; steder[e.id] = { rom: r, punkt: r && pkt[e.punkt] && pkt[e.punkt].romId === r ? e.punkt : '', etasje: r ? rom[r].etasje || '' : '' }; }
}

/* ---------- oppsett av Homey, bare fra Innstillinger på egen enhet ---------- */
export const status = () => ({ kilde: kilde(), ...tilstand });
export function lyttStatus(fn) { statusLyttere.add(fn); return () => statusLyttere.delete(fn); }
/* Prøver hvert ledd og sier hvilket som sviktet: { ok, kode, tekst, antall } */
export async function testHomey(adresse, nokkel) {
  try { const l = await kall({ adresse, nokkel: String(nokkel || '').trim() }, 'GET', 'devices/device'); const n = Object.keys(l || {}).length; return { ok: true, kode: 'ok', tekst: `Fant Homey og ${n} ${n === 1 ? 'enhet' : 'enheter'}.`, antall: n }; } catch (e) { return { ok: false, kode: e.kode || 'svar', tekst: e.kode ? e.message : TEKST.svar, antall: 0 }; }
}
/* Appen sier hvem som bruker den nå. Bytter det, begynner modulen på nytt med nøkkelen til den som er inne, eller med eksempelet. */
export function hvem(id, styr = true) {
  const ny = id ? String(id) : null, byttet = ny !== inne; inne = ny; kanStyre = !!ny && !!styr;
  /* en nøkkel fra før den ble knyttet til en bruker, går til den første som logger inn og kan endre i huset */
  const k = les(LAGER), arvet = !!(k && k.paa && !k.bruker && kanStyre); if (arvet) skriv(LAGER, { ...k, bruker: inne });
  if (!byttet && !arvet) return;
  homeyListe = null; tilstand = { ok: null, feil: '', kode: '', tid: 0 }; omstart();
}
/* Slås bare på av den som eier Homey, etter en vellykket prøve. Svaret er false når nettleseren ikke vil lagre, eller ingen er logget inn. */
export function brukHomey(adresse, nokkel) { const a = homeyAdresse(adresse); if (!a || !nokkel || !inne) return false; const ok = skriv(LAGER, { adresse: a, nokkel: String(nokkel).trim(), paa: true, bruker: inne }); homeyListe = null; omstart(); return ok; }
export function glemHomey() { skriv(LAGER, null); skriv(SIST, null); homeyListe = null; tilstand = { ok: null, feil: '', kode: '', tid: 0 }; omstart(); }
/* Bare for testene */
export const _test = { klokke: f => { klokke = f || (() => new Date()); }, fraHomey, slag };
