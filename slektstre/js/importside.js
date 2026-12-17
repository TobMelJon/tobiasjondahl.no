// Importsiden (bare admin): lim inn funn fra slektsgranskingen, se nøyaktig hva som endres,
// kryss av og legg inn. Alt går gjennom de vanlige kontrollene og havner i endringsloggen.
import { h, feilmelding, melding } from './hjelp.js';
import { lukkKnapp } from './profil.js';
import { navnMedAar } from './person.js';
import { visDato } from './dato.js';
import { lesImport, byggPlan, utforImport } from './import.js';
import { erstattUkjent } from './rediger.js';

const FORMAT_LENKE = 'https://github.com/TobMelJon/tobiasjondahl.no/blob/main/slektstre/IMPORT.md';

const EKSEMPEL = `{
  "slektsimport": 1,
  "merknad": "Funn om farmor fra avisene",
  "personer": [
    { "ref": "farmor", "fornavn": "Kari", "etternavn": "Hansen", "fodenavn": "Nordmann",
      "kjonn": "k", "fodt": "1945", "fodested": "Voss",
      "historie": "Konfirmert i Voss kirke høsten 1960.",
      "kilder": ["Lokalavisa 20.09.1960, s. 4 (nb.no)"] },
    { "ref": "oldefar", "fornavn": "Ola", "etternavn": "Nordmann", "kjonn": "m", "fodt": "ca. 1915" }
  ],
  "koblinger": [
    { "type": "forelder", "forelder": "oldefar", "barn": "farmor" }
  ]
}`;

/** replaceChildren som tåler lister og tomme verdier */
const fyll = (el, ...deler) => el.replaceChildren(...deler.flat(Infinity).filter((x) => x != null && x !== false));

const STATUS = {
  ny: ['Ny', 'ok'],
  tom: ['Tomt nå', 'ok'],
  presis: ['Mer nøyaktig', 'ok'],
  tillegg: ['Legges til', 'ok'],
  konflikt: ['Annerledes enn nå', 'konflikt'],
  erstatt: ['Erstatter «Ukjent»', 'ok'],
  finnes: ['Finnes allerede', ''],
  feil: ['Kan ikke legges inn', 'feil'],
  hopp: ['Hoppes over', '']
};
const merke = (status) => {
  const [tekst, klasse] = STATUS[status] || [status, ''];
  return h('span', { class: `merke ${klasse}` }, tekst);
};

const KOBLINGSFELT = { variant: 'type', sikkerhet: 'sikkerhet', start: 'fra', slutt: 'til', avsluttet: 'status', kilde: 'kilde', merknad: 'merknad' };
const visKoblingsfelt = (f, v) => (f === 'start' || f === 'slutt' ? visDato(v) : v);
const endringTekst = (endring, naa = null) => Object.entries(endring)
  .map(([f, v]) => (naa ? `${KOBLINGSFELT[f]} ${visKoblingsfelt(f, naa[f])} → ${visKoblingsfelt(f, v)}` : `${KOBLINGSFELT[f]} ${visKoblingsfelt(f, v)}`))
  .join(', ');

export function visImport(app, side) {
  if (!app.erAdmin()) {
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app), h('h1', {}, 'Bare for admin')));
    return;
  }
  let imp = null;
  let valg = { maal: new Map(), av: new Map() };
  let plan = null;
  let ferdig = false;

  const tekstfelt = h('textarea', {
    id: 'import-tekst', class: 'import-tekst', rows: 10, spellcheck: 'false',
    'aria-label': 'Importblokk', placeholder: 'Lim inn importblokken her (den begynner med { "slektsimport": 1 …)'
  });
  const lesKnapp = h('button', { type: 'button', class: 'knapp primar', onclick: () => les() }, 'Les inn');
  const forhand = h('div', { class: 'import-forhand', 'aria-live': 'polite' });
  const innhold = h('article', { class: 'side-innhold admin import' },
    lukkKnapp(app),
    h('h1', {}, 'Importer funn'),
    h('p', {}, 'Lim inn en importblokk fra slektsgranskingen. Du ser nøyaktig hva som vil endres før noe lagres, og velger selv hva som skal med.'),
    h('details', { class: 'import-format' },
      h('summary', {}, 'Hvordan ser en importblokk ut?'),
      h('p', {}, 'Personene får en «ref» som koblingene bruker. Finnes personen i treet fra før, kjennes hen igjen på navn og fødselsår, og bare det som er nytt legges inn. Datoer kan skrives som på siden ellers («14. mars 1952», «ca. 1850», «1880-årene»).'),
      h('pre', {}, EKSEMPEL),
      h('p', {}, h('a', { href: FORMAT_LENKE, target: '_blank', rel: 'noopener' }, 'Hele beskrivelsen av formatet'), ' (til den som graver).')),
    h('div', { class: 'felt' }, tekstfelt),
    h('div', { class: 'handlinger' }, lesKnapp),
    forhand);
  side.replaceChildren(innhold);
  app.ulagret = () => !!plan && !ferdig && innhold.isConnected && plan.antall > 0;

  function les() {
    ferdig = false;
    const r = lesImport(tekstfelt.value);
    if (r.feil) {
      imp = null;
      plan = null;
      fyll(forhand, h('p', { class: 'import-feil', role: 'alert' }, r.feil));
      return;
    }
    imp = r;
    valg = { maal: new Map(), av: new Map() };
    tegn();
    forhand.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function tegn(fokus = null) {
    plan = byggPlan(app.slekt, imp, valg);
    const { valgt } = plan;
    const boks = (l, tekst) => {
      const cb = h('input', {
        type: 'checkbox', checked: valgt(l), disabled: !!l.laast, dataset: { nokkel: l.nokkel },
        onchange: (e) => { valg.av.set(l.nokkel, e.target.checked); tegn(l.nokkel); }
      });
      return h('label', { class: `import-linje${l.laast ? ' laast' : ''}` }, cb, h('span', { class: 'import-linje-tekst' }, tekst));
    };

    const advarsler = imp.advarsler.length ? h('div', { class: 'import-advarsler', role: 'note' },
      h('strong', {}, 'Dette blir ikke med:'),
      h('ul', {}, imp.advarsler.map((a) => h('li', {}, a)))) : null;

    const personer = plan.personer.map((pp) => {
      const andre = [...app.personer].filter((p) => !p.ukjent && !pp.kandidater.some((k) => k.person.id === p.id))
        .sort((a, b) => a.navn.localeCompare(b.navn, 'no'));
      const velger = h('select', {
        'aria-label': `Hvem er ${pp.navn}?`, dataset: { ref: pp.ref },
        onchange: (e) => { valg.maal.set(pp.ref, e.target.value); tegn(); }
      },
      pp.maal === 'velg' ? h('option', { value: 'velg', selected: true }, '— Velg hvem det er —') : null,
      pp.kandidater.map(({ person }) => h('option', { value: person.id, selected: pp.maal === person.id }, `Oppdater ${navnMedAar(person)}`)),
      h('option', { value: 'ny', selected: pp.maal === 'ny' }, 'Legg til som ny person'),
      h('option', { value: 'hopp', selected: pp.maal === 'hopp' }, 'Hopp over'),
      andre.length ? h('optgroup', { label: 'Andre i treet' },
        andre.map((p) => h('option', { value: p.id, selected: pp.maal === p.id }, `Oppdater ${navnMedAar(p)}`))) : null);

      let info = null;
      if (pp.maal === 'velg') info = h('p', { class: 'hint varsel' }, 'Flere i treet ligner. Velg hvem det er, eller legg til som ny.');
      else if (pp.dobbel) info = h('p', { class: 'hint varsel' }, `${pp.navn} peker på samme person som ${pp.dobbel} lenger opp.`);
      else if (pp.maal === 'ny' && pp.kandidater.length) {
        info = h('p', { class: 'hint varsel' }, `Ligner på ${pp.kandidater.slice(0, 3).map((k) => navnMedAar(k.person)).join(', ')}. Sjekk at det ikke er samme person.`);
      }

      const linjer = pp.linjer.map((l) => {
        let tekst;
        if (l.felt === 'historie') tekst = [h('strong', {}, `${l.etikett} `), merke(l.status), h('span', { class: 'import-sitat' }, l.ny)];
        else if (l.felt === 'kilder') tekst = [h('strong', {}, `${l.etikett} `), merke(l.status), h('ul', { class: 'import-kilder' }, l.verdi.map((k) => h('li', {}, k)))];
        else if (l.status === 'konflikt' || l.status === 'presis') tekst = [h('strong', {}, `${l.etikett}: `), h('s', { class: 'dempet' }, l.naa), ' → ', l.ny, ' ', merke(l.status)];
        else tekst = [h('strong', {}, `${l.etikett}: `), l.ny, ' ', pp.maal === 'ny' ? null : merke(l.status)];
        return h('li', {}, boks(l, tekst));
      });
      const tomt = pp.person && !pp.linjer.length ? h('p', { class: 'hint' }, 'Ingenting nytt om denne personen.') : null;
      const lenke = pp.person ? h('a', { href: `#/person/${pp.person.id}`, target: '_blank', rel: 'noopener', class: 'hint' }, 'Åpne siden') : null;
      return h('li', { class: `import-person${pp.maal === 'hopp' ? ' hoppes' : ''}`, dataset: { ref: pp.ref } },
        h('div', { class: 'import-person-topp' }, h('strong', {}, pp.navn), lenke),
        velger, info,
        linjer.length ? h('ul', { class: 'import-linjer' }, linjer) : tomt);
    });

    const koblinger = plan.koblinger.map((k) => {
      if (k.deler) {
        return h('li', {},
          h('div', { class: 'import-linje laast' }, h('span', { class: 'import-linje-tekst' }, k.tekst, ' ', merke('finnes'))),
          h('ul', { class: 'import-linjer under' }, k.deler.map((d) => h('li', {}, boks(d,
            d.status === 'fyll' ? [h('strong', {}, 'Fyll ut: '), endringTekst(d.endring)] : [h('strong', {}, 'Endre: '), endringTekst(d.endring, d.naa), ' ', merke('konflikt')])))));
      }
      return h('li', {}, boks(k, [k.tekst, ' ', merke(k.status), k.grunn ? h('span', { class: 'hint blokk' }, k.grunn) : null,
        k.status === 'erstatt' ? h('span', { class: 'hint blokk' }, `«Ukjent» byttes ut med denne personen, og koblingene til «Ukjent» flyttes over.`) : null]));
    });

    const uklare = plan.uklare.map((pp) => pp.navn);
    const leggInn = h('button', {
      type: 'button', class: 'knapp primar', disabled: !plan.antall || uklare.length > 0,
      onclick: () => utfor(leggInn)
    }, plan.antall ? `Legg inn ${plan.antall} ${plan.antall === 1 ? 'endring' : 'endringer'}` : 'Ingenting å legge inn');

    fyll(forhand,
      h('h2', {}, 'Dette vil skje'),
      imp.merknad ? h('p', { class: 'import-merknad' }, imp.merknad) : null,
      advarsler,
      h('h3', {}, `Personer (${plan.personer.length})`),
      h('ul', { class: 'import-personer' }, personer),
      plan.koblinger.length ? [h('h3', {}, `Koblinger (${plan.koblinger.length})`), h('ul', { class: 'import-koblinger' }, koblinger)] : null,
      h('div', { class: 'import-bunn' },
        h('div', { class: 'import-bunn-tekst' },
          uklare.length ? h('p', { class: 'hint varsel' }, `Velg hvem ${uklare.join(', ')} er før du legger inn.`) : null,
          h('p', { class: 'hint' }, 'Det som er krysset av, lagres. Det som er annerledes enn i treet nå, er ikke krysset av.')),
        h('div', { class: 'handlinger' }, leggInn)));
    if (fokus) {
      const el = forhand.querySelector(`input[data-nokkel="${CSS.escape(fokus)}"]`);
      if (el) el.focus();
    }
  }

  async function utfor(knapp) {
    knapp.disabled = true;
    knapp.textContent = 'Legger inn …';
    let svar;
    try {
      svar = await utforImport(app, plan, { erstattUkjent });
      await app.lastPersoner();
    } catch (e) {
      feilmelding(e);
      knapp.disabled = false;
      knapp.textContent = 'Prøv igjen';
      return;
    }
    ferdig = true;
    const personer = [...svar.berort].filter((id) => app.slekt.byId.has(id));
    fyll(forhand,
      h('h2', {}, svar.feil.length ? 'Ferdig, men noe gikk galt' : 'Ferdig'),
      svar.gjort.length ? h('ul', { class: 'import-gjort' }, svar.gjort.map((t) => h('li', {}, t))) : h('p', {}, 'Ingenting ble lagt inn.'),
      svar.feil.length ? [h('p', { class: 'import-feil', role: 'alert' }, 'Dette ble ikke lagt inn:'),
        h('ul', { class: 'import-feilliste' }, svar.feil.map((t) => h('li', {}, t)))] : null,
      personer.length ? [h('h3', {}, 'Personer som ble endret'), h('ul', { class: 'import-gjort' },
        personer.map((id) => h('li', {}, h('a', { href: `#/person/${id}` }, navnMedAar(app.slekt.byId.get(id))))))] : null,
      h('div', { class: 'handlinger' }, h('button', {
        type: 'button', class: 'knapp',
        onclick: () => { tekstfelt.value = ''; imp = null; plan = null; forhand.replaceChildren(); tekstfelt.focus(); }
      }, 'Ny import')));
    tekstfelt.value = '';
    melding(svar.feil.length ? `Lagt inn ${svar.gjort.length}, ${svar.feil.length} feilet.` : `Lagt inn ${svar.gjort.length} ${svar.gjort.length === 1 ? 'endring' : 'endringer'}.`,
      svar.feil.length ? 'feil' : 'ok');
  }
}
