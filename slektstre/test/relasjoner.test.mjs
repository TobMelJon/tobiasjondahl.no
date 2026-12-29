import test from 'node:test';
import assert from 'node:assert/strict';
import { byggSlekt, finnVei, relasjon } from '../js/relasjoner.js';
import { fyllUt } from '../js/person.js';
import { DEMO_PERSONER, DEMO_RELASJONER } from '../js/demo-data.js';
import { stortTre } from './stort-tre.mjs';

const bygg = (personer, relasjoner) => byggSlekt(personer.map((p) => fyllUt({ ...p })), relasjoner);

/** Fasit: et helt nytt søk for hvert par, der de nærmeste leddene tas først */
function nyttSok(slekt, fra, til) {
  if (fra === til) return [];
  const forrige = new Map([[fra, null]]);
  const rang = (k, hoved) => (hoved.includes(k.fra) ? 0 : 2) + (k.variant === 'biologisk' ? 0 : 1);
  let ko = [fra];
  for (let dybde = 0; dybde < 14 && ko.length; dybde++) {
    const neste = [];
    for (const id of ko) {
      const hoved = slekt.foreldre(id);
      const kanter = [
        ...[...slekt.foreldreKanter(id)].sort((a, b) => rang(a, hoved) - rang(b, hoved)).map((k) => [{ m: 'f', k: 'm' }[slekt.byId.get(k.fra).kjonn] || 'x', k.fra, k]),
        ...slekt.barneKanter(id).map((k) => ['d', k.til, k]),
        ...slekt.partnerKanter(id).map((k) => ['p', k.fra === id ? k.til : k.fra, k])
      ];
      for (const [steg, ny, kant] of kanter) {
        if (forrige.has(ny)) continue;
        forrige.set(ny, { id, steg, kant });
        neste.push(ny);
        if (ny !== til) continue;
        const vei = [];
        for (let x = til; forrige.get(x); x = forrige.get(x).id) vei.unshift({ steg: forrige.get(x).steg, id: x, kant: forrige.get(x).kant });
        return vei;
      }
    }
    ko = neste;
  }
  return null;
}

test('veien er den samme som når søket begynner på nytt for hvert par, i demotreet', () => {
  const slekt = bygg(DEMO_PERSONER, DEMO_RELASJONER);
  // Hver person som start, så de eldste søkene glemmes underveis
  for (const { id: til } of slekt.personer) for (const { id: fra } of slekt.personer) assert.deepEqual(finnVei(slekt, fra, til), nyttSok(slekt, fra, til), `${fra} → ${til}`);
});

test('veien er den samme i et stort tre, uansett rekkefølgen det spørres i', () => {
  const { personer, relasjoner, meg } = stortTre({ antall: 600, vedlegg: 0 });
  const slekt = bygg(personer, relasjoner);
  for (const fra of [meg, 'p1', 'p60', 'p599']) {
    for (const { id: til } of [...slekt.personer].reverse()) assert.deepEqual(finnVei(slekt, fra, til), nyttSok(slekt, fra, til), `${fra} → ${til}`);
  }
});

test('et nytt tre bruker ikke veiene fra det gamle', () => {
  const personer = DEMO_PERSONER;
  assert.equal(relasjon(bygg(personer, DEMO_RELASJONER), 'tobias', 'farfar').tekst, 'Farfar');
  assert.equal(relasjon(bygg(personer, []), 'tobias', 'farfar').tekst, 'Ikke koblet');
});

test('den som ikke finnes, har ingen vei', () => {
  const slekt = bygg(DEMO_PERSONER, DEMO_RELASJONER);
  assert.equal(finnVei(slekt, 'tobias', 'finnesikke'), null);
  assert.equal(finnVei(slekt, 'finnesikke', 'tobias'), null);
  assert.deepEqual(finnVei(slekt, 'tobias', 'tobias'), []);
});

// ---------- Fjern slekt gjennom partnere ----------

/** En rekke der hvert ledd er [steg, id, kjønn]: 'u' opp, 'd' ned, 'p' partner */
function rekke(steg, variant = 'gift') {
  const personer = [{ id: 'meg', fornavn: 'Meg', kjonn: 'm' }];
  const relasjoner = [];
  let forrige = 'meg';
  steg.forEach(([s, id, kjonn = 'm'], i) => {
    personer.push({ id, fornavn: id, kjonn });
    relasjoner.push(s === 'p' ? { id: `k${i}`, type: 'partner', fra: forrige, til: id, variant }
      : { id: `k${i}`, type: 'forelder', fra: s === 'u' ? id : forrige, til: s === 'u' ? forrige : id, variant: 'biologisk' });
    forrige = id;
  });
  return relasjon(bygg(personer, relasjoner), 'meg', forrige);
}

test('langt ute gjennom ett ekteskap: kort tekst, og hvem det går gjennom', () => {
  const r = rekke([['p', 'Kari', 'k'], ['u', 'A'], ['u', 'B'], ['u', 'C'], ['d', 'D'], ['d', 'E'], ['d', 'F']]);
  assert.equal(r.tekst, 'I slekt gjennom ekteskap');
  assert.deepEqual(r.fjern, { ord: 'ekteskap', id: 'Kari' });
  assert.equal(r.type, 'inngiftet');
  assert.equal(r.vei.length, 7);
  // Går det gjennom en i min egen slekt, er det den
  assert.equal(rekke([['u', 'Far'], ['u', 'Farfar'], ['d', 'Farbror'], ['p', 'Kone', 'k'], ['u', 'A'], ['u', 'B'], ['u', 'C'], ['u', 'D'], ['d', 'E'], ['d', 'F']]).fjern.id, 'Farbror');
});

test('gjennom flere ekteskap: ingen enkelt person binder dem sammen', () => {
  assert.deepEqual(rekke([['p', 'Kari', 'k'], ['u', 'A'], ['d', 'B'], ['d', 'C', 'k'], ['p', 'D'], ['u', 'E']]).fjern, { ord: 'ekteskap', id: null });
  assert.equal(rekke([['p', 'Kari', 'k'], ['u', 'A'], ['d', 'B'], ['d', 'C', 'k'], ['p', 'D'], ['u', 'E']], 'samboer').tekst, 'I slekt gjennom flere ledd');
});

test('nære ord og blodslekt er som før', () => {
  assert.equal(rekke([['p', 'Kari', 'k'], ['u', 'A']]).tekst, 'Svigerfar');
  assert.equal(rekke([['u', 'A'], ['d', 'B'], ['p', 'C', 'k']]).tekst, 'Svigerinne');
  const opp = [['u', 'A'], ['u', 'B'], ['u', 'C']];
  assert.equal(rekke([...opp, ['u', 'D'], ['d', 'E'], ['p', 'F', 'k']]).tekst, 'Oldefars brors kone');
  assert.equal(rekke([['p', 'K', 'k'], ...opp, ['u', 'D']]).tekst, 'Svigerfars oldefar');
  const blod = rekke([['u', 'A'], ['u', 'B'], ['u', 'C'], ['u', 'D'], ['d', 'E'], ['d', 'F'], ['d', 'G'], ['d', 'H']]);
  assert.equal(blod.tekst, 'Oldefars brors sønns sønns sønn');
  assert.equal(blod.fjern, undefined);
});
