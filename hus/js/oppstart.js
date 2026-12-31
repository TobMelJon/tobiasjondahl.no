// Starter appen: velger datakilde, slipper inn den som har tilgang, og holder dataene ferske.
import { lagApi, vilHaDemo } from './api.js';
import { Lager, koLager, frist, iKoTotalt } from './lager.js';
import { lesKopi, skrivKopi, slettKopier } from './kopi.js';
import { brukFiler, venterFiler, glemFiler, sendFiler } from './filer.js';
import { sporOm, settNavn } from './endringer.js';
import { brukInnstillinger, friskOpp } from './innstillinger.js';
import { hvem as homeyFor, glemHomey } from './smart.js';
import './import.js';
import './tre-d.js';
import './kartlegg.js';
import './ute.js';
import './malestokk.js';
import './smartside.js';
import './hjembilde.js';
import './mobler.js';
import './utskrift.js';
import './handverker.js';
import './husbok.js';
import './lapper.js';
import './bilder.js';
import './hvor.js';
import './runde.js';
import './sak.js';
import './prosjekt.js';
import './gjore.js';
import './vann.js';
import './aarshjul.js';
import { innlogging, ingenTilgang, ikkeKontakt } from './innlogging.js';

const SV = window.SV, { ui } = SV;
const HENT_HVERT = 20000;
const invitert = new URLSearchParams(location.search).has('invitert');
let api = null, lager = null, runde = 0, klokke = 0;

/* Innloggingen skjer bare med koden i e-posten, aldri med en lenke. Står det en innlogging eller en feil fra en lenke i
   adressen (#access_token=... eller #error=...), tas den bort uten å bli brukt, og teksten i den vises aldri. */
let melding = '';
{
  const FRA_LENKE = ['access_token', 'refresh_token', 'error', 'error_code', 'error_description', 'expires_in', 'expires_at', 'token_type', 'provider_token', 'provider_refresh_token', 'sb'];
  const hash = new URLSearchParams(location.hash.replace(/^#/, '')), sok = new URLSearchParams(location.search), fraLenke = (p) => FRA_LENKE.slice(0, 5).some((n) => p.has(n));
  if (fraLenke(hash) || fraLenke(sok)) {
    for (const n of FRA_LENKE) sok.delete(n);
    const rest = sok.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + (fraLenke(hash) ? '' : location.hash));
    melding = 'Lenken virket ikke. Logg inn med koden i e-posten.';
  }
}

function vis(skjerm) { ui.mode = 'stengt'; ui.skjerm = skjerm; SV.render(); }

function steng() {
  runde++;
  clearInterval(klokke);
  if (lager) lager.stopp();
  lager = null; SV.kobleTil(null); SV.tomAlt(); brukFiler(null); homeyFor(null);
  for (const id of ['dlg', 'spor']) { const d = document.getElementById(id); if (id === 'spor') d.replaceChildren(); if (d.open) d.close(); }
}

async function start() {
  steng();
  const min = runde, avbrutt = () => min !== runde;
  ui.mode = 'starter'; ui.skjerm = null; SV.render();
  try {
    if (!api) { api = await lagApi(); api.paaInnloggingEndret(start); }
    /* Er det en kopi her og serveren ikke svarer, åpnes den. Uten kopi er det ingenting å vise. */
    const lokal = api.lokalBruker ? api.lokalBruker() : null, kopi = lokal && await lesKopi(lokal.id);
    let utenNett = !!kopi && navigator.onLine === false;
    const spor = async (kall, ellers) => {
      if (!kopi) return kall();
      if (!utenNett) try { return await frist(kall(), 6000); } catch (e) { if (e.kode !== 'nett') throw e; utenNett = true; }
      return ellers;
    };
    const bruker = await spor(() => api.hentBruker(), lokal); if (avbrutt()) return;
    if (!api.erDemo) await slettKopier(bruker ? bruker.id : ''); if (avbrutt()) return;
    if (!bruker) { vis(innlogging({ api, invitert, melding, ferdig: async () => { if (!avbrutt()) await start(); } })); return; }
    const ko = koLager(bruker.id);
    const loggUt = async () => {
      if (((lager && !await lager.ferdig()) || await venterFiler()) && !confirm('Noe er ikke sendt ennå, og blir borte hvis du logger ut nå. Logge ut likevel?')) return;
      /* Den som logger ut, forlater enheten: da skal heller ikke Homey-nøkkelen eller adressen fra utskriften ligge igjen her */
      steng(); ko.tom(); await slettKopier(); await glemFiler(bruker.id); SV.glemHusbilde(); glemHomey(); SV.glemUtskrift(); await api.loggUt(); start();
    };
    const meg = await spor(() => api.start(), kopi && { rolle: kopi.rolle }); if (avbrutt()) return;
    if (!meg || !meg.rolle) { await slettKopier(); SV.glemHusbilde(); vis(ingenTilgang({ epost: bruker.epost, provIgjen: start, loggUt })); return; }

    ui.readOnly = meg.rolle === 'leser'; ui.demo = api.erDemo;
    homeyFor(api.erDemo ? null : bruker.id, meg.rolle !== 'leser'); // eksempelhuset har ingen innlogging, og får aldri bruke nøkkelen
    brukFiler(api, bruker.id);
    let folk = new Map();
    const hentTilgang = async () => { const t = await api.hentTilgang(); folk = new Map(t.medlemmer.map((m) => [m.brukerId, m.epost])); return t; };
    settNavn((id) => (id === bruker.id ? 'Du' : folk.get(id)));
    lager = new Lager({
      api, ko, sporOm,
      kopi: api.erDemo ? null : { fra: kopi && { ...kopi, utenNett }, skriv: (k) => skrivKopi(bruker.id, { rolle: meg.rolle, ...k }) },
      /* rollen kom fra kopien, så den sjekkes når nettet er tilbake */
      vedKontakt: () => { if (utenNett) api.start().then((m) => { utenNett = false; if (!avbrutt() && (!m || m.rolle !== meg.rolle)) start(); }, () => {}); },
      vedRad: SV.settRad,
      vedStatus: () => { SV.renderChrome(); if (lager && lager.status() === 'lagret') friskOpp(); },
      vedFlett: () => SV.toast('Slått sammen med en endring fra en annen.'),
      vedFeil: (e) => {
        if (avbrutt()) return;
        if (e.kode === 'innlogging' || e.kode === 'utestengt') { start(); return; }
        SV.toast(e.kode === 'tilgang' ? 'Ikke lagret: du kan bare lese her.' : 'Ikke lagret: ' + e.message);
      }
    });
    brukInnstillinger({ api, lager, bruker, meg, loggUt, hentTilgang });
    const l = lager;
    await l.start(); if (avbrutt()) return;
    SV.kobleTil(l);
    if (!api.erDemo) hentTilgang().then(() => friskOpp(), () => {});
    ui.mode = 'klar'; ui.skjerm = null; SV.ruteFraHash(); SV.render();
    klokke = setInterval(() => { if (!document.hidden) l.oppdater(); }, HENT_HVERT);
    if (api.lytt && !api.lytter) { api.lytter = true; api.lytt(() => { if (lager) lager.oppdater(); }); }
  } catch (e) {
    if (avbrutt()) return;
    const n = iKoTotalt();
    vis(ikkeKontakt({ tekst: e.kode === 'nett' ? 'Får ikke kontakt med serveren. Sjekk nettet og prøv igjen.' + (n ? ` ${n === 1 ? 'Én endring' : n + ' endringer'} ligger trygt her og sendes når du er inne igjen.` : '') : e.message || 'Noe gikk galt.', provIgjen: start }));
    if (e.kode === 'nett') addEventListener('online', () => { if (!avbrutt()) start(); }, { once: true });
  }
}
const friskt = () => { if (lager && !document.hidden) lager.oppdater(); };
document.addEventListener('visibilitychange', friskt);
addEventListener('focus', friskt);
addEventListener('online', () => { if (lager) lager.prov(); sendFiler(); friskt(); });

// Lenkene i appen beholder ?demo, siden de bare bytter det bak #
document.title = vilHaDemo() ? 'Eksempelhuset' : 'Huset';
start();
