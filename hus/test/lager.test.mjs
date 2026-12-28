// Fletting og kø, uten nettleser: node hus/test/lager.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { flett, like } from '../js/flett.js';
import { Lager } from '../js/lager.js';
import { demoData } from '../js/demo-data.js';

/* Liten server med samme regler som hus_skriv/hus_hent */
function server() {
  const r = new Map(); let nr = 0, borte = []; const k = (o) => o.samling + '/' + o.id;
  const s = {
    nede: false, nekt: null, antall: 0, rader: r,
    async hent(siden) { if (s.nede) throw Object.assign(new Error('nede'), { kode: 'nett' }); return structuredClone({ siste: nr, rader: [...r.values()].filter((x) => x.versjon > siden), slettet: siden ? borte.filter((x) => x.versjon > siden && !r.has(k(x))) : [] }); },
    async skriv(ops) {
      s.antall++; if (s.nede) throw Object.assign(new Error('nede'), { kode: 'nett' }); if (s.nekt) throw s.nekt; ops = structuredClone(ops);
      const konf = ops.filter((o) => ((r.get(k(o)) || {}).versjon || 0) !== o.versjon).map((o) => r.get(k(o)) || { samling: o.samling, id: o.id, data: null, versjon: nr });
      if (konf.length) return structuredClone({ ok: false, konflikter: konf });
      const rader = ops.map((o) => { nr++; if (o.data) r.set(k(o), { samling: o.samling, id: o.id, data: o.data, versjon: nr, av: 'x' }); else { r.delete(k(o)); borte.push({ samling: o.samling, id: o.id, versjon: nr }); } return { samling: o.samling, id: o.id, versjon: nr }; });
      if (s.mistSvar) { s.mistSvar = false; throw Object.assign(new Error('mistet'), { kode: 'nett' }); }
      return { ok: true, rader };
    }
  };
  return s;
}
async function klient(srv, svar = 'min', ko = null) {
  const S = {}, feil = [], spurt = [];
  const l = new Lager({ api: srv, ko, vedRad: (c, id, d) => { if (d) S[c + '/' + id] = d; else delete S[c + '/' + id]; }, sporOm: async (q) => { spurt.push(q); return svar; }, vedFeil: (e) => feil.push(e) });
  await l.start();
  return { l, S, feil, spurt, sett: (id, d, g) => l.skriv('rom', id, d, g === undefined ? S['rom/' + id] : g) };
}

test('flett: ulike felt slås sammen, samme felt er konflikt, lister med id slås sammen', () => {
  assert.deepEqual(flett({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 3 }), { data: { a: 2, b: 3 }, konflikter: [] });
  assert.deepEqual(flett({ a: 1 }, { a: 2 }, { a: 3 }).konflikter, ['a']);
  assert.deepEqual(flett({ a: 1, b: 1 }, { a: 1 }, { a: 2, b: 1 }), { data: { a: 2 }, konflikter: [] }, 'fjernet felt forblir fjernet');
  const L = (...x) => ({ logg: x.map((i) => ({ id: i, t: i })) });
  assert.deepEqual(flett(L('1', '2'), L('1', '2', 'min'), L('2', 'deres')).data.logg.map((x) => x.id), ['2', 'deres', 'min']);
  assert.deepEqual(flett({ logg: [{ id: '1', t: 'a' }] }, { logg: [] }, { logg: [{ id: '1', t: 'b' }] }).konflikter, ['logg']);
  assert.ok(like({ a: 1, b: [1, { c: null }] }, { b: [1, {}], a: 1 }));
});

test('to klienter: endringer i samme rad flettes uten at noe går tapt', async () => {
  const srv = server(), a = await klient(srv), b = await klient(srv);
  a.sett('stue', { navn: 'Stue', notat: '' }); await a.l.ferdig(); await b.l.oppdater();
  a.sett('stue', { navn: 'Stue', notat: 'fra A' }); await a.l.ferdig();
  b.sett('stue', { navn: 'Stua', notat: '' }); await b.l.ferdig(); await a.l.oppdater();
  assert.deepEqual(a.S['rom/stue'], { navn: 'Stua', notat: 'fra A' }); assert.deepEqual(b.S, a.S); assert.equal(b.spurt.length, 0);
});

test('samme felt: den som lagrer sist blir spurt, og svaret følges', async () => {
  for (const [svar, fasit] of [['min', 'B'], ['deres', 'A']]) {
    const srv = server(), a = await klient(srv), b = await klient(srv, svar);
    a.sett('x', { navn: '0', etasje: 'e' }); await a.l.ferdig(); await b.l.oppdater();
    a.sett('x', { navn: 'A', etasje: 'e' }); await a.l.ferdig();
    b.sett('x', { navn: 'B', etasje: 'ny' }); await b.l.ferdig();
    assert.deepEqual(b.spurt[0].felt, ['navn']);
    assert.deepEqual(srv.rader.get('rom/x').data, { navn: fasit, etasje: 'ny' });
    assert.deepEqual(b.S['rom/x'], srv.rader.get('rom/x').data);
  }
});

test('skjema åpnet før den andre lagret: bygger på det du så, ikke på det som kom etterpå', async () => {
  const srv = server(), a = await klient(srv), b = await klient(srv);
  a.sett('x', { navn: '0', notat: '' }); await a.l.ferdig(); await b.l.oppdater();
  const saa = b.S['rom/x'];
  a.sett('x', { navn: '0', notat: 'A' }); await a.l.ferdig(); await b.l.oppdater();
  b.sett('x', { navn: 'B', notat: '' }, saa); assert.deepEqual(b.S['rom/x'], { navn: 'B', notat: 'A' });
  await b.l.ferdig(); assert.deepEqual(srv.rader.get('rom/x').data, { navn: 'B', notat: 'A' });
});

test('slettet av den andre, og sletting av noe den andre har endret: du blir spurt', async () => {
  const srv = server(), a = await klient(srv), b = await klient(srv, 'min'), c = await klient(srv, 'deres');
  for (const i of ['x', 'y', 'z']) a.sett(i, { navn: '0' }); await a.l.ferdig(); await b.l.oppdater(); await c.l.oppdater();
  a.sett('x', null); a.sett('y', { navn: 'A' }); a.sett('z', { navn: 'A' }); await a.l.ferdig();
  b.sett('x', { navn: 'B' }); await b.l.ferdig(); assert.equal(b.spurt[0].type, 'slettet'); assert.equal(srv.rader.get('rom/x').data.navn, 'B');
  b.sett('y', null); await b.l.ferdig(); assert.equal(b.spurt[1].type, 'sletter'); assert.ok(!srv.rader.has('rom/y'));
  c.sett('z', null); await c.l.ferdig(); assert.equal(c.S['rom/z'].navn, 'A');
});

test('flere endringer på rad mens den andre lagrer: ingenting tapes', async () => {
  const srv = server(), a = await klient(srv), b = await klient(srv);
  a.sett('x', { a: 0, b: 0, c: 0 }); await a.l.ferdig(); await b.l.oppdater();
  a.sett('x', { a: 1, b: 0, c: 0 }); await a.l.ferdig();
  b.sett('x', { ...b.S['rom/x'], b: 1 }); await null; await null; b.sett('x', { ...b.S['rom/x'], c: 1 });
  await b.l.ferdig(); assert.deepEqual(srv.rader.get('rom/x').data, { a: 1, b: 1, c: 1 });
});

test('uten nett: køen huskes, overlever omstart og sendes én gang', async () => {
  const srv = server(); let boks = []; const ko = { les: async () => structuredClone(boks), skriv: (k) => { boks = structuredClone(k); } };
  const a = await klient(srv, 'min', ko); srv.nede = true;
  a.sett('x', { navn: 'kjeller' }); assert.equal(await a.l.ferdig(), false); assert.equal(a.l.status(), 'venter'); assert.equal(a.S['rom/x'].navn, 'kjeller'); assert.equal(boks.length, 1);
  a.l.stopp(); srv.nede = false; srv.mistSvar = true;
  const b = await klient(srv, 'min', ko); assert.equal(b.S['rom/x'].navn, 'kjeller'); await b.l.ferdig(); b.l.prov(); assert.equal(await b.l.ferdig(), true);
  assert.equal(srv.rader.get('rom/x').versjon, 1, 'svaret som ble borte, gir ikke dobbel lagring'); assert.equal(boks.length, 0); assert.equal(b.spurt.length, 0); b.l.stopp();
});

test('avvist lagring: visningen går tilbake til det som er lagret, og du får beskjed', async () => {
  const srv = server(), a = await klient(srv); a.sett('x', { navn: '0' }); await a.l.ferdig();
  srv.nekt = Object.assign(new Error('Ingen tilgang'), { kode: 'tilgang' }); a.sett('x', { navn: '1' }); a.sett('y', { navn: '1' }); await a.l.ferdig();
  assert.equal(a.S['rom/x'].navn, '0'); assert.equal(a.S['rom/y'], undefined); assert.equal(a.feil.length, 1);
});

test('eksempelhuset henger sammen', () => {
  const D = demoData(), finnes = (c, id) => !id || !!D[c][id];
  for (const p of Object.values(D.punkter)) assert.ok(finnes('rom', p.romId) && finnes('kurser', p.kursId), p.navn);
  for (const k of Object.values(D.kurser)) assert.ok(D.skap[k.skapId]);
  for (const n of Object.values(D.nett)) assert.ok(finnes('nett', n.forelderId) && finnes('rom', n.romId));
  for (const c of ['saker', 'vedlikehold', 'nettmal', 'dokumenter']) for (const x of Object.values(D[c])) assert.ok(finnes('rom', x.romId), JSON.stringify(x));
  for (const [id, a] of Object.entries(D.apninger)) {
    const rom = Object.values(D.rom).filter((r) => r.plan && r.etasje === a.etasje);
    const paa = rom.some(({ plan: p }) => { const h = p.hjorner || [[p.x, p.y], [p.x + p.b, p.y], [p.x + p.b, p.y + p.d], [p.x, p.y + p.d]]; return h.some(([x1, y1], i) => { const [x2, y2] = h[(i + 1) % h.length]; const inni = (v, s, t) => v >= Math.min(s, t) - 1e-9 && v <= Math.max(s, t) + 1e-9; return x1 === x2 ? a.x1 === x1 && a.x2 === x1 && inni(a.y1, y1, y2) && inni(a.y2, y1, y2) : a.y1 === y1 && a.y2 === y1 && inni(a.x1, x1, x2) && inni(a.x2, x1, x2); }); });
    assert.ok(paa, 'åpning ' + id + ' ligger på en vegg');
  }
});
