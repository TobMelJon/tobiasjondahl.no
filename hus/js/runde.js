/* Sikringsrunden (#kurser/runde): slå av én kurs, gå rundt og trykk på det som døde. Svarene ligger på enheten til kursen er ferdig,
   så runden tåler at telefonen låses, at appen lukkes og at nettet dør. De leses på nytt før hver endring, så to faner ikke skriver over hverandre. */
const SV = window.SV, { S, ui, h, btn, toast, liste, clone, write, nyId, today } = SV;
const NOKKEL = () => 'hus.runde' + (ui.demo ? '.demo' : ''), st = { ny: '', nye: new Set(), apne: {}, flytt: new Set(), vist: '' };
const EL = ['Stikkontakt', 'Lys', 'Bryter', 'Varme', 'Apparat'], KLAR = 12 * 3600e3;
let minne = '{}';
const les = () => { let t = minne; try { t = localStorage.getItem(NOKKEL()) || '{}'; } catch { /* privat vindu: da varer runden til siden lukkes */ } try { return { svar: {}, lagret: {}, ...JSON.parse(t) }; } catch { return { svar: {}, lagret: {} }; } };
const endre = (fn) => { const r = les(); fn(r); minne = JSON.stringify(r); try { localStorage.setItem(NOKKEL(), minne); } catch { /* se les() */ } };
addEventListener('storage', (e) => { if (e.key === NOKKEL() && ui.view === 'kurser') SV.scheduleRender(); });

const testet = (k) => k.status === 'bekreftet', kurser = (skapId) => SV.kurserI(skapId).filter((k) => k.status !== 'planlagt');
const skapene = () => SV.skapSortert().map((x) => ({ x, l: kurser(x.id) })).filter((x) => x.l.length), alle = () => skapene().flatMap((x) => x.l);
const punkter = () => liste('punkter').filter((p) => SV.erEl(p.type));
/* Svarene til en ferdig kurs gjelder igjen bare hvis lagringen er angret */
const svarFor = (kid, r = les()) => (r.lagret[kid] && testet(S.kurser[kid] || {}) ? {} : r.svar[kid] || {});
const begynt = (kid, r) => Object.keys(svarFor(kid, r)).some((id) => S.punkter[id]);
const vei = (kid, mer = '') => 'kurser/runde' + (kid ? '/' + encodeURIComponent(kid) + mer : ''), til = (kid, mer) => { st.ny = ''; SV.go(vei(kid, mer)); };
const neste = (skapId) => { const r = les(), l = (skapId ? kurser(skapId) : alle()).filter((k) => !testet(k)); return l.find((k) => begynt(k.id, r)) || l[0] || null; };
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
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Før du begynner' }), h('p', { class: 'lede', text: 'Du slår av én sikring om gangen og ser hva som dør.' }))),
    h('ul', { class: 'sheet runde-for' }, p('Slå av PC og server på vanlig måte', 'De kan ta skade av at strømmen bare blir borte.', pc), p('Kjøl og frys skal ikke stå av lenge', 'Hold dørene igjen, ta den kursen raskt, og sjekk at de går etterpå.', kald), p('Si fra til dem som er i huset', 'Lys, varme og nett kan bli borte uten varsel.'), p('Ta med lys', 'Nettet kan også dø. Runden er lagret på telefonen og fortsetter uten nett.')),
    h('p', { class: 'runde-stopp' }, h('b', { text: 'Bare av og på med sikringer i ditt eget skap. ' }), 'Alt bak dekselet og alt fast anlegg er for elektriker. Et punkt som er dødt her, er ikke trygt å åpne. Går en sikring ikke på igjen, la den stå av og ring elektriker.'),
    h('div', { class: 'kart-bunn' }, h('a', { class: 'btn', href: '#kurser' }, 'Ikke nå'), btn('Jeg er klar', () => { endre((r) => { r.klar = Date.now(); }); SV.render(); window.scrollTo(0, 0); }, 'primary'))];
}

/* ---------- skapene ---------- */
const teller = (l) => l.filter(testet).length;
function oversikt() {
  const r = les(), sk = skapene(), l = alle(), paa = S.kurser[r.paa];
  if (!l.length) return [h('div', { class: 'vhead' }, h('h1', { text: 'Sikringsrunden' })), h('div', { class: 'empty' }, h('h2', { text: 'Ingen kurser å teste ennå' }), h('p', { text: 'Legg inn skapet og kursene slik de står i skapdøra.' }), h('a', { class: 'btn primary', href: '#kurser' }, 'Til kursene'))];
  const n = paa ? neste(paa.skapId) || neste() : null, start = (k) => btn((begynt(k.id, r) ? 'Fortsett med ' : 'Test ') + liten(k), () => til(k.id), paa ? '' : 'primary');
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Sikringsrunden' }), h('p', { class: 'lede', text: `${teller(l)} av ${l.length} testet` })), h('div', { class: 'acts' }, h('a', { class: 'btn', href: '#kurser' }, 'Til skapet'))), SV.fremdrift(teller(l), l.length),
    paa ? h('section', { class: 'sheet runde-paa', role: 'status' }, h('h2', { text: `Slå på ${liten(paa)} igjen` }), h('p', { text: 'Sjekk at kjøl, frys og varme går som før.' }), h('div', { class: 'acts' }, btn(n ? `Den er på. Test ${liten(n)}` : 'Den er på', () => { endre((x) => { delete x.paa; }); if (n) til(n.id); else SV.render(); }, 'primary'), n ? btn('Den er på. Ta pause', () => { endre((x) => { delete x.paa; }); SV.render(); }) : null)) : null,
    sk.map(({ x, l: ks }) => { const f = neste(x.id); return h('section', { class: 'sheet' }, h('header', { class: 'sheet-head' }, h('div', { class: 'grow' }, h('h2', { text: x.navn || 'Skap uten navn' }), h('p', { class: 'meta', text: f ? `${teller(ks)} av ${ks.length} testet` : 'Alle kursene er testet' })), f ? start(f) : null),
      ks.map((k) => h('button', { type: 'button', class: 'rad kursrad', id: 'runde_' + k.id, onclick: () => til(k.id) }, h('i', { class: 'merke', style: `background:${SV.kursFarge(k.id)}`, text: SV.kursNr(k) }), h('span', { class: 'rad-main' }, h('b', { text: k.navn || 'Uten navn' }), testet(k) && k.testet ? h('span', { class: 'meta', text: SV.fmtDato(k.testet) }) : null), h('span', { class: 'chip' + (begynt(k.id, r) ? ' accent' : testet(k) ? ' ok' : ''), text: begynt(k.id, r) ? 'Påbegynt' : testet(k) ? 'Testet' : 'Ikke testet' })))); })];
}

/* ---------- én kurs ---------- */
const TEKST = { dod: 'Død', virker: 'Virker ennå' };
function bryter(p, kid, v) {
  const a = S.kurser[p.kursId], fra = p.kursId === kid ? 'Skal være på denne' : a ? 'Står på ' + liten(a) : p.type || 'Punkt';
  return h('button', { type: 'button', class: 'pt-toggle', id: 'rp_' + p.id, 'data-v': v || null, onclick: () => { st.apne[kid + '/' + (S.rom[p.romId] ? p.romId : '')] = true; sett(kid, p.id, v === 'dod' ? 'virker' : v ? '' : 'dod'); SV.render(); } }, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: navn(p) }), h('small', { text: v ? TEKST[v] : fra })));
}
function rommet(r, l, kid, sv, apent) {
  const id = r ? r.id : '', dode = l.filter((p) => sv[p.id] === 'dod').length, n = r ? r.navn || 'Rom uten navn' : 'Uten rom', plass = l.filter((p) => st.nye.has(p.id) && !p.pos && SV.hvor.kanSettes(p.romId));
  const legg = (t) => { const f = liste('punkter').filter((p) => p.romId === id && p.type === t).length, ny = nyId(); if (!write('punkter', ny, { navn: f ? `${t} ${f + 1}` : t, romId: id, type: t, notat: '', kursId: '', bekreftet: false, watt: null })) return; st.nye.add(ny); st.ny = ''; sett(kid, ny, 'dod'); SV.render(); };
  return h('div', { class: 'kart-rom' }, h('button', { type: 'button', class: 'runde-rom', id: 'rr_' + id, 'aria-expanded': String(apent), onclick: () => { st.apne[kid + '/' + id] = !apent; SV.render(); } }, h('h3', { text: n }), h('span', { class: 'meta', text: dode ? `${dode} ${dode === 1 ? 'død' : 'døde'}` : l.length ? `${l.length} ${l.length === 1 ? 'punkt' : 'punkter'}` : 'Ingen punkter' })),
    apent ? [h('div', { class: 'toggles' }, l.map((p) => bryter(p, kid, sv[p.id])), r && st.ny !== id ? h('button', { type: 'button', class: 'pt-add', id: 'rn_' + id, onclick: () => { st.ny = id; SV.render(); } }, '+ Noe annet døde her') : null),
      r && st.ny === id ? h('div', { class: 'runde-ny', role: 'group', 'aria-label': 'Hva døde i ' + n }, EL.map((t) => btn(t, () => legg(t))), btn('Avbryt', () => { st.ny = ''; SV.render(); }, 'ghost')) : null,
      plass.map((p) => h('p', { class: 'small dim runde-plass' }, `${navn(p)} er lagt inn. `, btn('Sett den på kartet', () => SV.hvor.flytt(p.id), 'mini ghost')))] : null);
}
function kurs(kid) {
  const k = S.kurser[kid], sv = svarFor(kid), l = punkter(), rom = SV.romSortert(), har = (r) => l.some((p) => p.romId === r.id && p.kursId === kid), forst2 = rom.filter(har), resten = rom.filter((r) => !har(r));
  const i = (id) => l.filter((p) => (S.rom[p.romId] ? p.romId : '') === id).sort((a, b) => (b.kursId === kid) - (a.kursId === kid) || SV.navnSort(a, b)), apent = (id, p) => { const v = st.apne[kid + '/' + id]; return v == null ? rom.length <= 4 || p.some((x) => x.kursId === kid || sv[x.id]) : v; };
  const vis = (r) => { const p = i(r.id); return rommet(r, p, kid, sv, apent(r.id, p)); }, lose = i(''), dode = l.filter((p) => sv[p.id] === 'dod').length, kald = l.filter((p) => p.kursId === kid && /kjøl|frys/i.test(p.navn || ''));
  return [h('section', { class: 'kart-top' }, h('p', { class: 'eyebrow', text: [(S.skap[k.skapId] || {}).navn || 'Sikringsskap', `${teller(alle())} av ${alle().length} testet`].join(' · ') }), h('h1', { text: 'Slå av ' + liten(k) }), h('p', { class: 'runde-navn', text: [SV.kursKort(k) === k.navn ? '' : k.navn, SV.sikringTekst(k)].filter(Boolean).join(', ') }),
    h('p', { class: 'lede', text: 'Gå rundt og trykk på det som ble mørkt eller sluttet å virke. Ett trykk er død, ett til er virker ennå. Er du usikker, la det stå.' }), testet(k) ? h('p', { class: 'small dim', text: `Testet${k.testet ? ' ' + SV.fmtDato(k.testet) : ''}. Du kan teste den på nytt.` }) : null, kald.length ? h('p', { class: 'flag warn', text: `${kald.map(navn).join(' og ')} står på denne. Ta den raskt.` }) : null),
    forst2.length ? h('section', null, h('h2', { class: 'etasje', text: 'Her skal kursen gå' }), forst2.map(vis)) : null, SV.grupperEtasje(resten).map(([et, rs]) => h('section', null, h('h2', { class: 'etasje', text: et }), rs.map(vis))),
    lose.length ? h('section', null, h('h2', { class: 'etasje', text: 'Uten rom' }), rommet(null, lose, kid, sv, apent('', lose))) : null, rom.length ? null : h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: 'Legg inn rommene, så kan du merke det som dør.' }), btn('Nytt rom', () => SV.nyttRom(), 'primary')),
    h('div', { class: 'acts' }, btn('Avbryt og ta en annen kurs', () => { endre((r) => { if (begynt(kid, r)) r.paa = kid; }); til(''); }, 'ghost')),
    h('div', { class: 'kart-bunn' }, h('span', { role: 'status', text: dode ? `${dode} ${dode === 1 ? 'død' : 'døde'}` : 'Ingen døde ennå' }), btn('Ferdig med ' + liten(k), () => til(kid, '/ferdig'), 'primary'))];
}
function seOver(kid) {
  const k = S.kurser[kid], u = utfall(kid), kn = liten(k), antall = u.ok.length + u.nye.length + u.feil.length + [...u.skap.values()].flat().length; st.vist = avtrykk(u);
  const del = (tittel, l, tekst, cls) => (l.length ? h('section', { class: 'sheet runde-del ' + (cls || '') }, h('h2', { text: tittel }), h('ul', null, l.map((p) => h('li', null, h('b', { text: navn(p) }), h('span', { class: 'meta', text: tekst(p) }))))) : null);
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Se over ' + kn }), h('p', { class: 'lede', text: antall ? 'Ingenting er endret ennå.' : 'Du har ikke merket noe som dødt. Lagrer du nå, står kursen som testet uten at noe ble borte.' }))),
    del('Var på feil kurs, flyttes hit', u.feil, (p) => `${romnavn(p)}. Sto på ${liten(S.kurser[p.kursId])}${p.bekreftet ? ', som testet' : ''}`, 'obs'),
    del(`Virker ennå, tas av ${kn}`, u.bort, (p) => `${romnavn(p)}. Får ukjent kurs`, 'obs'),
    [...u.skap].map(([id, l]) => { const s = (S.skap[id] || {}).navn || 'et annet skap', f = st.flytt.has(id), sett2 = (v) => () => { if (v) st.flytt.add(id); else st.flytt.delete(id); SV.render(); }; return h('section', { class: 'sheet runde-del obs' }, h('h2', { text: `Døde også, men hører til ${s}` }), h('p', { class: 'small', text: `Får ${s} strømmen sin gjennom ${kn}, er det riktig slik det står.` }), h('ul', null, l.map((p) => h('li', null, h('b', { text: navn(p) }), h('span', { class: 'meta', text: `${romnavn(p)}. ${SV.kursKort(S.kurser[p.kursId])}` })))), h('div', { class: 'segment', role: 'group', 'aria-label': 'Punktene i ' + s }, h('button', { type: 'button', id: 'rs_n' + id, 'aria-pressed': String(!f), onclick: sett2(false) }, 'La dem stå'), h('button', { type: 'button', id: 'rs_f' + id, 'aria-pressed': String(f), onclick: sett2(true) }, 'Flytt til ' + kn))); }),
    del(`Nye på ${kn}`, u.nye, (p) => `${romnavn(p)}. Hadde ukjent kurs`), del('Stemte', u.ok, romnavn), del('Ikke sjekket, endres ikke', u.ikke, romnavn),
    h('div', { class: 'kart-bunn' }, btn('Tilbake', () => til(kid)), btn(antall ? 'Lagre ' + kn : 'Lagre uten døde', () => ferdig(kid), 'primary'))];
}

SV.runde = {
  side() {
    const [, id, hva] = ui.sub.split('/'), k = S.kurser[id]; if (ui.readOnly) return [h('div', { class: 'empty' }, h('h1', { text: 'Sikringsrunden' }), h('p', { text: 'Du kan bare lese her, så runden må tas av en som kan endre.' }), h('a', { class: 'btn', href: '#kurser' }, 'Til kursene'))];
    if (id && !k) return [h('div', { class: 'empty' }, h('h1', { text: 'Kursen finnes ikke lenger' }), h('a', { class: 'btn primary', href: '#kurser/runde' }, 'Til runden'))];
    const r = les(); if (alle().length && !r.paa && !(Date.now() - (r.klar || 0) < KLAR)) return forst();
    return !k ? oversikt() : hva === 'ferdig' ? seOver(id) : kurs(id);
  },
  /* På El og Hjem */
  kort() {
    const l = alle(); if (ui.readOnly || !l.length) return null; const n = teller(l), r = les(), paa = S.kurser[r.paa], i = l.find((k) => begynt(k.id, r));
    return h('a', { class: 'sheet kl-kort', id: 'runde_kort', href: '#' + vei(!paa && i ? i.id : '') }, h('span', { class: 'rad-main' }, h('b', { text: i || paa ? 'Fortsett sikringsrunden' : 'Sikringsrunden' }), h('span', { class: 'meta', text: paa ? `Husk å slå på ${liten(paa)} igjen` : i ? `Du holder på med ${liten(i)}. ${n} av ${l.length} testet` : n === l.length ? `Alle ${n} kursene er testet` : `${n} av ${l.length} testet. Slå av én sikring om gangen og merk hva som dør.` })), SV.fremdrift(n, l.length));
  }
};
