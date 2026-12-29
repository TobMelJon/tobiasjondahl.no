/* Sikringsrunden (#kurser/runde): slå av én kurs, gå rundt og trykk på det som døde. Svarene ligger på enheten til kursen er ferdig,
   så runden tåler at telefonen låses, at appen lukkes og at nettet dør. De leses på nytt før hver endring, så to faner ikke skriver over hverandre. */
import { sakene, elsaker, gjelder, skalAv, avvist, sakMerke, utenLast, kjenneruten } from './kurssak.js';
const SV = window.SV, { S, ui, h, btn, toast, liste, clone, write, nyId, today } = SV;
const NOKKEL = () => 'hus.runde' + (ui.demo ? '.demo' : ''), st = { ny: '', nye: new Set(), apne: {}, flytt: new Set(), hele: new Set(), saker: new Set(), likevel: '', vist: '' };
const EL = ['Stikkontakt', 'Lys', 'Bryter', 'Varme', 'Apparat'], KLAR = 12 * 3600e3;
let minne = '{}';
const les = () => { let t = minne; try { t = localStorage.getItem(NOKKEL()) || '{}'; } catch { /* privat vindu: da varer runden til siden lukkes */ } try { return { svar: {}, lagret: {}, ...JSON.parse(t) }; } catch { return { svar: {}, lagret: {} }; } };
const endre = (fn) => { const r = les(); fn(r); minne = JSON.stringify(r); try { localStorage.setItem(NOKKEL(), minne); } catch { /* se les() */ } };
addEventListener('storage', (e) => { if (e.key === NOKKEL() && ui.view === 'kurser') SV.scheduleRender(); });

const testet = (k) => k.status === 'bekreftet', montert = (skapId) => SV.kurserI(skapId).filter((k) => k.status !== 'planlagt'), kurser = (skapId) => montert(skapId).filter((k) => !utenLast(k));
const skapene = () => SV.skapSortert().map((x) => ({ x, l: kurser(x.id), u: montert(x.id).filter(utenLast) })).filter((x) => x.l.length || x.u.length), alle = () => skapene().flatMap((x) => x.l);
const punkter = () => liste('punkter').filter((p) => SV.erEl(p.type));
/* Svarene til en ferdig kurs gjelder igjen bare hvis lagringen er angret */
const svarFor = (kid, r = les()) => (r.lagret[kid] && testet(S.kurser[kid] || {}) ? {} : r.svar[kid] || {});
const begynt = (kid, r) => Object.keys(svarFor(kid, r)).some((id) => S.punkter[id]);
const vei = (kid, mer = '') => 'kurser/runde' + (kid ? '/' + encodeURIComponent(kid) + mer : ''), til = (kid, mer) => { st.ny = ''; SV.go(vei(kid, mer)); };
/* En kurs med en åpen sak foreslås aldri. Kan en sak gjelde den, kommer den sist. */
const neste = (skapId) => { const r = les(), l = (skapId ? kurser(skapId) : alle()).filter((k) => !testet(k)).map((k) => ({ k, s: sakene(k) })).filter((x) => !x.s.sikre.length).sort((a, b) => !!a.s.mulige.length - !!b.s.mulige.length).map((x) => x.k); return l.find((k) => begynt(k.id, r)) || l[0] || null; };
const apneSak = SV.apneSak;
/* Neste steg kan være en hel plan. To linjer holder til å kjenne den igjen. */
const steg = (x) => { const n = String(x.nesteSteg || '').trim(); if (!n) return null; const lang = n.length > 80 || n.includes('\n'), hel = st.hele.has(x.id);
  return h('div', { class: 'runde-steg' + (lang && !hel ? ' kort' : '') }, h('p', { class: 'small' }, h('b', { text: 'Neste steg: ' }), n), lang ? h('button', { type: 'button', class: 'btn ghost mini', 'aria-expanded': String(hel), onclick: () => { if (hel) st.hele.delete(x.id); else st.hele.add(x.id); SV.render(); } }, hel ? 'Vis mindre' : 'Vis alt') : null); };
const gjelderIkke = (x, k, ja = true) => { const d = clone(S.saker[x.id]), l = [].concat(d.ikkeKurs || []).filter((y) => y !== k.id); if (ja) l.push(k.id); if (l.length) d.ikkeKurs = l; else delete d.ikkeKurs; const g = write('saker', x.id, d); SV.render(); if (g) toast(ja ? `Saken gjelder ikke ${liten(k)}.` : `Saken kan gjelde ${liten(k)} igjen.`, g); };
const saksrad = (x, under, k) => h('li', null, h('button', { type: 'button', class: 'runde-sak', onclick: () => apneSak(x.id) }, h('b', { text: x.tittel || 'Uten tittel' }), h('span', { class: 'meta', text: under })), steg(x), k && x.kursId !== k.id ? btn('Saken gjelder ikke denne kursen', () => gjelderIkke(x, k), 'mini') : null);
const saksboks = (k) => { const { sikre, mulige, av } = sakene(k), nei = avvist(k), del = (l, t, m, cls) => (l.length ? h('section', { class: 'runde-stopp ' + cls }, h('h2', { text: t }), h('p', { class: 'small', text: m }), h('ul', null, l.map((x) => saksrad(x, `Sak, ${x.alvor || 'lav'}`, k)))) : null);
  return [del(sikre, av ? `La ${liten(k)} stå av` : sikre.length === 1 ? 'Åpen sak på denne kursen' : 'Åpne saker på denne kursen', av ? 'Saken sier at kursen skal stå av. Er den på nå, så slå den av.' : 'Står den av, la den stå av til saken er avklart.', 'crit'), del(mulige, 'Kan gjelde denne kursen', 'Saken er i et rom kursen går til, eller nevner det samme. Se på den før du slår av eller på.', 'mulig'),
    nei.length ? h('p', { class: 'small dim runde-nei' }, 'Sagt å ikke gjelde denne kursen: ', nei.map((x) => h('span', null, x.tittel || 'Uten tittel', ' ', btn('Ta den med igjen', () => gjelderIkke(x, k, false), 'mini ghost')))) : null]; };
/* Alle åpne el-saker, en linje på hver, også dem som ikke er knyttet til noen kurs */
const alleSaker = () => { const l = elsaker(), ks = SV.skapSortert().flatMap((x) => montert(x.id)); if (!l.length) return null;
  return h('section', { class: 'runde-stopp crit runde-saker' }, h('h2', { text: l.length === 1 ? 'Åpen sak på el' : `${l.length} åpne saker på el` }), l.map((x) => { const s = ks.filter((k) => gjelder(x, k) === 'sikker'), m = ks.filter((k) => gjelder(x, k) === 'mulig'), av = skalAv(x), hvem = (q) => SV.stor(q.map(liten).join(', '));
    return h('details', { open: st.saker.has(x.id), ontoggle: (e) => { if (e.target.open) st.saker.add(x.id); else st.saker.delete(x.id); } }, h('summary', null, h('span', { class: 'rad-main' }, h('b', { text: x.tittel || 'Uten tittel' }), h('span', { class: 'meta' + (av ? ' flag crit' : ''), text: s.length ? hvem(s) + (av ? ' skal stå av' : '') : m.length ? (av ? `Kan være ${m.map(liten).join(', ')}. Skal stå av` : 'Kan gjelde ' + m.map(liten).join(', ')) : `${av ? 'Noe skal stå av. ' : ''}Ikke knyttet til en kurs, les den først` }))), steg(x), btn('Åpne saken', () => apneSak(x.id), 'mini')); })); };
/* En kurs som skal stå av, er verken testet eller igjen å teste */
const tell = (l) => { const r = l.filter((k) => !sakene(k).av), av = l.length - r.length, n = teller(r); return { n, av: r.length, alt: n === r.length, tekst: [r.length ? `${n} av ${r.length} testet` : '', av ? `${av} skal stå av` : ''].filter(Boolean).join(', ') }; };
const liten = (k) => { const t = SV.kursKort(k); return t.startsWith('Kurs ') ? 'k' + t.slice(1) : t; }, navn = (p) => p.navn || p.type || 'Uten navn', romnavn = (p) => (S.rom[p.romId] || {}).navn || 'Uten rom';
const sett = (kid, pid, v) => endre((r) => { if (r.lagret[kid] && testet(S.kurser[kid] || {})) r.svar[kid] = {}; delete r.lagret[kid]; const o = r.svar[kid] = r.svar[kid] || {}; if (v) o[pid] = v; else delete o[pid]; });

/* Hva som skjer med hvert punkt når kursen er ferdig. Vises før noe endres. */
function utfall(kid) {
  const k = S.kurser[kid], sv = svarFor(kid), u = { ok: [], nye: [], feil: [], bort: [], ikke: [], skap: new Map() };
  for (const p of punkter().sort(SV.navnSort)) {
    const v = sv[p.id], her = p.kursId === kid, a = !her && S.kurser[p.kursId];
    if (v === 'dod') { if (her) u.ok.push(p); else if (a && a.skapId !== k.skapId) { if (!u.skap.has(a.skapId)) u.skap.set(a.skapId, []); u.skap.get(a.skapId).push(p); } else (a ? u.feil : u.nye).push(p); } else if (her) (v ? u.bort : u.ikke).push(p);
  }
  return u;
}
const avtrykk = (u) => JSON.stringify([u.ok, u.nye, u.feil, u.bort, u.ikke, ...u.skap.values()].map((l) => l.map((p) => [p.id, p.kursId])));
function ferdig(kid) {
  const u = utfall(kid); if (avtrykk(u) !== st.vist) { SV.render(); toast('Noe ble endret et annet sted. Se over en gang til.'); return; }
  const k = S.kurser[kid], dag = today(), rad = (p) => { const d = clone(S.punkter[p.id]); delete d.testet; return d; };
  const g = write('kurser', kid, { ...clone(k), status: 'bekreftet', testet: dag }); if (!g) return;
  for (const p of [...u.ok, ...u.nye, ...u.feil, ...[...u.skap].flatMap(([id, l]) => (st.flytt.has(id) ? l : []))]) write('punkter', p.id, { ...rad(p), kursId: kid, bekreftet: true, testet: dag });
  for (const p of u.bort) write('punkter', p.id, { ...rad(p), kursId: '', bekreftet: false });
  endre((r) => { r.lagret[kid] = dag; r.paa = kid; }); st.flytt.clear(); til(''); toast(`${SV.kursKort(k)} er testet.`, g);
}

/* ---------- før du begynner ---------- */
const finnes = (re) => [...liste('nett').filter((n) => re.test(n.type + ' ' + n.navn)), ...liste('punkter').filter((p) => re.test(p.navn || ''))].map((x) => `${x.navn || x.type}${S.rom[x.romId] ? ' (' + romnavn(x) + ')' : ''}`).slice(0, 5).join(', ');
function forst() {
  const pc = finnes(/\b(pc|server|nas|homey)\b/i), kald = finnes(/kjøl|frys/i), p = (t, m, l) => h('li', null, h('b', { text: t }), h('span', { text: m }), l ? h('span', { class: 'meta', text: 'Lagt inn: ' + l + '.' }) : null);
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Før du begynner' }), h('p', { class: 'lede', text: 'Du slår av én sikring om gangen og ser hva som dør.' }))), alleSaker(),
    h('ul', { class: 'sheet runde-for' }, p('Slå av PC og server på vanlig måte', 'De kan ta skade av at strømmen bare blir borte.', pc), p('Kjøl og frys skal ikke stå av lenge', 'Hold dørene igjen, ta den kursen raskt, og sjekk at de går etterpå.', kald), p('Si fra til dem som er i huset', 'Lys, varme og nett kan bli borte uten varsel.'), p('Ta med lys', 'Nettet kan også dø. Runden er lagret på telefonen og fortsetter uten nett.')),
    h('p', { class: 'runde-stopp' }, h('b', { text: 'Bare av og på med sikringer i ditt eget skap. ' }), 'Alt bak dekselet og alt fast anlegg er for elektriker. Et punkt som er dødt her, er ikke trygt å åpne. Går en sikring ikke på igjen, la den stå av og ring elektriker.'),
    h('div', { class: 'kart-bunn' }, h('a', { class: 'btn', href: '#kurser' }, 'Ikke nå'), btn('Jeg er klar', () => { endre((r) => { r.klar = Date.now(); }); SV.render(); window.scrollTo(0, 0); }, 'primary'))];
}

/* ---------- skapene ---------- */
const teller = (l) => l.filter(testet).length;
function oversikt() {
  const r = les(), sk = skapene(), l = alle(), paa = S.kurser[r.paa] && { ...S.kurser[r.paa], id: r.paa };
  if (!skapene().length) return [h('div', { class: 'vhead' }, h('h1', { text: 'Sikringsrunden' })), h('div', { class: 'empty' }, h('h2', { text: 'Ingen kurser å teste ennå' }), h('p', { text: 'Legg inn skapet og kursene slik de står i skapdøra.' }), h('a', { class: 'btn primary', href: '#kurser' }, 'Til kursene'))];
  const n = paa ? neste(paa.skapId) || neste() : null, ferdig0 = () => endre((x) => { delete x.paa; }), sak = paa ? sakene(paa) : null, videre = (t) => btn(n ? `${t}. Test ${liten(n)}` : t, () => { ferdig0(); if (n) til(n.id); else SV.render(); }, 'primary'), pause = (t) => (n ? btn(t + '. Ta pause', () => { ferdig0(); SV.render(); }) : null);
  /* Med en åpen sak på kursen skal den ikke slås på herfra */
  const paaKort = !paa ? null : sak.sikre.length ? h('section', { class: 'sheet runde-paa sak', role: 'status' }, h('h2', { text: `La ${liten(paa)} stå av` }), h('p', { text: sak.av ? 'Saken sier at den skal stå av. Den slås ikke på før saken er løst.' : 'Det er en åpen sak på den. Den bør stå av til saken er avklart.' }), h('ul', null, sak.sikre.map((x) => saksrad(x, `Sak, ${x.alvor || 'lav'}`, paa))), h('div', { class: 'acts' }, videre('Den står av'), btn('Åpne saken', () => apneSak(sak.sikre[0].id)), pause('Den står av')))
    : sak.mulige.length ? h('section', { class: 'sheet runde-paa sak', role: 'status' }, h('h2', { text: `Se på saken før du slår på ${liten(paa)}` }), h('ul', null, sak.mulige.map((x) => saksrad(x, 'Kan gjelde denne kursen', paa))), h('div', { class: 'acts' }, btn('Åpne saken', () => apneSak(sak.mulige[0].id), 'primary'), btn('Den står av', () => { ferdig0(); SV.render(); })))
      : h('section', { class: 'sheet runde-paa', role: 'status' }, h('h2', { text: `Slå på ${liten(paa)} igjen` }), h('p', { text: 'Sjekk at kjøl, frys og varme går som før.' }), h('div', { class: 'acts' }, videre('Den er på'), pause('Den er på')));
  const merke = (k) => (begynt(k.id, r) ? [' accent', 'Påbegynt'] : testet(k) ? [' ok', 'Testet'] : ['', 'Ikke testet']);
  const start = (k) => btn((begynt(k.id, r) ? 'Fortsett med ' : 'Test ') + liten(k), () => til(k.id), paa ? '' : 'primary');
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Sikringsrunden' }), h('p', { class: 'lede', text: tell(l).tekst })), h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#kurser' }, 'Til skapet'))), SV.fremdrift(tell(l).n, tell(l).av),
    paaKort,
    alleSaker(),
    sk.map(({ x, l: ks, u }) => { const f = neste(x.id); return h('section', { class: 'sheet' }, h('header', { class: 'sheet-head' }, h('div', { class: 'grow' }, h('h2', { text: x.navn || 'Skap uten navn' }), h('p', { class: 'meta', text: !ks.length ? 'Ingen kurser å teste' : tell(ks).tekst === `${ks.length} av ${ks.length} testet` ? 'Alle kursene er testet' : tell(ks).tekst + (f || tell(ks).alt ? '' : '. Resten har åpne saker') })), f ? start(f) : null),
      [...ks, ...u].map((k) => h('button', { type: 'button', class: 'rad kursrad', id: 'runde_' + k.id, onclick: () => til(k.id) }, h('i', { class: 'merke', style: `background:${SV.kursFarge(k.id)}`, text: SV.kursNr(k) }), h('span', { class: 'rad-main' }, h('b', { text: k.navn || 'Uten navn' }), testet(k) && k.testet ? h('span', { class: 'meta', text: SV.fmtDato(k.testet) }) : null), h('span', { class: 'runde-merker' }, SV.runde.merke(k), h('span', { class: 'chip' + (u.includes(k) ? '' : merke(k)[0]), text: u.includes(k) ? 'Ikke med' : merke(k)[1] }))))); })];
}

/* ---------- én kurs ---------- */
const TEKST = { dod: 'Død', virker: 'Virker ennå' };
function bryter(p, kid, v) {
  const a = S.kurser[p.kursId], fra = p.kursId === kid ? 'Skal være på denne' : a ? 'Står på ' + liten(a) : p.type || 'Punkt';
  return h('button', { type: 'button', class: 'pt-toggle', id: 'rp_' + p.id, 'data-v': v || null, onclick: () => { st.apne[kid + '/' + (S.rom[p.romId] ? p.romId : '')] = true; sett(kid, p.id, v === 'dod' ? 'virker' : v ? '' : 'dod'); SV.render(); } }, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: navn(p) }), h('small', { text: v ? TEKST[v] : fra })));
}
/* Vanlige navn etter hva slags rom det er. Forslagene er bare knapper. Ingenting legges inn før noen trykker. */
const A = 'Apparat', S1 = 'Stikkontakt', V = 'Varme', L = 'Lys', VANLIGE = [
  [/kjøkken/i, [['Taklys', L], ['Benkestikk', S1], ['Kjøleskap', A], ['Fryser', A], ['Oppvaskmaskin', A], ['Ventilator', A], ['Komfyr', A], ['Lys under skap', L]]],
  [/bad|dusj|\bwc\b|toalett/i, [['Taklys', L], ['Gulvvarme', V], ['Speillys', L], ['Vifte', A], ['Stikk ved speilet', S1], ['Vaskemaskin', A]]],
  [/vask/i, [['Taklys', L], ['Vaskemaskin', A], ['Tørketrommel', A], ['Gulvvarme', V], ['Varmtvannsbereder', A], ['Stikkontakt', S1]]],
  [/stue|tv/i, [['Taklys', L], ['TV', A], ['Stikk ved TV', S1], ['Vegglys', L], ['Panelovn', V], ['Varmepumpe', V]]],
  [/sov|gjest|barne/i, [['Taklys', L], ['Stikk ved senga', S1], ['Vegglys', L], ['Panelovn', V]]],
  [/kontor|arbeid/i, [['Taklys', L], ['Stikk ved pulten', S1], ['PC', A], ['Panelovn', V]]],
  [/gang|entr|trapp|hall/i, [['Taklys', L], ['Stikkontakt', S1], ['Gulvvarme', V], ['Utelys', L]]],
  [/garasje|carport|uthus/i, [['Taklys', L], ['Stikkontakt', S1], ['Portåpner', A], ['Elbillader', A], ['Utelys', L]]],
  [/terrasse|veranda|balkong|hage|ute/i, [['Utelys', L], ['Utestikk', S1], ['Varmelampe', V]]],
  [/bod|loft|kjeller|teknisk/i, [['Taklys', L], ['Stikkontakt', S1], ['Fryser', A], ['Varmtvannsbereder', A]]]
], ELLERS = [['Taklys', L], ['Stikkontakt', S1], ['Panelovn', V]];
function vanlige(r, l) {
  const lav = (v) => String(v || '').toLowerCase(), har = new Set(l.map((p) => lav(p.navn))), sist = (les().sist || {})[r.id], f = (VANLIGE.find(([re]) => re.test(r.navn || '')) || [0, ELLERS])[1].filter(([n]) => !har.has(lav(n)));
  /* det samme som sist i rommet kommer først */
  return [...(sist && EL.includes(sist) ? [[sist, sist]] : []), ...f.filter(([n]) => n !== sist)].slice(0, 9);
}
function rommet(r, l, kid, sv, apent) {
  const id = r ? r.id : '', dode = l.filter((p) => sv[p.id] === 'dod').length, n = r ? r.navn || 'Rom uten navn' : 'Uten rom', plass = l.filter((p) => st.nye.has(p.id) && !p.pos && SV.hvor.kanSettes(p.romId));
  const legg = (nv, t = nv) => { const tatt = new Set(liste('punkter').filter((p) => p.romId === id).map((p) => p.navn)), ny = nyId(); let nn = nv; for (let j = 2; tatt.has(nn); j++) nn = `${nv} ${j}`; if (!write('punkter', ny, { navn: nn, romId: id, type: t, notat: '', kursId: '', bekreftet: false, watt: null })) return; st.nye.add(ny); st.ny = ''; endre((x) => { x.sist = { ...x.sist, [id]: t }; }); sett(kid, ny, 'dod'); SV.render(); };
  const nytt = r && (st.ny === id || (!l.length && st.ny !== '-' + id)), forslag = nytt ? vanlige(r, l) : [];
  return h('div', { class: 'kart-rom' }, h('button', { type: 'button', class: 'runde-rom', id: 'rr_' + id, 'aria-expanded': String(apent), onclick: () => { st.apne[kid + '/' + id] = !apent; SV.render(); } }, h('h3', { text: n }), h('span', { class: 'meta', text: dode ? `${dode} ${dode === 1 ? 'død' : 'døde'}` : l.length ? `${l.length} ${l.length === 1 ? 'punkt' : 'punkter'}` : 'Ingen punkter' })),
    apent ? [h('div', { class: 'toggles' }, l.map((p) => bryter(p, kid, sv[p.id])), r && !nytt ? h('button', { type: 'button', class: 'pt-add', id: 'rn_' + id, onclick: () => { st.ny = id; SV.render(); } }, '+ Noe annet døde her') : null),
      nytt ? h('div', { class: 'runde-ny', role: 'group', 'aria-label': 'Hva døde i ' + n }, h('p', { class: 'small dim', text: 'Hva døde her?' }), forslag.map(([nv, t]) => btn(nv, () => legg(nv, t))), EL.filter((t) => !forslag.some(([nv]) => nv === t)).map((t) => btn(t, () => legg(t), 'ghost')), l.length ? btn('Avbryt', () => { st.ny = ''; SV.render(); }, 'ghost') : null) : null,
      plass.map((p) => h('p', { class: 'small dim runde-plass' }, `${navn(p)} er lagt inn. `, btn('Sett den på kartet', () => SV.hvor.flytt(p.id), 'mini ghost')))] : null);
}
function utenfor(k) {
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: SV.kursTittel(k) }))), h('section', { class: 'runde-stopp mulig' }, h('h2', { text: 'Ikke med i runden' }), h('p', { text: utenLast(k) })), saksboks(k),
    h('div', { class: 'acts' }, h('a', { class: 'btn primary', href: '#kurser/runde' }, 'Til runden'), btn('Ta den med likevel', () => { const g = write('kurser', k.id, { ...clone(S.kurser[k.id]), iRunden: true }); SV.render(); if (g) toast(`${SV.kursKort(k)} er med i runden.`, g); }))];
}
function kurs(kid) {
  const k = { ...S.kurser[kid], id: kid }, sv = svarFor(kid), l = punkter(), rom = SV.romSortert(), har = (r) => l.some((p) => p.romId === r.id && p.kursId === kid), forst2 = rom.filter(har), resten = rom.filter((r) => !har(r));
  const i = (id) => l.filter((p) => (S.rom[p.romId] ? p.romId : '') === id).sort((a, b) => (b.kursId === kid) - (a.kursId === kid) || SV.navnSort(a, b)), apent = (id, p) => { const v = st.apne[kid + '/' + id]; return v == null ? rom.length <= 4 || p.some((x) => x.kursId === kid || sv[x.id]) : v; };
  const vis = (r) => { const p = i(r.id); return rommet(r, p, kid, sv, apent(r.id, p)); }, lose = i(''), dode = l.filter((p) => sv[p.id] === 'dod').length, kald = l.filter((p) => p.kursId === kid && /kjøl|frys/i.test(p.navn || ''));
  /* Rom uten punkter samles nederst. Et rom blir liggende der til siden åpnes på nytt, så det ikke flytter seg under fingeren. */
  const tomt = (r) => i(r.id).every((p) => st.nye.has(p.id)), samle = resten.filter(tomt).length > 3 && resten.some((r) => !tomt(r)) || (forst2.length && resten.filter(tomt).length > 3), tomme = samle ? [...forst2, ...resten].filter(tomt) : [], fylte = resten.filter((r) => !tomme.includes(r)), helt = tomme.filter((r) => !i(r.id).length).length, dodeT = tomme.reduce((m, r) => m + i(r.id).filter((p) => sv[p.id] === 'dod').length, 0);
  const etasjer = (rs) => SV.grupperEtasje(rs).map(([et, x]) => h('section', null, h('h2', { class: 'etasje', text: et }), x.map(vis)));
  const av = sakene(k).av, likevel = st.likevel === kid || Object.keys(sv).length > 0;
  return [h('section', { class: 'kart-top' }, h('p', { class: 'eyebrow', text: [(S.skap[k.skapId] || {}).navn || 'Sikringsskap', tell(alle()).tekst].join(' · ') }), h('h1', { text: av ? `La ${liten(k)} stå av` : 'Slå av ' + liten(k) }), h('p', { class: 'runde-navn', text: [SV.kursKort(k) === k.navn ? '' : k.navn, SV.sikringTekst(k)].filter(Boolean).join(', ') }),
    av ? [h('p', { class: 'small dim', text: `Testet${k.testet ? ' ' + SV.fmtDato(k.testet) : ''}.`, hidden: !testet(k) })] : [h('p', { class: 'lede', text: 'Gå rundt og trykk på det som ble mørkt eller sluttet å virke. Ett trykk er død, ett til er virker ennå. Er du usikker, la det stå.' }), testet(k) ? h('p', { class: 'small dim', text: `Testet${k.testet ? ' ' + SV.fmtDato(k.testet) : ''}. Du kan teste den på nytt.` }) : null, kald.length ? h('p', { class: 'flag warn', text: `${kald.map(navn).join(' og ')} står på denne. Ta den raskt.` }) : null, k.iRunden && kjenneruten(k) ? h('p', { class: 'small dim' }, 'Tatt med i runden for hånd. ', btn('Ta den ut', () => { const d = clone(S.kurser[kid]); delete d.iRunden; write('kurser', kid, d); SV.render(); }, 'mini ghost')) : null]),
    saksboks(k), av ? likevel ? h('p', { class: 'dim', text: 'Kursen er av nå, så gå rundt og trykk på det som ikke virker. Ikke slå den på for å teste.' }) : h('div', { class: 'acts' }, btn('Test den likevel', () => { st.likevel = kid; SV.render(); }), btn('Til runden', () => til(''), 'ghost')) : null,
    av && !likevel ? h('div', { class: 'kart-bunn' }, h('span', { text: 'La den stå av' }), btn('Den står av', () => { endre((r) => { if (r.paa === kid) delete r.paa; }); til(''); }, 'primary')) : [
    forst2.some((r) => !tomme.includes(r)) ? h('section', null, h('h2', { class: 'etasje', text: 'Her skal kursen gå' }), forst2.filter((r) => !tomme.includes(r)).map(vis)) : null, etasjer(fylte),
    tomme.length ? h('details', { class: 'runde-tomme', open: !!st.tomme, ontoggle: (e) => { st.tomme = e.target.open; } }, h('summary', null, helt ? `${helt} rom uten punkter` : 'Andre rom', dodeT ? h('span', { class: 'meta', text: ` ${dodeT} ${dodeT === 1 ? 'død' : 'døde'}` }) : null), etasjer(tomme)) : null,
    lose.length ? h('section', null, h('h2', { class: 'etasje', text: 'Uten rom' }), rommet(null, lose, kid, sv, apent('', lose))) : null, rom.length ? null : h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene, så kan du merke det som dør.' }), btn('Nytt rom', () => SV.nyttRom(), 'primary')),
    h('div', { class: 'acts' }, btn('Avbryt og ta en annen kurs', () => { endre((r) => { if (begynt(kid, r)) r.paa = kid; }); til(''); }, 'ghost')),
    h('div', { class: 'kart-bunn' }, h('span', { role: 'status', text: dode ? `${dode} ${dode === 1 ? 'død' : 'døde'}` : 'Ingen døde ennå' }), btn('Ferdig med ' + liten(k), () => til(kid, '/ferdig'), 'primary'))]];
}
function seOver(kid) {
  const k = { ...S.kurser[kid], id: kid }, u = utfall(kid), kn = liten(k), antall = u.ok.length + u.nye.length + u.feil.length + [...u.skap.values()].flat().length; st.vist = avtrykk(u);
  const del = (tittel, l, tekst, cls) => (l.length ? h('section', { class: 'sheet runde-del ' + (cls || '') }, h('h2', { text: tittel }), h('ul', null, l.map((p) => h('li', null, h('b', { text: navn(p) }), h('span', { class: 'meta', text: tekst(p) }))))) : null);
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Se over ' + kn }), h('p', { class: 'dim', text: antall ? 'Ingenting er endret ennå.' : 'Du har ikke merket noe som dødt. Lagrer du nå, står kursen som testet uten at noe ble borte.' }))),
    saksboks(k),
    del('Var på feil kurs, flyttes hit', u.feil, (p) => `${romnavn(p)}. Sto på ${liten(S.kurser[p.kursId])}${p.bekreftet ? ', som testet' : ''}`, 'obs'),
    del(`Virker ennå, tas av ${kn}`, u.bort, (p) => `${romnavn(p)}. Får ukjent kurs`, 'obs'),
    [...u.skap].map(([id, l]) => { const s = (S.skap[id] || {}).navn || 'et annet skap', f = st.flytt.has(id), sett2 = (v) => () => { if (v) st.flytt.add(id); else st.flytt.delete(id); SV.render(); }; return h('section', { class: 'sheet runde-del obs' }, h('h2', { text: `Døde også, men hører til ${s}` }), h('p', { class: 'small', text: `Får ${s} strømmen sin gjennom ${kn}, er det riktig slik det står.` }), h('ul', null, l.map((p) => h('li', null, h('b', { text: navn(p) }), h('span', { class: 'meta', text: `${romnavn(p)}. ${SV.kursKort(S.kurser[p.kursId])}` })))), h('div', { class: 'segment', role: 'group', 'aria-label': 'Punktene i ' + s }, h('button', { type: 'button', id: 'rs_n' + id, 'aria-pressed': String(!f), onclick: sett2(false) }, 'La dem stå'), h('button', { type: 'button', id: 'rs_f' + id, 'aria-pressed': String(f), onclick: sett2(true) }, 'Flytt til ' + kn))); }),
    del(`Nye på ${kn}`, u.nye, (p) => `${romnavn(p)}. Hadde ukjent kurs`), del('Stemte', u.ok, romnavn), del('Ikke sjekket, endres ikke', u.ikke, romnavn),
    h('div', { class: 'kart-bunn' }, btn('Tilbake', () => til(kid)), btn(antall ? 'Lagre ' + kn : 'Lagre uten døde', () => ferdig(kid), 'primary'))];
}

SV.runde = {
  avFor: (x) => (skalAv(x) ? SV.skapSortert().flatMap((y) => montert(y.id)).filter((k) => sakene(k).av && sakene(k).sikre.some((y) => y.id === x.id)).map(liten) : []),
  utenLast, skalAv: (k) => sakene(k).av, merke: (k) => { const m = sakMerke(k); return m ? h('span', { class: 'chip ' + m[0], text: m[1] }) : null; }, tekst: () => tell(alle()).tekst,
  side() {
    const [, id, hva] = ui.sub.split('/'), k = S.kurser[id]; if (ui.readOnly) return [h('div', { class: 'empty' }, h('h1', { text: 'Sikringsrunden' }), h('p', { text: 'Du kan bare lese her, så runden må tas av en som kan endre.' }), h('a', { class: 'btn', href: '#kurser' }, 'Til kursene'))];
    if (id && !k) return [h('div', { class: 'empty' }, h('h1', { text: 'Kursen finnes ikke lenger' }), h('a', { class: 'btn primary', href: '#kurser/runde' }, 'Til runden'))];
    const r = les(); if (alle().length && !r.paa && !(Date.now() - (r.klar || 0) < KLAR)) return forst();
    return !k ? oversikt() : utenLast({ ...k, id }) ? utenfor({ ...k, id }) : hva === 'ferdig' ? seOver(id) : kurs(id);
  },
  begynt() { const l = alle(), r = les(); return !!r.paa || l.some((k) => begynt(k.id, r)) || tell(l).n > 0; },
  /* På El og Hjem */
  kort() {
    const l = alle(); if (ui.readOnly || !l.length) return null; const { n, av: ialt, tekst } = tell(l), r = les(), paa = S.kurser[r.paa], i = l.find((k) => begynt(k.id, r));
    return h('a', { class: 'sheet kl-kort', id: 'runde_kort', href: '#' + vei(!paa && i ? i.id : '') }, h('span', { class: 'rad-main' }, h('b', { text: i || paa ? 'Fortsett sikringsrunden' : 'Sikringsrunden' }), h('span', { class: 'meta', text: paa ? (sakene({ ...paa, id: r.paa }).sikre.length ? `La ${liten(paa)} stå av, saken på den er ikke løst` : `Husk å slå på ${liten(paa)} igjen`) : i ? `Du holder på med ${liten(i)}. ${tekst}` : n === l.length ? `Alle ${n} kursene er testet` : n ? tekst : `${tekst}. Slå av én sikring om gangen og merk hva som dør.` })), n ? SV.fremdrift(n, ialt) : null);
  }
};
