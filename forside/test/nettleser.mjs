// Hjelp til prøvene som trenger en nettleser: en liten tjener for repoet, og Chromium fra Playwright.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROT = fileURLToPath(new URL('../../', import.meta.url));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };

export const start = async () => {
    const krev = createRequire(import.meta.url);
    let pw; for (const sted of ['playwright', process.env.PLAYWRIGHT, '/opt/node-tools/node_modules/playwright']) { try { pw = krev(sted); break; } catch { /* prøv neste */ } }
    if (!pw) throw new Error('Fant ikke Playwright. Sett PLAYWRIGHT til mappen den ligger i.');
    const tjener = http.createServer(async (q, s) => {
        let sti = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (sti.endsWith('/')) sti += 'index.html';
        try { const b = await readFile(join(ROT, sti)); s.writeHead(200, { 'content-type': TYPE[extname(sti)] || 'application/octet-stream' }); s.end(b); } catch { s.writeHead(404); s.end(); }
    });
    await new Promise(r => tjener.listen(0, r));
    const nettleser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), rot = `http://localhost:${tjener.address().port}`;
    return { nettleser, rot, slutt: async () => { await nettleser.close(); tjener.closeAllConnections(); tjener.close(); } };
};
