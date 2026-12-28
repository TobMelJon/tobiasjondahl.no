// Starter appen: velger datakilde, slipper inn den som har tilgang, og holder dataene ferske.
import { lagApi, vilHaDemo } from './api.js';
import { Lager, koLager } from './lager.js';
import { brukFiler, venterFiler, glemFiler, sendFiler } from './filer.js';
import { sporOm, settNavn } from './endringer.js';
import { brukInnstillinger, friskOpp } from './innstillinger.js';
import './import.js';
import './tre-d.js';
import './kartlegg.js';
import './ute.js';
import './malestokk.js';
import { innlogging, ingenTilgang, ikkeKontakt } from './innlogging.js';

const SV = window.SV, { ui } = SV;
const HENT_HVERT = 20000;
const invitert = new URLSearchParams(location.search).has('invitert');
let api = null, lager = null, runde = 0, klokke = 0;

/* En utgått lenke fra e-posten kommer tilbake med feilen i adressen */
let melding = '';
if (/[#&]error(_code)?=/.test(location.hash)) { melding = 'Lenken i e-posten er brukt eller har gått ut. Be om en ny kode.'; history.replaceState(null, '', location.pathname + location.search); }

function vis(skjerm) { ui.mode = 'stengt'; ui.skjerm = skjerm; SV.render(); }

function steng() {
  runde++;
  clearInterval(klokke);
  if (lager) lager.stopp();
  lager = null; SV.kobleTil(null); SV.tomAlt(); brukFiler(null);
  for (const id of ['dlg', 'spor']) { const d = document.getElementById(id); if (id === 'spor') d.replaceChildren(); if (d.open) d.close(); }
}

async function start() {
  steng();
  const min = runde, avbrutt = () => min !== runde;
  ui.mode = 'starter'; ui.skjerm = null; SV.render();
  try {
    if (!api) { api = await lagApi(); api.paaInnloggingEndret(start); }
    const bruker = await api.hentBruker(); if (avbrutt()) return;
    if (!bruker) { vis(innlogging({ api, invitert, melding, ferdig: async () => { if (!avbrutt()) await start(); } })); return; }
    const ko = koLager(bruker.id);
    const loggUt = async () => {
      if (((lager && !await lager.ferdig()) || await venterFiler()) && !confirm('Noe er ikke sendt ennå, og blir borte hvis du logger ut nå. Logge ut likevel?')) return;
      steng(); ko.tom(); await glemFiler(bruker.id); await api.loggUt(); start();
    };
    const meg = await api.start(); if (avbrutt()) return;
    if (!meg || !meg.rolle) { vis(ingenTilgang({ epost: bruker.epost, provIgjen: start, loggUt })); return; }

    ui.readOnly = meg.rolle === 'leser'; ui.demo = api.erDemo;
    brukFiler(api, bruker.id);
    let folk = new Map();
    const hentTilgang = async () => { const t = await api.hentTilgang(); folk = new Map(t.medlemmer.map((m) => [m.brukerId, m.epost])); return t; };
    settNavn((id) => (id === bruker.id ? 'Du' : folk.get(id)));
    lager = new Lager({
      api, ko, sporOm, vedRad: SV.settRad,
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
    vis(ikkeKontakt({ tekst: e.kode === 'nett' ? 'Får ikke kontakt med serveren. Sjekk nettet og prøv igjen.' : e.message || 'Noe gikk galt.', provIgjen: start }));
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
