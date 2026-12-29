/* Måler ping og nedlasting mot nettsidens egne filer i nettest/. De står ikke i sw.js, så de hentes alltid over nettet.
   Opplasting kan ikke måles, for nettsiden tar ikke imot noe. Taket per test holder trafikken nede: GitHub Pages tåler rundt 100 GB i måneden. */
(() => {
'use strict';
const SV = window.SV;
const G = { ping: 10, pingFrist: 3000, tid: 5000, frist: 8000, tak: 80e6, samtidig: 4, start: 1000 };
/* no-store holder nettleserens mellomlager utenfor. Adressene er faste, så GitHub kan svare fra tjeneren nærmest huset; en ny adresse hver gang kunne gjort pingen for høy. */
const adr = f => new URL('nettest/' + f, document.baseURI).href;
/* Som AbortSignal.any, som eldre nettlesere mangler */
const enAv = (...l) => { const av = new AbortController(); for (const s of l) { if (s.aborted) av.abort(s.reason); else s.addEventListener('abort', () => av.abort(s.reason), { once: true, signal: av.signal }); } return av.signal; };
const midten = l => { const s = [...l].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; }, rund = x => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
const hent = async (f, signal) => { const s = await fetch(adr(f), { cache: 'no-store', signal }); if (!s.ok) throw new Error('svar ' + s.status); return s; };
/** Midterste svartid av flere små hentinger. Den første teller ikke, for den setter opp forbindelsen. ujevn: to eller flere svar som er langt tregere enn de beste. */
async function ping(signal) {
  const t = []; for (let i = 0; i < G.ping; i++) { const fra = performance.now(), s = await hent('ping.txt', enAv(signal, AbortSignal.timeout(G.pingFrist))); await s.text(); if (i) t.push(performance.now() - fra); }
  t.sort((a, b) => a - b); const lav = t[0], hoy = t[t.length - 2]; return { ms: rund(midten(t)), lav: Math.round(lav), hoy: Math.round(hoy), ujevn: hoy - lav > Math.max(15, midten(t) * 0.6) };
}
/** Flere strømmer samtidig. Det som kommer, telles og kastes. Stopper på tid eller mengde, og regner farten uten den første biten, der farten bygger seg opp. */
async function ned(signal, vis) {
  const av = new AbortController(), alt = enAv(signal, av.signal), prover = []; let sum = 0, start = 0, feil = null, ferdig = false, sist = 0;
  const stopp = () => { ferdig = true; av.abort(); }; let ur = setTimeout(stopp, G.frist);
  const fart = () => { const slutt = prover[prover.length - 1], fra = start + Math.min(G.start, (slutt[0] - start) * 0.3), a = prover.find(p => p[0] >= fra); return slutt[0] > a[0] ? (slutt[1] - a[1]) * 8 / (slutt[0] - a[0]) / 1000 : 0; };
  const strom = async nr => {
    while (!ferdig) {
      const les = (await hent('last.bin?' + nr, alt)).body.getReader();
      for (;;) {
        const { done, value } = await les.read(); if (done || ferdig) break; const naa = performance.now(); if (!start) { start = naa; clearTimeout(ur); ur = setTimeout(stopp, G.tid); }
        sum += value.length; prover.push([naa, sum]); if (vis && naa - sist > 300 && naa - start > 300) { sist = naa; vis(rund(fart())); } if (sum >= G.tak) stopp();
      }
    }
  };
  try { await Promise.all(Array.from({ length: G.samtidig }, (_, nr) => strom(nr).catch(e => { if (!ferdig && !feil) { feil = e; av.abort(); } }))); } finally { clearTimeout(ur); }
  signal.throwIfAborted(); if (feil) throw feil; const f = prover.length > 1 ? fart() : 0; if (!f) throw new Error('ingen data'); return { mbps: rund(f), mengde: sum };
}
SV.nettest = { grenser: G, ping, ned };
})();
