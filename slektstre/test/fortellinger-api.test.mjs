// node --test slektstre/test/fortellinger-api.test.mjs
// Mot en etterliknet PostgREST. Aldri mot den ekte databasen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SupabaseApi } from '../js/api-supabase.js';
import { iRekkefolge } from '../js/fortellingsdata.js';

const klient = (svar, kall = []) => ({
  from(tabell) {
    kall.push(tabell);
    const k = { select: () => k, order: () => k, range: async () => svar };
    return k;
  }
});
const rad = (id, nr, mer = {}) => ({ id, nr, tittel: `T${nr}`, ingress: null, tekst: 'x', bilde_id: null, bildefokus: null, steder: null, fra: 1900, til: 1910, personer: ['p1'], klar: true, endret: 'nå', ...mer });

test('radene får navnene siden bruker', async () => {
  const kall = [];
  const [f] = await new SupabaseApi(klient({ data: [rad('sildeaar', 1, { bilde_id: 'v1', bildefokus: 'topp' })], count: 1, error: null }, kall)).hentFortellinger();
  assert.deepEqual(kall, ['fortellinger']);
  assert.equal(f.bilde, 'v1');
  assert.equal(f.bildefokus, 'topp');
  assert.deepEqual(f.steder, [], 'uten steder blir det en tom liste');
  assert.deepEqual(f.personer, ['p1']);
  assert.equal(iRekkefolge([f]).length, 1);
});

test('finnes ikke tabellen, er lista tom og resten av siden virker', async () => {
  for (const code of ['42P01', 'PGRST205']) assert.deepEqual(await new SupabaseApi(klient({ data: null, error: { code, message: 'finnes ikke' } })).hentFortellinger(), []);
});

test('andre feil sies fra om', async () => {
  await assert.rejects(new SupabaseApi(klient({ data: null, error: { code: '42501', message: 'permission denied' } })).hentFortellinger());
});

test('databasen viser en fortelling bare for dem som kan se alle i den, og bare admin skriver', () => {
  const sql = readFileSync(new URL('../supabase/oppsett.sql', import.meta.url), 'utf8');
  assert.match(sql, /alter table public\.fortellinger\s+enable row level security/);
  assert.match(sql, /cardinality\(personer\) > 0 and personer <@ \(select public\.synlige_ider\(\)\)/);
  assert.match(sql, /"admin styrer fortellinger" on public\.fortellinger\s+for all to authenticated using \(public\.er_admin\(\)\) with check \(public\.er_admin\(\)\)/);
  assert.match(sql, /public\.fortellinger from anon/);
});
