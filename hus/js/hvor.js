// «Hvor er det?»: hvor i huset en ting ligger. En ting er et vanlig punkt av typen Annet, med navn, rom og notat,
// så det trengs ingen nye felt. Ligger flere ting samme sted, skrives de i notatet med komma: «Julepynt, ski, telt».
const SV = window.SV;
const { S, ui, h, btn, rw, liste, clone, nyId, write } = SV;
const lav = (t) => String(t || '').toLocaleLowerCase('nb');

/* «Hvor er støvsugeren?» leter etter støvsuger */
const rens = (q) => lav(q).replace(/[?!.]+\s*$/, '').replace(/^\s*(hvor|kor)\s+(er|ligger|står|henger|har\s+(vi|jeg))\s+/, '').trim();
const former = (ord) => { const ut = [ord]; for (const e of ['ene', 'en', 'et', 'a']) if (ord.length - e.length >= 3 && ord.endsWith(e)) { ut.push(ord.slice(0, -e.length)); break; } return ut; };
/* Rommet en tekst nevner: «Kjellergangen, bak døra» er Kjellergang. Det lengste navnet vinner. */
/* «Stue» finnes også som «stua» */
function romI(tekst) {
  const t = lav(tekst); if (!t) return null;
  const treff = liste('rom').filter((r) => r.navn && lav(r.navn).length > 2).map((r) => ({ r, i: t.search(new RegExp('(^|[^a-zæøå0-9])' + lav(r.navn).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/e$/, '[ea]'))) })).filter((x) => x.i >= 0);
  return treff.length ? treff.sort((a, b) => b.r.navn.length - a.r.navn.length)[0].r.id : null;
}
const erTing = (p) => p.type === 'Annet';
/* Det som ligger på stedet, ett og ett, når notatet er en liste */
const innhold = (p) => (SV.paa('hvor') && erTing(p) && /[,;\n]/.test(p.notat || '') ? p.notat.split(/[,;\n]+/).map((x) => x.trim()).filter((x) => x && x.length < 40) : []);

function flytt(id, c = 'punkter') { const p = S[c][id]; if (p && kanSettes(p.romId)) SV.go('kartlegg/' + encodeURIComponent(p.romId), () => { ui.kommTil = { c, id }; }); }
const kanSettes = (romId) => { const r = S.rom[romId]; return !!r && (SV.geo.harPlan(r) || SV.ute.uten(r)); };
function skjema(navn = '', romId = '') {
  const rom = SV.romSortert(); if (!rom.length) { if (SV.tegner()) SV.toast('Legg inn et rom først.'); SV.nyttRom(); return; }
  SV.openForm({
    title: 'Hvor ligger det?', values: { navn, romId: romId || rom[0].id },
    fields: [
      { key: 'navn', label: 'Ting', required: true, placeholder: 'Støvsuger' },
      { key: 'romId', label: 'Rom', type: 'select', options: rom.map((r) => [r.id, r.navn]) },
      { key: 'notat', label: 'Hvor i rommet, eller hva mer som ligger der', type: 'textarea', rows: 2, placeholder: 'Nederst i skapet', hint: 'Flere ting på samme sted: skriv dem med komma mellom, så finner søket hver av dem.' }],
    onSave: (v) => {
      const id = nyId(); write('punkter', id, { navn: v.navn, romId: v.romId, type: 'Annet', kursId: '', bekreftet: false, watt: null, notat: v.notat || '' });
      SV.go('plan', () => { ui.plan.finnTing = id; });
      SV.toast(v.navn + ' er lagt inn.', null, kanSettes(v.romId) ? ['Sett i kartet', () => flytt(id)] : null);
    }
  });
}
/* Vises når søkefeltet er åpnet og tomt */
function forslag(vis) {
  if (!SV.paa('hvor')) return h('div', { class: 'hvor-tom' }, h('p', { class: 'small dim', text: 'Søk etter rom, punkter, sikringer og saker.' }), rw(h('div', { class: 'chips' }, btn('Ny stikkontakt', () => { document.activeElement.blur(); SV.settNytt('Stikkontakt', ui.plan.valgt || ''); }, 'mini ghost'))));
  const l = liste('punkter').filter(erTing).sort(SV.navnSort); if (!l.length && ui.readOnly) return null;
  return h('div', { class: 'hvor-tom' }, l.length ? h('div', { class: 'chips' }, l.slice(0, 8).map((p) => h('button', { type: 'button', class: 'btn mini', onclick: () => vis(p.id) }, p.navn))) : h('p', { class: 'small dim', text: 'Søk etter rom, punkter, sikringer og ting. Legg inn hvor støvsugeren står, så finner du den her.' }),
    rw(h('div', { class: 'chips' }, btn('Legg inn en ting', () => skjema('', ui.plan.valgt || ''), 'mini ghost'), btn('Ny stikkontakt', () => { document.activeElement.blur(); SV.settNytt('Stikkontakt', ui.plan.valgt || ''); }, 'mini ghost'))));
}
SV.hvor = { rens, former, romI, erTing, innhold, skjema, flytt, kanSettes, forslag };
