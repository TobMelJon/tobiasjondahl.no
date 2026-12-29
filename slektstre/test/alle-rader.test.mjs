// node --test slektstre/test/alle-rader.test.mjs
// Mot en etterliknet PostgREST. Aldri mot den ekte databasen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hentAlle } from '../js/alle-rader.js';

/** Slik det var før: én side om gangen */
async function enOgEn(lag) {
  const alle = [];
  let totalt = null;
  for (;;) {
    const svar = await lag({ count: 'exact' }).range(alle.length, alle.length + 999);
    if (svar.error) return svar;
    if (totalt === null) totalt = svar.count;
    alle.push(...svar.data);
    if (!svar.data.length || (totalt != null ? alle.length >= totalt : svar.data.length < 1000)) return { data: alle, error: null };
  }
}

/** `feil`: hvor mange ganger siden som begynner der, feiler. `maks`: høyst så mange rader i et svar. */
function base(antall, { telling = true, feil = {}, maks = 1000, borteEtterForste = 0 } = {}) {
  const rader = Array.from({ length: antall }, (_, i) => ({ id: `r${i}` }));
  const igjen = { ...feil };
  const b = { kall: [], tellinger: 0, samtidig: 0, mest: 0 };
  b.lag = (valg = {}) => ({
    async range(fra, til) {
      b.kall.push(fra);
      if (valg.count) b.tellinger++;
      b.mest = Math.max(b.mest, ++b.samtidig);
      // Senere sider svarer først, så rekkefølgen ikke kan komme av hvem som ble ferdig
      await new Promise((r) => setTimeout(r, Math.max(1, 12 - fra / 1000)));
      b.samtidig--;
      if (igjen[fra] > 0) { igjen[fra]--; return { data: null, count: null, error: { message: 'Feil', code: '500' } }; }
      const synlige = fra && borteEtterForste ? rader.slice(0, antall - borteEtterForste) : rader;
      if (fra && fra > synlige.length) return { data: null, count: null, error: { message: 'Range', code: 'PGRST103' } };
      return { data: synlige.slice(fra, Math.min(til + 1, fra + maks)), count: valg.count && telling ? antall : null, error: null };
    }
  });
  return b;
}

for (const antall of [0, 999, 1000, 1001, 2000, 3044, 9500]) {
  for (const valg of [{}, { telling: false }, { maks: 400 }]) {
    test(`${antall} rader ${JSON.stringify(valg)}: samme svar som én og én`, async () => {
      if (valg.telling === false && valg.maks) return;
      const b = base(antall, valg);
      const svar = await hentAlle(b.lag);
      assert.deepEqual(svar, await enOgEn(base(antall, valg).lag));
      assert.equal(svar.data.length, antall);
      assert.ok(b.mest <= 4);
      assert.equal(b.tellinger, 1);
    });
  }
}

test('resten hentes samtidig, høyst fire om gangen, og hver side bare én gang', async () => {
  const b = base(9500);
  await hentAlle(b.lag);
  assert.equal(b.mest, 4);
  assert.deepEqual(b.kall, [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000]);
});

test('uten telling: én om gangen, som før', async () => {
  const b = base(3044, { telling: false });
  await hentAlle(b.lag);
  assert.equal(b.mest, 1);
});

test('en side som feiler én gang, prøves igjen', async () => {
  const b = base(3044, { feil: { 2000: 1 } });
  assert.deepEqual(await hentAlle(b.lag), await enOgEn(base(3044).lag));
  assert.deepEqual(b.kall.filter((x) => x === 2000), [2000, 2000]);
});

test('en side som fortsetter å feile, gir feilen og ikke en halv liste', async () => {
  const svar = await hentAlle(base(3044, { feil: { 1000: 9 } }).lag);
  assert.equal(svar.error.message, 'Feil');
  assert.equal(svar.data, null);
});

test('feiler første side, kommer feilen med en gang, som før', async () => {
  const b = base(3044, { feil: { 0: 1 } });
  assert.equal((await hentAlle(b.lag)).error.message, 'Feil');
  assert.deepEqual(b.kall, [0]);
});

test('rader som blir borte underveis, gir samme liste som før', async () => {
  const valg = { borteEtterForste: 5 };
  assert.deepEqual(await hentAlle(base(3044, valg).lag), await enOgEn(base(3044, valg).lag));
});
