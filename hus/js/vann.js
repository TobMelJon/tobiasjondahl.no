// Vann og avløp: bereder, stoppekraner, sluk og kraner, med alder og neste kontroll.
// Det er de vanlige punktene. Alderen er punkter.montert (et årstall), og kontrollen er en vanlig jobb i vedlikehold med punktId.
import { ark } from './sak.js';
const SV = window.SV, { S, ui, $, h, btn, rw, liste, clone, write, today, toast } = SV;
const SLAG = [
  { k: 'stopp', navn: 'Stoppekraner', re: /stoppekran|hovedkran|hovedstoppe|stengeventil/i, nytt: 'Stoppekran', hvorfor: 'Legg inn hvor vannet stenges, så finner alle i huset den når det lekker.', jobb: ['Stenge og åpne', 1, 'år', 'Steng helt og åpne igjen, så kranen ikke gror fast.'] },
  { k: 'bereder', navn: 'Varmtvannsbereder', re: /bereder/i, nytt: 'Varmtvannsbereder', hvorfor: 'Legg inn berederen med årstall, så ser du når den begynner å bli gammel.', jobb: ['Kontrollere', 1, 'år', 'Se etter lekkasje og prøv sikkerhetsventilen slik bruksanvisningen sier.'] },
  { k: 'sluk', navn: 'Sluk', re: /sluk/i, nytt: 'Sluk', type: 'Avløp', hvorfor: 'Legg inn slukene, så kan du få beskjed når de bør renses.', jobb: ['Rense', 3, 'måneder', ''] },
  { k: 'annet', navn: 'Kraner og annet vann', re: null, nytt: 'Kran', hvorfor: '', jobb: ['Kontrollere', 1, 'år', ''] }];
const slaget = (x) => (/^(Stikkontakt|Lys|Bryter)$/.test(x.type) ? null : SLAG.find((s) => s.re && s.re.test(x.navn || '')) || (x.type === 'Vann' || x.type === 'Avløp' ? SLAG[3] : null));
SV.erVann = (x) => !!slaget(x);
const jobbene = (id) => SV.oppgaver().filter((o) => o.punktId === id), aar = () => Number(today().slice(0, 4)), gyldig = (n) => Number.isInteger(n) && n >= 1850 && n <= aar();
const alder = (x) => { if (!gyldig(x.montert)) return ''; const n = aar() - x.montert; return `montert ${x.montert}, ${n < 1 ? 'ny i år' : n === 1 ? 'omtrent 1 år' : `omtrent ${n} år`}`; };
SV.montertFelt = (x) => (x.montert || slaget(x) ? { key: 'montert', label: 'Montert år', type: 'number', half: true, hint: 'Står ofte på merkeplaten.' } : null);
SV.montertAar = (n) => (gyldig(Math.round(Number(n))) ? Math.round(Number(n)) : undefined);

function skrivAar(id) {
  const x = S.punkter[id], t = h('input', { type: 'text', id: 'va_aar', inputmode: 'numeric', autocomplete: 'off', maxlength: 4, value: x.montert || '', placeholder: 'For eksempel ' + (aar() - 10), 'aria-label': 'Årstall' });
  ark(`Når ble ${x.navn || 'den'} montert?`, [t, h('p', { class: 'small dim', text: 'Årstallet står ofte på merkeplaten. Er du usikker, holder det med omtrent.' })], () => { const n = SV.montertAar(t.value); if (!/^\d{4}$/.test(t.value.trim()) || !n) { t.focus(); return `Skriv et årstall fra 1850 til ${aar()}.`; } const y = clone(S.punkter[id]); y.montert = n; const g = write('punkter', id, y); SV.render(); if (g) toast('Årstallet er lagret.', g); return ''; }); t.focus();
}
/* Finnes jobben fra før uten punkt, foreslås den, så det ikke blir to av samme slag */
function kontroll(id) {
  const x = S.punkter[id], s = slaget(x) || SLAG[3], [verb, antall, enhet, notat] = s.jobb, ny = () => SV.redigerOppgave(null, { punktId: id, romId: x.romId || '', kategori: 'Vann og avløp', tittel: `${verb} ${(x.navn || s.nytt).toLowerCase()}`, antall, enhet, notat });
  const fra = SV.oppgaver().filter((o) => !S.punkter[o.punktId] && s.re && s.re.test(`${o.tittel} ${o.notat || ''}`) && (!o.romId || o.romId === x.romId)); if (!fra.length) { ny(); return; }
  const d = $('dlg'), koble = (o) => { const y = clone(S.vedlikehold[o.id]); y.punktId = id; const g = write('vedlikehold', o.id, y); d.close(); SV.render(); toast(`«${o.tittel}» gjelder nå ${x.navn}.`, g); };
  d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: 'Du har en slik jobb fra før' })), btn('Lukk', () => d.close(), 'ghost')), h('div', { class: 'form-body' }, fra.map((o) => h('button', { type: 'button', class: 'ark-rad', onclick: () => koble(o) }, h('span', { class: 'ark-navn' }, h('b', { text: `Bruk «${o.tittel}»` }), h('span', { class: 'meta', text: SV.intervallTekst(o) })))), btn('Lag en ny', () => { d.close(); ny(); })))); d.showModal();
}
const frist = (o) => (o.f ? `${o.tittel}: ${SV.fristTekst(o.f)}` : `${o.tittel}: ikke registrert utført`);
/* På kortet til punktet i Plan */
SV.vannKort = (x) => { if (!slaget(x)) return null; const l = jobbene(x.id), a = alder(x);
  return [a ? h('p', { class: 'small', text: SV.stor(a) }) : null, l.map((o) => h('p', { class: 'small' + (o.f && o.f.niva !== 'senere' ? ' flag warn' : ''), text: frist(o) })), l.length ? null : rw(btn('Legg til kontroll', () => kontroll(x.id), 'mini'))]; };

function rad(x, s) {
  const l = jobbene(x.id), o = l[0], rom = (S.rom[x.romId] || {}).navn, a = alder(x), viktig = s.k === 'bereder' && !a;
  return h('div', { class: 'oppg va-rad' }, h('button', { type: 'button', class: 'rad-main oppg-navn', 'aria-label': `Vis ${x.navn || 'punktet'} i kartet`, disabled: !S.rom[x.romId], onclick: () => SV.visITegning('punkter', x.id) }, h('span', { class: 'kurs-navn' }, h('b', { text: x.navn || 'Uten navn' }), o && o.f && o.f.niva !== 'senere' ? h('span', { class: 'chip ' + (o.f.niva === 'forfalt' ? 'crit' : 'warn'), text: SV.statusTekst(o.f) }) : null), h('span', { class: 'meta', text: [rom || 'Uten rom', a].filter(Boolean).join(' · ') }), l.map((y) => h('span', { class: 'small', text: frist(y) }))),
    rw(viktig ? btn('Skriv årstall', () => skrivAar(x.id)) : o ? btn('Utført', () => SV.registrerUtfort(o.id)) : btn('Legg til kontroll', () => kontroll(x.id))));
}
SV.views.vann = () => {
  const alle = liste('punkter').map((x) => [x, slaget(x)]).filter((x) => x[1]), kran = (S.meta.nod || {}).hovedkran, harRom = liste('rom').length;
  return [h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Vann og avløp' }), h('p', { class: 'lede', text: 'Hvor vannet stenges, hvor gammelt utstyret er, og når det bør ses på.' })), harRom ? rw(h('div', { class: 'acts' }, btn('Nytt punkt', () => SV.redigerPunkt(null, { type: 'Vann' })))) : null),
    h('section', { class: 'va-kran' }, h('h2', { text: 'Stoppe vannet' }), kran ? h('p', { class: 'pre', text: kran }) : h('p', { text: 'Det er ikke skrevet ned hvor hovedkranen er.' }), kran ? null : rw(btn('Skriv hvor hovedkranen er', () => SV.redigerNod(), 'primary'))),
    !harRom ? h('div', { class: 'empty' }, h('h2', { text: 'Legg inn et rom først' }), h('p', { text: 'Bereder, sluk og kraner hører til et rom.' }), rw(btn('Nytt rom', () => SV.nyttRom(), 'primary')))
      : SLAG.map((s) => { const l = alle.filter((x) => x[1] === s).map((x) => x[0]).sort(SV.navnSort); return l.length ? h('section', null, h('h2', { text: s.navn }), h('div', { class: 'sheet' }, l.map((x) => rad(x, s)))) : s.hvorfor ? h('section', null, h('h2', { text: s.navn }), h('div', { class: 'sheet va-tom' }, h('p', { text: s.hvorfor }), rw(btn('Legg inn', () => SV.redigerPunkt(null, { type: s.type || 'Vann', navn: s.nytt }), 'mini')))) : null; })];
};
SV.eksport.push((D) => { const l = Object.values(D.punkter || {}).filter((x) => slaget(x) && gyldig(x.montert)); return l.length ? ['## Alder på vann og avløp', ...l.map((x) => `- ${x.navn}: ${alder(x)}`)] : []; });
