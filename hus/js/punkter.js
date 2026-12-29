/* To raskere måter å legge inn punkter på, ved siden av kartleggingen rom for rom:
   rett i kartet, og en liste der man teller opp det som finnes. Hvilken som brukes, velges i valg.js. */
(() => {
'use strict';
const SV = window.SV, { S, h, s, btn, liste, nyId, write, clone, toast, ikon, ui } = SV;
const st = ui.plan, TYPER = ['Stikkontakt', 'Bryter', 'Lys', 'Varme', 'Apparat', 'Vann', 'Avløp', 'Ventilasjon', 'Smarthus', 'Annet'];
const antall = (romId, type) => liste('punkter').filter(p => p.romId === romId && p.type === type).length;
const nr = (type, n) => (n > 1 ? `${type} ${n}` : type);
const nytt = (romId, type, n, kurs, pos) => { const id = nyId(); write('punkter', id, { navn: nr(type, n), romId, type, notat: '', kursId: SV.erEl(type) ? kurs || '' : '', bekreftet: false, watt: null, ...(pos ? { pos } : {}) }); return id; };
const kursvalg = (verdi, fn) => { const l = SV.skapSortert().flatMap(k => SV.kurserI(k.id)); return l.length ? h('label', { class: 'pk-kurs' }, h('span', { text: 'Kurs' }), h('select', { onchange: e => fn(e.target.value) }, h('option', { value: '', selected: !verdi }, 'Vet ikke ennå'), l.map(k => h('option', { value: k.id, selected: k.id === verdi }, SV.kursTittel(k))))) : null; };

/* Knappen «Sett ut punkter» åpner måten som er valgt på denne enheten */
SV.settUt = romId => {
  const m = SV.valg.les('punkt'), plan = SV.geo.harPlan(S.rom[romId] || {});
  if (m === 'liste') SV.punktliste(romId); else if (m === 'kart' && plan) { SV.apneRom(romId); st.settPkt = { romId, sted: null, sist: '', kurs: '' }; st.rediger = false; st.ark = 'halv'; SV.render(); } else SV.kartlegg(romId);
};

/* Typen er valgt på forhånd: neste trykk i kartet er punktet. Uten tegning åpnes skjemaet. */
SV.settNytt = (type, romId) => {
  const plan = r => SV.geo.harPlan(r || {}); if (romId ? !plan(S.rom[romId]) : !liste('rom').some(plan)) { SV.redigerPunkt(null, { type, ...(romId ? { romId } : {}) }); return; }
  if (romId) SV.apneRom(romId); st.settPkt = { romId: romId || '', sted: null, sist: '', kurs: '', fast: type }; st.lag.el = true; st.rediger = false; st.ark = 'liten'; SV.render();
};

/* ---------- rett i kartet ---------- */
const legg = (p, t) => { p.sist = nytt(p.romId, t, antall(p.romId, t) + 1, p.kurs, p.sted); p.sted = null; };
/* Er typen valgt først, er hvert trykk i kartet et ferdig punkt, og arket blir én linje så kartet får plassen */
/* Står det noe der fra før, åpnes arket så man kan si over eller under */
SV.settFast = () => { legg(st.settPkt, st.settPkt.fast); st.ark = SV.samlet.naboer({ c: 'punkter', id: st.settPkt.sist }).length ? 'halv' : 'liten'; };
const velgFast = t => { const p = st.settPkt; p.fast = t; st.ark = t ? 'liten' : 'halv'; SV.render(); if (p.romId) SV.flyTilRom(p.romId); };
SV.punktark = () => {
  const p = st.settPkt, r = S.rom[p.romId] || {}, sist = S.punkter[p.sist];
  if (p.fast && st.ark === 'liten') return [h('header', { class: 'ark-hode' }, h('div', { class: 'grow' }, h('h2', { text: p.fast }), h('p', { class: 'meta', role: 'status', text: sist ? `${sist.navn} er lagret` : 'Trykk i kartet der den er.' })), btn('Bytt type', () => velgFast(''), 'mini'), btn('Ferdig', () => { st.settPkt = null; SV.render(); }, 'mini primary'))];
  return [h('header', { class: 'ark-hode' }, h('div', { class: 'grow' }, h('h2', { text: p.sted ? 'Hva er her?' : 'Sett ut punkter' }), h('p', { class: 'meta', role: 'status', text: p.sted ? r.navn || 'Rom' : sist ? `${sist.navn} er lagret. Trykk der det neste er, eller velg typen først.` : 'Trykk der punktet er, eller velg typen først.' })), btn('Ferdig', () => { st.settPkt = null; SV.render(); }, 'mini primary')),
    h('div', { class: 'blk ark-acts' }, sist && !p.sted ? SV.samlet.valg({ c: 'punkter', id: p.sist }) : null, h('div', { class: 'kl-typer' }, TYPER.slice(0, p.flere ? 10 : 7).map(t => h('button', { type: 'button', class: 'kl-type punkter', 'aria-pressed': p.sted ? null : String(p.fast === t), onclick: () => { if (p.sted) { legg(p, t); SV.render(); } else velgFast(t); } }, ikon(t), h('span', { text: t }))), p.flere ? null : h('button', { type: 'button', class: 'kl-type mer', onclick: () => { p.flere = true; SV.render(); } }, h('span', { text: 'Flere' }))),
      kursvalg(p.kurs, v => { p.kurs = v; const x = S.punkter[p.sist]; if (v && x && !x.kursId && !p.sted && SV.erEl(x.type)) { write('punkter', p.sist, { ...clone(x), kursId: v }); } SV.render(); }),
      sist && !p.sted ? h('div', { class: 'acts' }, btn('Angre', () => { SV.steg.bak(); p.sist = ''; SV.render(); }, 'mini'), btn('Rediger ' + sist.navn, () => SV.redigerPunkt(p.sist), 'mini ghost')) : null)];
};

/* ---------- rask liste ---------- */
SV.punktliste = romId => {
  const d = SV.$('dlg'), n = {}, rom = SV.romSortert().filter(r => r.etasje !== 'Ikke plassert'); let kurs = '', her = romId, melding = '';
  const lagre = () => { const l = TYPER.filter(t => n[t]); let sum = 0; for (const t of l) { const f = antall(her, t); for (let i = 1; i <= n[t]; i++) { nytt(her, t, f + i, kurs); sum++; } n[t] = 0; } melding = `${sum} ${sum === 1 ? 'punkt' : 'punkter'} lagt inn i ${S.rom[her].navn || 'rommet'}.`; SV.render(); };
  const tegn = () => {
    const sum = TYPER.reduce((a, t) => a + (n[t] || 0), 0), i = rom.findIndex(r => r.id === her), neste = rom[i + 1], fokus = document.activeElement && document.activeElement.id;
    d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: 'Hva finnes i rommet?' })), btn('Lukk', () => d.close(), 'ghost')),
      h('div', { class: 'form-body pk-liste' }, h('label', { class: 'pk-kurs' }, h('span', { text: 'Rom' }), h('select', { id: 'pk_rom', onchange: e => { if (sum) lagre(); her = e.target.value; tegn(); } }, rom.map(r => h('option', { value: r.id, selected: r.id === her }, r.navn || 'Rom uten navn')))),
        h('ul', { class: 'pk-rader' }, TYPER.map((t, k) => { const f = antall(her, t); return h('li', null, h('span', { class: 'pk-ikon' }, ikon(t)), h('span', { class: 'grow' }, h('b', { text: t }), f ? h('span', { class: 'meta', text: `${f} fra før` }) : null),
          h('button', { type: 'button', class: 'pk-tell', id: 'pk_m' + k, 'aria-label': 'Én færre ' + t.toLowerCase(), disabled: !n[t], onclick: () => { n[t]--; melding = ''; tegn(); } }, '−'), h('output', { text: String(n[t] || 0) }), h('button', { type: 'button', class: 'pk-tell', id: 'pk_p' + k, 'aria-label': 'Én til ' + t.toLowerCase(), onclick: () => { n[t] = (n[t] || 0) + 1; melding = ''; tegn(); } }, '+')); })),
        kursvalg(kurs, v => { kurs = v; tegn(); }), h('p', { class: 'meta', role: 'status', text: melding || 'Punktene får plass på tegningen senere.' })),
      h('footer', { class: 'form-foot' }, neste ? btn(sum ? 'Legg inn, og neste rom' : 'Neste rom', () => { if (sum) lagre(); her = neste.id; tegn(); }) : null, btn(sum ? `Legg inn ${sum}` : 'Legg inn', () => { if (sum) { lagre(); tegn(); } else toast('Trykk på + for det som finnes i rommet.'); }, 'primary'))));
    const el = fokus && SV.$(fokus); if (el && !el.disabled) el.focus({ preventScroll: true });
  };
  /* lukkes arket med noe talt opp, blir det lagret og ikke borte */
  d.addEventListener('close', () => { if (TYPER.some(t => n[t])) { lagre(); toast(melding, null, ['Angre', () => SV.steg.bak()]); } }, { once: true });
  tegn(); if (!d.open) d.showModal();
};
})();
