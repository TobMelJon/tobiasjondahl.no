// Felles for nettlesertestene: liten filtjener, Chromium, og en etterlikning av Supabase som svarer fra lokal Postgres.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { ROT } from './pg.mjs';
const { chromium: ekte } = createRequire(import.meta.url)('playwright');
/* Nettleseren i prøvene når bare denne maskinen, aldri nettet eller den ekte databasen. En proxy i miljøet går foran flagget --no-proxy-server, så den tas bort her. */
const miljo = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(https?|all|ftp)_proxy$/i.test(k)));
export const chromium = { launch: ({ args = [], ...o } = {}) => ekte.launch({ ...o, env: miljo, args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', ...args.filter((a) => !a.startsWith('--host-resolver-rules'))] }) };

const TYPER = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
/** husk: svar som GitHub Pages, der nettleseren får beholde filene i ti minutter. endre(sti, innhold) kan bytte ut en fil.
    styr.svar(sti, req, res): svarer selv når den gir true. styr.nede: ingen svar. styr.treg: svarer aldri. styr.henger: én sti som aldri får svar. styr.bytt: { '/hus/js/x.js': (tekst) => ny tekst } */
export async function tjener({ husk = false, endre = (sti, b) => b } = {}) {
  const styr = { nede: false, treg: false, henger: '', bytt: {} };
  const s = http.createServer(async (req, res) => {
    if (styr.nede) { req.socket.destroy(); return; } if (styr.treg) return;
    let sti = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (sti.endsWith('/')) sti += 'index.html'; if (sti === styr.henger) return; if (styr.svar && styr.svar(sti, req, res)) return;
    try { let b = endre(sti, await readFile(join(ROT, sti))); if (styr.bytt[sti]) b = styr.bytt[sti](String(b)); res.writeHead(200, { 'content-type': TYPER[extname(sti)] || 'application/octet-stream', 'cache-control': husk ? 'max-age=600' : 'no-store' }); res.end(b); }
    catch { res.writeHead(404); res.end('Finnes ikke'); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}/hus/`, styr, stopp: () => { s.closeAllConnections(); s.close(); } };
}

/* Service workeren er av i testene: gjennom den går kall utenom etterlikningen av Supabase. uten-nett.test.mjs tester den. */
export const MOBIL = { serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
export const PC = { serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } };

/* Ytelsesvarsel fra den programvaretegnede grafikken når bildet på Hjem leses ut av 3D-modellen. Bare akkurat dette slipper gjennom. */
const LESEVARSEL = /GL Driver Message \(OpenGL, Performance, .*GPU stall due to ReadPixels/;
/** Samler alt som havner i konsollen som feil */
export function vokt(side, feil = []) {
  side.on('pageerror', (e) => feil.push('feil: ' + e.message));
  side.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && m.text() !== 'Service Worker registration blocked by Playwright' && !LESEVARSEL.test(m.text())) feil.push(m.type() + ': ' + m.text()); });
  return feil;
}

/** Supabase for én nettleser: innlogging, funksjonskall, tabeller og filer. Koden er alltid 123456. */
export async function falskSupabase(kontekst, db, filer = new Map()) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const styr = { nede: false, kall: [] };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  await kontekst.route('https://*.supabase.co/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), sti = u.pathname;
    const svar = (status, o) => r.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(o ?? null) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (styr.nede) return r.abort('internetdisconnected');
    let uid = null; const tok = (q.headers().authorization || '').replace('Bearer ', '').split('.');
    if (tok.length === 3) uid = JSON.parse(Buffer.from(tok[1], 'base64url')).sub || null;
    const lit = (v) => (v == null ? 'null' : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''")}'`);
    styr.kall.push(q.method() + ' ' + sti);
    try {
      if (sti === '/auth/v1/otp') {
        const b = q.postDataJSON(), finnes = db.sql(`select count(*) from auth.users where email = ${lit(b.email)}`) !== '0';
        if (!finnes && !b.create_user) return svar(422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' });
        if (!finnes) db.nyBruker(b.email, false);
        return svar(200, {});
      }
      if (sti === '/auth/v1/verify') {
        const b = q.postDataJSON(); if (b.token !== '123456') return svar(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
        const id = db.sql(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where email = ${lit(b.email)} returning id`), ut = Math.floor(Date.now() / 1000) + 3600;
        const user = { id, email: b.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
        return svar(200, { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, email: b.email, role: 'authenticated', exp: ut })}.eA`, token_type: 'bearer', expires_in: 3600, expires_at: ut, refresh_token: 'r-' + id, user });
      }
      if (sti === '/auth/v1/token') {
        const id = q.postDataJSON().refresh_token.slice(2), ut = Math.floor(Date.now() / 1000) + 3600, email = db.sql(`select email from auth.users where id = ${lit(id)}`);
        return svar(200, { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, email, role: 'authenticated', exp: ut })}.eA`, token_type: 'bearer', expires_in: 3600, expires_at: ut, refresh_token: 'r-' + id, user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });
      }
      if (sti === '/auth/v1/logout') return r.fulfill({ status: 204, headers: cors });
      if (sti.startsWith('/rest/v1/rpc/')) {
        const arg = Object.entries(q.postDataJSON() || {}).map(([k, v]) => `${k} => ${lit(v)}`).join(', ');
        return svar(200, JSON.parse(db.som(uid, `select coalesce(to_json(public.${sti.split('/').pop()}(${arg})), 'null'::json)`) || 'null'));
      }
      if (sti.startsWith('/rest/v1/')) return svar(200, JSON.parse(db.som(uid, `select coalesce(json_agg(t), '[]') from (select ${u.searchParams.get('select')} from public.${sti.split('/').pop()}) t`)));
      if (sti === '/storage/v1/object/sign/hus') {
        const synlig = new Set(db.som(uid, `select name from storage.objects where bucket_id = 'hus'`).split('\n'));
        return svar(200, q.postDataJSON().paths.map((p) => (synlig.has(p) ? { path: p, error: null, signedURL: `/object/sign/hus/${p}?token=x` } : { path: p, error: 'Either the object does not exist or you do not have access to it', signedURL: null })));
      }
      if (sti === '/storage/v1/object/list/hus') return svar(200, db.som(uid, `select name from storage.objects where bucket_id = 'hus'`).split('\n').filter(Boolean).map((name) => ({ name, id: name })));
      if (sti.startsWith('/storage/v1/object/sign/hus/')) return r.fulfill({ status: 200, headers: cors, ...filer.get(sti.split('/').pop()) });
      if (sti === '/storage/v1/object/hus' && q.method() === 'DELETE') { for (const p of q.postDataJSON().prefixes) { db.som(uid, `delete from storage.objects where bucket_id = 'hus' and name = ${lit(p)}`); filer.delete(p); } return svar(200, []); }
      if (sti.startsWith('/storage/v1/object/hus/')) {
        const navn = sti.split('/').pop(), kropp = q.postDataBuffer();
        db.som(uid, `insert into storage.objects (bucket_id, name) values ('hus', ${lit(navn)})`);
        filer.set(navn, { contentType: 'image/png', body: kropp || Buffer.alloc(0) });
        return svar(200, { Key: 'hus/' + navn, path: navn });
      }
      return svar(404, { message: 'ukjent: ' + sti });
    } catch (e) {
      const m = /ERROR:\s+(.*)/.exec(e.message), t = m ? m[1] : e.message;
      return svar(/Ingen tilgang|permission denied|row-level/.test(t) ? 403 : 400, { message: t, code: /Ingen tilgang|permission denied|row-level/.test(t) ? '42501' : '22023' });
    }
  });
  return styr;
}
