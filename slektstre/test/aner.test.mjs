// «Bare aner»: grenene holder seg på hver sin side. Alle personer er oppdiktet. Kjøres med: node --test slektstre/test/aner.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { byggSlekt } from '../js/relasjoner.js';
import { fyllUt } from '../js/person.js';
import { aner, beregnOppsett, grenerAv } from '../js/tre.js';

/** Et anetre der hver gren er smal nederst og bred øverst. `gaar` sier om en ane har foreldre: vei er «» for den i midten, så «f»/«m» for hvert ledd. */
function lag(gaar, ekstra = []) {
  const personer = [];
  const rel = [];
  const ny = (vei) => {
    personer.push(fyllUt({ id: `p${vei}`, fornavn: `N${vei || 'meg'}`, etternavn: `Oppdiktet${vei.slice(0, 2)}`, kjonn: vei.endsWith('m') ? 'k' : 'm', fodt: String(1990 - 30 * vei.length) }));
    if (gaar(vei)) for (const s of ['f', 'm']) {
      ny(vei + s);
      rel.push({ id: `r${vei}${s}`, type: 'forelder', fra: `p${vei}${s}`, til: `p${vei}`, variant: 'biologisk' });
    }
  };
  ny('');
  return byggSlekt(personer, [...rel, ...ekstra]);
}
const legg = (slekt, valg = {}) => beregnOppsett(slekt, 'p', aner(slekt, 'p', valg).synlig, null, { egenPlass: true });
/** Par der farens og morens forfedre står om hverandre, uten dem som går igjen på begge sider */
function blandede(slekt, pos) {
  const under = (id) => { const s = new Set([id]); for (const x of s) for (const f of slekt.foreldre(x)) if (pos.has(f)) s.add(f); return s; };
  return [...pos.keys()].filter((id) => {
    const f = slekt.foreldre(id).filter((x) => pos.has(x)).sort((a, b) => pos.get(a).x - pos.get(b).x);
    if (f.length < 2) return false;
    const [a, b] = f.map(under);
    return Math.max(...[...a].filter((x) => !b.has(x)).map((x) => pos.get(x).x)) >= Math.min(...[...b].filter((x) => !a.has(x)).map((x) => pos.get(x).x));
  });
}
const ingenOppaaHverandre = (pos) => {
  const rader = new Map();
  for (const n of pos.values()) rader.set(n.gen, [...(rader.get(n.gen) || []), n.x]);
  for (const [gen, xs] of rader) xs.sort((a, b) => a - b).forEach((x, i) => assert.ok(!i || x - xs[i - 1] >= 191, `ledd ${gen}: ${x - xs[i - 1]}`));
};
// Farfars slekt går langt opp og blir bred, farmors stopper tidlig: da la den ene seg inn over den andre
const skjev = (vei) => vei.length < 2 || (vei.startsWith('ff') && vei.length < 6) || (vei.startsWith('mm') && vei.length < 5) || (vei.startsWith('fm') && vei.length < 3);

test('ingen gren går inn over en annen, i noe ledd', () => {
  for (const gaar of [skjev, (v) => v.length < 6, (v) => v.length < 3 || (v.length < 7 && /m$/.test(v))]) {
    const slekt = lag(gaar), pos = legg(slekt);
    assert.deepEqual(blandede(slekt, pos), []);
    ingenOppaaHverandre(pos);
  }
  const slekt = lag(skjev), synlig = aner(slekt, 'p').synlig;
  assert.ok(blandede(slekt, beregnOppsett(slekt, 'p', synlig)).length > 0, 'prøven fanger feilen den er laget for');
});

test('barnet står under skillet mellom farens og morens slekt', () => {
  const slekt = lag(skjev), pos = legg(slekt), x = (id) => pos.get(id).x;
  for (const id of ['p', 'pf', 'pm']) for (const n of pos.keys()) {
    if (n.startsWith(`${id}f`)) assert.ok(x(n) < x(id), `${n} til venstre for ${id}`);
    if (n.startsWith(`${id}m`)) assert.ok(x(n) > x(id), `${n} til høyre for ${id}`);
  }
});

test('fire grener med hver sin farge, fra venstre mot høyre, og alle over foreldrene hører til én', () => {
  const slekt = lag(skjev), pos = legg(slekt), g = grenerAv(slekt, 'p', pos);
  assert.deepEqual(g.map((x) => x.id), ['pff', 'pfm', 'pmf', 'pmm']);
  assert.equal(new Set(g.map((x) => x.farge)).size, 4);
  g.forEach((x, i) => assert.ok(!i || x.fra > g[i - 1].til));
  assert.equal(g.reduce((n, x) => n + x.ider.size, 0), pos.size - 3);
});

test('mangler besteforeldre på den ene siden, blir forelderen sin egen gren', () => {
  const slekt = lag((v) => v === '' || v.startsWith('f') && v.length < 4), g = grenerAv(slekt, 'p', legg(slekt));
  assert.deepEqual(g.map((x) => x.id), ['pff', 'pfm', 'pm']);
  const bare = lag((v) => v === ''); assert.deepEqual(grenerAv(bare, 'p', legg(bare)).map((x) => x.id), ['pf', 'pm']);
  const ingen = lag(() => false); assert.deepEqual(grenerAv(ingen, 'p', legg(ingen)), []);
});

test('bare farssiden: grenene er de fire oldeforeldrene der', () => {
  const slekt = lag((v) => v.length < 5), g = grenerAv(slekt, 'p', legg(slekt, { via: 'pf' }));
  assert.deepEqual(g.map((x) => x.id), ['pfff', 'pffm', 'pfmf', 'pfmm']);
});

test('en som går igjen på begge sider, står ett sted og hører til én gren', () => {
  // farfars far er også mormors far
  const slekt0 = lag((v) => v.length < 4);
  const personer = [...slekt0.byId.values()].filter((p) => !p.id.startsWith('pmmf'));
  const rel = personer.flatMap((p) => slekt0.foreldre(p.id).map((f) => ({ id: `${f}-${p.id}`, type: 'forelder', fra: f === 'pmmf' ? 'pfff' : f, til: p.id, variant: 'biologisk' })));
  const slekt = byggSlekt(personer, rel), pos = legg(slekt), g = grenerAv(slekt, 'p', pos);
  assert.equal(pos.size, personer.length); assert.equal(g.filter((x) => x.ider.has('pfff')).length, 1); ingenOppaaHverandre(pos);
  g.forEach((x, i) => assert.ok(!i || x.fra > g[i - 1].til, 'flatene ligger ikke over hverandre'));
});
