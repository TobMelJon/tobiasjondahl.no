// Lokal Postgres med det av Supabase som SQL-skriptene trenger: roller, auth.users, auth.uid() og storage.
// Kjører aldri mot det ekte prosjektet. Brukes av db.test.mjs og nettleser.test.mjs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, chmodSync, chownSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const her = dirname(fileURLToPath(import.meta.url));
export const ROT = join(her, '..', '..');

const LIKNER_SUPABASE = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
-- Innloggingstjenesten i Supabase. Den spør public.bare_inviterte før en ny bruker lages, og slipper ikke forbi radreglene.
create role supabase_auth_admin nologin noinherit;
create schema auth; create schema storage;
grant usage on schema auth, storage to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
grant execute on all functions in schema auth to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid default auth.uid(), owner_id text default (auth.uid())::text, unique (bucket_id, name));
alter table storage.objects enable row level security; alter table storage.buckets enable row level security;
grant all on storage.objects, storage.buckets to anon, authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
-- Supabase gir nye tabeller og funksjoner i public åpne rettigheter; skriptene må ta dem bort selv
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

export function startPostgres() {
  const v = readdirSync('/usr/lib/postgresql').sort((a, b) => b - a)[0];
  const bin = `/usr/lib/postgresql/${v}/bin`;
  const mappe = mkdtempSync(join(tmpdir(), 'hus-pg-'));
  const rot = process.getuid() === 0;
  const uid = rot ? Number(execFileSync('id', ['-u', 'postgres'])) : process.getuid();
  const gid = rot ? Number(execFileSync('id', ['-g', 'postgres'])) : process.getgid();
  if (rot) chownSync(mappe, uid, gid);
  chmodSync(mappe, 0o755);
  const opt = { uid, gid, stdio: 'pipe', cwd: mappe };
  execFileSync(`${bin}/initdb`, ['-D', `${mappe}/data`, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8'], opt);
  execFileSync(`${bin}/pg_ctl`, ['-D', `${mappe}/data`, '-w', '-l', `${mappe}/logg`, '-o', `-k ${mappe} -c listen_addresses=''`, 'start'], { ...opt, stdio: 'ignore' });
  const args = ['-h', mappe, '-U', 'postgres', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'];
  /** Kjører SQL og gir teksten tilbake. Kaster ved feil. */
  const sql = (tekst) => {
    try { return execFileSync('psql', [...args, '-f', '-'], { input: tekst, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).trim(); }
    catch (e) { throw new Error(String(e.stderr || e.message).trim()); }
  };
  const fil = (sti) => { execFileSync('psql', [...args, '-f', sti], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }); };
  const sesjon = () => spawn('psql', args, { stdio: ['pipe', 'pipe', 'pipe'] });
  sql(LIKNER_SUPABASE);
  return {
    sql, fil, sesjon,
    /** Kjører som en innlogget bruker (uid) eller uinnlogget (null) */
    som(uid, tekst) {
      const claims = uid ? JSON.stringify({ sub: uid, role: 'authenticated' }) : '';
      return sql(`begin; set local role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claims', '${claims}', true) \\g /dev/null\n${tekst}\n;commit;`);
    },
    nyBruker(epost, bekreftet = true) {
      return sql(`insert into auth.users (email, email_confirmed_at) values ('${epost}', ${bekreftet ? 'now()' : 'null'}) returning id;`);
    },
    stopp() {
      execFileSync(`${bin}/pg_ctl`, ['-D', `${mappe}/data`, '-m', 'immediate', 'stop'], { ...opt, stdio: 'ignore' });
      rmSync(mappe, { recursive: true, force: true });
    }
  };
}
