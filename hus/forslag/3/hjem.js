// Lysene og varmen i huset. Enhetene kommer fra hus/js/smart.js. I eksempelet kan alle lampene tennes og slukkes, og ingenting av det lagres.
import { S, hus, liste, punkterI, nb, h } from '../felles.js';
import { koble, kilde, enheter, lytt, sett, hvem } from '../../js/smart.js';

const eks = () => kilde() === 'eksempel', klem = (x, a, b) => Math.max(a, Math.min(b, x)), grad = t => nb(Math.round(t * 10) / 10) + '°';
let alt = [], valgt = {}, niva = {}, kveld = true, gjelder = null, si = () => {};
const enhet = id => alt.find(e => e.punkt === id && 'onoff' in e.evner), lamper = rom => liste('punkter').filter(p => p.type === 'Lys' && (!rom || rom.has(p.romId)));
const paa = id => { const e = !eks() && enhet(id); return e ? !!e.evner.onoff : valgt[id] ?? kveld; };

export function start(fn) { si = fn; hvem(hus.demo ? null : hus.bruker, hus.styr); koble({ rom: S.rom, punkter: S.punkter }); alt = enheter(); if (!eks()) lytt(() => { alt = enheter(); si(); }); }
/** Kvelden kommer eller går: da begynner alle lampene på nytt */
export const settKveld = k => { if (k !== kveld) valgt = {}; kveld = k; };
export const kanTennes = id => eks() || !!enhet(id);
const settLampe = (id, p) => { if (eks()) valgt[id] = p; else if (enhet(id)) sett(enhet(id).id, 'onoff', p).catch(() => si()); };
export const veksle = id => settLampe(id, !paa(id));
export const erPaa = paa;
/** Styrken en lampe har akkurat nå, 0 til 1. Rom uten kjente lamper heter «mykt» og følger bryteren for alt. */
export const styrke = id => niva[id] ?? (paa(id) ? 1 : 0);
/** Flytter lampene mot det de skal være. Svarer ja så lenge noe er på vei. */
export function steg(naa, straks) {
    const dt = gjelder == null ? 16 : Math.min(60, naa - gjelder); let mer = false; gjelder = naa;
    for (const id of [...lamper().map(p => p.id), 'mykt']) { const m = paa(id) ? 1 : 0, n = styrke(id); if (straks || Math.abs(m - n) < .01) niva[id] = m; else { niva[id] = n + klem(m - n, -dt / 260, dt / 260); mer = true; } }
    if (!mer) gjelder = null; return mer;
}
/** Lyser det i rommet, sett utenfra? */
export const lyser = rom => { const l = punkterI(rom).filter(p => p.type === 'Lys'); return l.length ? l.some(p => paa(p.id)) : paa('mykt'); };

const temp = rom => { const l = alt.filter(e => (!rom || rom.has(e.rom)) && 'measure_temperature' in e.evner); return l.length ? l.reduce((a, e) => a + e.evner.measure_temperature, 0) / l.length : null; };
const merke = () => (eks() ? h('em', { text: 'Eksempel' }) : '');
/** Kortet for hele huset eller én etasje */
export function husKort(rom, tenn) {
    const l = lamper(rom), n = l.filter(p => paa(p.id)).length, t = temp(rom), m = !rom && alt.find(e => e.type === 'strømmåler'); if (!l.length && t == null) return null;
    const noe = n > 0 || (paa('mykt') && kveld);
    return h('div', { class: 'hjemkort' }, h('h2', {}, l.length ? (n ? `${n} av ${l.length} lys er på` : 'Alle lys er av') : 'Hjemme nå'), h('p', { text: [t != null ? grad(t) + ' inne' : '', m ? nb(Math.round(m.evner.measure_power / 100) / 10) + ' kW i bruk' : ''].filter(Boolean).join(', ') }), h('div', { class: 'hjemrad' }, eks() && l.length ? h('button', { class: 'lysknapp', 'data-n': 'alt', text: noe ? 'Slukk alt' : 'Tenn alt', onclick: () => { for (const p of l) valgt[p.id] = !noe; valgt.mykt = !noe; tenn(!noe); } }) : '', merke()));
}
/** Varmen i rommet, med knapper for å stille den */
export function varmeKort(rom) {
    const l = alt.filter(e => e.rom === rom), t = temp(new Set([rom])), e = l.find(x => 'target_temperature' in x.evner), f = l.find(x => 'measure_humidity' in x.evner); if (t == null) return null;
    const still = d => sett(e.id, 'target_temperature', e.evner.target_temperature + d).then(() => { alt = enheter(); si(); }, () => si());
    return h('div', { class: 'hjemkort' }, h('h2', { text: grad(t) + ' inne' }), h('p', { text: [e ? `${e.navn} stilt på ${grad(e.evner.target_temperature)}` : '', f ? f.evner.measure_humidity + ' % fukt' : ''].filter(Boolean).join(', ') }), h('div', { class: 'hjemrad' }, e ? [h('button', { class: 'lysknapp', 'data-n': 'ned', 'aria-label': 'Kaldere', text: '−', onclick: () => still(-1) }), h('button', { class: 'lysknapp', 'data-n': 'opp', 'aria-label': 'Varmere', text: '+', onclick: () => still(1) })] : '', merke()));
}
export const lampeKnapp = (id, fn) => h('button', { class: 'lysknapp' + (paa(id) ? ' tent' : ''), 'data-n': id, 'aria-pressed': paa(id) ? 'true' : 'false', text: paa(id) ? 'Slukk' : 'Tenn', onclick: ev => { ev.stopPropagation(); veksle(id); fn(); } });
