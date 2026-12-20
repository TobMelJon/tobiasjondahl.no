// Importsiden (bare admin): lim inn funn fra slektsgranskingen, se nøyaktig hva som endres,
// kryss av og legg inn. Alt går gjennom de vanlige kontrollene og havner i endringsloggen.
import { h, feilmelding, melding } from './hjelp.js';
import { lukkKnapp } from './profil.js';
import { navnMedAar } from './person.js';
import { visDato, tolkDato } from './dato.js';
import { lesImport, byggPlan, utforImport, omImportert, omITreet, farsnavnSomMellomnavn, flyttFarsnavn } from './import.js';
import { erstattUkjent, datofelt } from './rediger.js';
import { forberedFil } from './vedlegg.js';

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
  ],
  "vedlegg": [
    { "person": "farmor", "type": "avis", "tekst": "Konfirmasjonsannonse", "dato": "20.09.1960",
      "kilde": "Lokalavisa 20.09.1960, s. 4", "lenke": "https://www.nb.no/items/..." }
  ]
}`;

/** «A», «A og B», «A, B og C» */
const ogListe = (navn) => (navn.length > 1 ? `${navn.slice(0, -1).join(', ')} og ${navn[navn.length - 1]}` : navn[0] || '');
const erTom = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
const TOM_TITTEL = 'Skriv noe i feltet for å ta det med';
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
  hopp: ['Hoppes over', ''],
  endret: ['Rettet av deg', 'endret'],
  rett: ['Rettes', 'ok'],
  borte: ['Står ikke der lenger', '']
};
const merke = (status) => {
  const [tekst, klasse] = STATUS[status] || [status, ''];
  return h('span', { class: `merke ${klasse}` }, tekst);
};

/** Én retting: litt tekst rundt, det som fjernes, og det som kommer i stedet */
const rettTekst = (l) => {
  const { fra, til } = l.rett;
  if (l.status === 'borte') {
    return [h('strong', {}, `${l.etikett}: `), merke('borte'),
      h('span', { class: 'import-rett' }, 'Skulle bytte ut «', fra.trim(), '», men det står ikke der lenger. Ingenting å gjøre.')];
  }
  return [h('strong', {}, `${l.etikett}: `), merke('rett'),
    h('span', { class: 'import-rett' },
      l.foran ? h('span', { class: 'dempet' }, l.foran) : null,
      h('del', {}, fra), til ? h('ins', {}, til) : null,
      l.bak ? h('span', { class: 'dempet' }, l.bak) : null,
      til ? null : h('span', { class: 'hint blokk' }, 'Det overstrøkne fjernes.'))];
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
  let raa = null; // importen slik den ble lest, før farsnavn eventuelt er flyttet
  let flyttet = false;
  // maal: ref → hvem, av: linje → krysset av, endret: linje → rettet verdi, raa: datotekst som skrevet
  let valg = null;
  let redigerer = new Set(); // personer (ref) som er åpnet for retting
  let ugyldige = new Map(); // linje → «Navn: Født» for datoer som ikke kan tolkes
  let plan = null;
  let ferdig = false;
  let koblingsdel = null;
  let bunn = null;
  let vent = null;
  // Vedleggene som finnes i treet, så det som er lagt inn før, ikke kommer igjen
  const finnesVedlegg = [];
  let vedleggsdel = null;
  const nyttValg = () => ({ maal: new Map(), av: new Map(), endret: new Map(), raa: new Map(), vedlegg: finnesVedlegg });
  const hentFinnes = () => app.api.hentAlleVedlegg().then((liste) => {
    finnesVedlegg.splice(0, finnesVedlegg.length, ...liste);
  }).catch(() => {});
  hentFinnes().then(() => { if (imp && !ferdig) tegn(); });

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
    raa = r;
    imp = r;
    flyttet = false;
    valg = nyttValg();
    redigerer = new Set();
    ugyldige = new Map();
    tegn();
    forhand.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Flytter farsnavnet fra mellomnavn til etternavn (eller tilbake) for alle som har det slik */
  function byttFarsnavn(paa) {
    flyttet = paa;
    imp = paa ? flyttFarsnavn(raa) : raa;
    tegn();
  }

  // ---------- Retting av verdier ----------

  /** Etter at noe er skrevet: regn planen på nytt og oppdater koblingene og bunnlinja, men ikke feltene */
  function etterRetting() {
    clearTimeout(vent);
    vent = setTimeout(() => {
      plan = byggPlan(app.slekt, imp, valg);
      tegnKoblinger();
      oppdaterBunn();
    }, 150);
  }

  /** Lagrer en rettet verdi. Tom verdi tar linjen ut, noe skrevet tar den med. */
  function settVerdi(l, verdi, boks) {
    valg.endret.set(l.nokkel, verdi);
    const med = !erTom(verdi);
    valg.av.set(l.nokkel, med);
    const erDod = boks.dataset.erdod;
    if (erDod) {
      // «Død» med og uten dato: står personen som død fra før, blir hen det fortsatt når datoen viskes ut
      const dod = valg.av.has(erDod) ? valg.av.get(erDod) : boks.dataset.erdodStandard === '1';
      boks.checked = med || dod;
      const hint = boks.closest('li')?.querySelector('.dod-uten-dato');
      if (hint) hint.hidden = !(dod && !med);
    } else {
      boks.checked = med;
      boks.disabled = !med;
      boks.title = med ? '' : TOM_TITTEL;
    }
    etterRetting();
  }

  /** Feltet for å rette én linje */
  function retter(pp, l, boks) {
    const id = `imp-${pp.ref}-${l.felt}`.replace(/[^\w-]/g, '_');
    const tom = l.verdi == null || l.verdi === '' || (Array.isArray(l.verdi) && !l.verdi.length);
    const status = l.endret ? 'endret' : pp.maal === 'ny' || (l.ekstra && tom) ? null : l.status;
    const etikett = h('label', { for: id }, l.etikett, status ? [' ', merke(status)] : null);
    let naa = null;
    if (l.naa && l.ekstra && tom) naa = h('p', { class: 'hint' }, 'Nå i treet: ', l.naa, '. La feltet stå tomt for å beholde det.');
    else if (l.naa && (l.status === 'konflikt' || l.status === 'presis')) naa = h('p', { class: 'hint' }, 'Nå i treet: ', l.naa);
    if (l.felt === 'fodt' || l.felt === 'dod') {
      const d = datofelt(id, l.etikett, l.verdi);
      if (valg.raa.has(l.nokkel)) d.input.value = valg.raa.get(l.nokkel);
      d.felt.querySelector('label').replaceWith(etikett);
      if (naa) d.input.before(naa);
      if (boks.dataset.erdod) {
        d.felt.append(h('p', { class: 'hint dod-uten-dato', hidden: !(boks.checked && erTom(l.verdi)) },
          'Personen er død. Skriv datoen hvis du vet den.'));
      }
      const sjekk = () => {
        valg.raa.set(l.nokkel, d.input.value);
        const r = tolkDato(d.input.value);
        if (r.feil) {
          ugyldige.set(l.nokkel, `${pp.navn}: ${l.etikett.toLowerCase()}`);
          etterRetting();
        } else {
          ugyldige.delete(l.nokkel);
          settVerdi(l, r.kode || '', boks);
        }
      };
      // Vis «Tolkes som»/feilen for teksten som står der fra før, uten å endre avkrysningen
      if (valg.raa.has(l.nokkel)) d.input.dispatchEvent(new Event('input'));
      if (ugyldige.has(l.nokkel)) d.input.classList.add('ugyldig');
      d.input.addEventListener('input', sjekk);
      return d.felt;
    }
    let kontroll;
    if (l.felt === 'kjonn') {
      kontroll = h('select', { id, onchange: (e) => settVerdi(l, e.target.value, boks) },
        [['', 'Ikke oppgitt'], ['m', 'Mann'], ['k', 'Kvinne'], ['a', 'Annet']].map(([v, t]) => h('option', { value: v, selected: (l.verdi || '') === v }, t)));
    } else if (l.felt === 'historie' || l.felt === 'kilder') {
      const tekst = l.felt === 'kilder' ? l.verdi.join('\n') : l.verdi;
      kontroll = h('textarea', {
        id, rows: Math.min(14, Math.max(3, Math.ceil(tekst.length / 70) + (tekst.match(/\n/g) || []).length)),
        oninput: (e) => settVerdi(l, l.felt === 'kilder'
          ? e.target.value.split('\n').map((x) => x.trim()).filter(Boolean)
          : e.target.value.trim(), boks)
      });
      kontroll.value = tekst;
    } else {
      kontroll = h('input', { type: 'text', id, value: l.verdi, autocomplete: 'off', oninput: (e) => settVerdi(l, e.target.value.trim(), boks) });
    }
    return h('div', { class: 'felt' }, etikett, naa, kontroll,
      l.felt === 'kilder' ? h('p', { class: 'hint' }, 'Én kilde per linje.') : null);
  }

  // ---------- Tegning ----------

  function tegn(fokus = null) {
    plan = byggPlan(app.slekt, imp, valg);
    const { valgt } = plan;
    const lagBoks = (l, etikett) => h('input', {
      type: 'checkbox', checked: valgt(l), disabled: !!l.laast, dataset: { nokkel: l.nokkel },
      'aria-label': etikett || null,
      onchange: (e) => { valg.av.set(l.nokkel, e.target.checked); tegn({ nokkel: l.nokkel }); }
    });

    const advarsler = imp.advarsler.length ? h('div', { class: 'import-advarsler', role: 'note' },
      h('strong', {}, 'Dette blir ikke med:'),
      h('ul', {}, imp.advarsler.map((a) => h('li', {}, a)))) : null;

    const personer = plan.personer.map((pp) => {
      const andre = [...app.personer].filter((p) => !p.ukjent && !pp.kandidater.some((k) => k.person.id === p.id))
        .sort((a, b) => a.navn.localeCompare(b.navn, 'no'));
      const velger = h('select', {
        'aria-label': `Hvem er ${pp.navn}?`, dataset: { ref: pp.ref },
        onchange: (e) => { valg.maal.set(pp.ref, e.target.value); tegn({ velger: pp.ref }); }
      },
      pp.maal === 'velg' ? h('option', { value: 'velg', selected: true }, '— Velg hvem det er —') : null,
      pp.kandidater.map(({ person }) => h('option', { value: person.id, selected: pp.maal === person.id }, `Oppdater ${navnMedAar(person)}`)),
      h('option', { value: 'ny', selected: pp.maal === 'ny' }, 'Legg til som ny person'),
      h('option', { value: 'hopp', selected: pp.maal === 'hopp' }, 'Hopp over'),
      andre.length ? h('optgroup', { label: 'Andre i treet' },
        andre.map((p) => h('option', { value: p.id, selected: pp.maal === p.id }, `Oppdater ${navnMedAar(p)}`))) : null);

      let info = null;
      let sammenlign = null;
      const lignende = pp.kandidater.slice(0, 3);
      const lignerPaa = ogListe(lignende.map((k) => navnMedAar(k.person)));
      if (pp.maal === 'velg') {
        let ulikt = '';
        if (lignende.every((k) => k.svak)) ulikt = lignende.length > 1 ? ', men farsnavnene er ulike' : ', men farsnavnet er ulikt';
        info = h('p', { class: 'hint varsel' }, lignende.length > 1
          ? `Ligner på ${lignerPaa}${ulikt}. Velg hvem det er, eller «Legg til som ny person».`
          : `Ligner på ${lignerPaa}${ulikt}. Er det samme person? Velg personen, eller «Legg til som ny person».`);
        const om = (deler) => deler.join(' · ') || 'Ingen datoer eller familie oppgitt.';
        sammenlign = h('dl', { class: 'import-sammenlign' },
          h('div', {}, h('dt', {}, 'Fra importen'), h('dd', {}, om(omImportert(imp, pp.imp)))),
          lignende.map((k) => h('div', {},
            h('dt', {}, 'I treet: ', h('a', { href: `#/person/${k.person.id}`, target: '_blank', rel: 'noopener' }, navnMedAar(k.person))),
            h('dd', {}, om(omITreet(app.slekt, k.person))))));
      } else if (pp.dobbel) info = h('p', { class: 'hint varsel' }, `${pp.navn} peker på samme person som ${pp.dobbel} lenger opp.`);
      else if (pp.maal === 'hopp' && pp.bareRett && !valg.maal.has(pp.ref)) info = h('p', { class: 'hint varsel' }, 'Finner ikke personen i treet, så rettingene hoppes over. Velg personen over hvis hen finnes likevel.');
      else if (pp.maal === 'ny' && lignende.length) info = h('p', { class: 'hint' }, `Legges til som ny person. Ligner på ${lignerPaa}.`);

      const apen = redigerer.has(pp.ref) && pp.linjer.length > 0;
      const synlige = apen ? pp.linjer : pp.linjer.filter((l) => !l.ekstra || valgt(l));
      const linjer = synlige.map((l) => {
        if (l.rett) {
          return h('li', {}, h('label', { class: `import-linje${l.laast ? ' laast' : ''}` },
            lagBoks(l, `Rett ${l.etikett.toLowerCase()}`), h('span', { class: 'import-linje-tekst' }, rettTekst(l))));
        }
        if (apen) {
          // «Personen er død» hører til «Død»-raden når den finnes
          const erDodL = l.felt === 'dod' ? pp.linjer.find((x) => x.felt === 'erDod') : null;
          if (l.felt === 'erDod' && pp.linjer.some((x) => x.felt === 'dod')) return null;
          let boks;
          if (erDodL) {
            boks = h('input', {
              type: 'checkbox', checked: valgt(l) || valgt(erDodL), dataset: { nokkel: l.nokkel, erdod: erDodL.nokkel, erdodStandard: erDodL.standard ? '1' : '0' },
              'aria-label': 'Personen er død',
              onchange: (e) => {
                if (e.target.checked) valg.av.set(erTom(l.verdi) ? erDodL.nokkel : l.nokkel, true);
                else {
                  valg.av.set(l.nokkel, false);
                  valg.av.set(erDodL.nokkel, false);
                }
                tegn({ nokkel: l.nokkel });
              }
            });
          } else {
            boks = lagBoks(l, `Ta med ${l.etikett.toLowerCase()}`);
            if (l.felt !== 'erDod' && erTom(l.verdi)) {
              boks.disabled = true;
              boks.title = TOM_TITTEL;
            }
          }
          if (l.felt === 'erDod') {
            return h('li', {}, h('label', { class: 'import-linje' }, boks,
              h('span', { class: 'import-linje-tekst' }, h('strong', {}, 'Personen er død'), l.ekstra ? null : [' ', merke(l.status)])));
          }
          return h('li', { class: 'import-linje rediger' }, boks, h('div', { class: 'import-linje-felt' }, retter(pp, l, boks)));
        }
        const status = l.endret ? merke('endret') : null;
        let tekst;
        if (l.felt === 'historie') tekst = [h('strong', {}, `${l.etikett} `), status || merke(l.status), h('span', { class: 'import-sitat' }, l.ny)];
        else if (l.felt === 'kilder') tekst = [h('strong', {}, `${l.etikett} `), status || merke(l.status), h('ul', { class: 'import-kilder' }, l.verdi.map((k) => h('li', {}, k)))];
        else if (l.status === 'konflikt' || l.status === 'presis') tekst = [h('strong', {}, `${l.etikett}: `), h('s', { class: 'dempet' }, l.naa), ' → ', l.ny, ' ', merke(l.status), status ? [' ', status] : null];
        else tekst = [h('strong', {}, `${l.etikett}: `), l.ny, ' ', status || (pp.maal === 'ny' ? null : merke(l.status))];
        return h('li', {}, h('label', { class: 'import-linje' }, lagBoks(l), h('span', { class: 'import-linje-tekst' }, tekst)));
      }).filter(Boolean);
      const tomt = pp.person && !linjer.length ? h('p', { class: 'hint' }, 'Ingenting nytt om denne personen.') : null;
      const lenke = pp.person ? h('a', { href: `#/person/${pp.person.id}`, target: '_blank', rel: 'noopener', class: 'hint' }, 'Åpne siden') : null;
      const rettKnapp = pp.linjer.length ? h('button', {
        type: 'button', class: 'knapp liten', dataset: { rediger: pp.ref }, 'aria-expanded': apen ? 'true' : 'false',
        onclick: () => {
          if (apen) redigerer.delete(pp.ref);
          else redigerer.add(pp.ref);
          tegn(apen ? { rediger: pp.ref } : { forsteFelt: pp.ref });
        }
      }, apen ? 'Ferdig' : 'Rediger') : null;
      return h('li', { class: `import-person${pp.maal === 'hopp' ? ' hoppes' : ''}${pp.maal === 'velg' ? ' uklar' : ''}${apen ? ' apen' : ''}`, dataset: { ref: pp.ref } },
        h('div', { class: 'import-person-topp' }, h('strong', {}, pp.navn), h('span', { class: 'import-person-knapper' }, lenke, rettKnapp)),
        velger, info, sammenlign,
        linjer.length ? h('ul', { class: `import-linjer${apen ? ' skjema' : ''}` }, linjer) : tomt);
    });

    koblingsdel = h('div', { class: 'import-koblingsdel' });
    vedleggsdel = h('div', { class: 'import-vedleggsdel' });
    tegnKoblinger();
    bunn = lagBunn();

    fyll(forhand,
      h('h2', {}, 'Dette vil skje'),
      imp.merknad ? h('p', { class: 'import-merknad' }, imp.merknad) : null,
      h('p', { class: 'hint import-forklaring' }, 'Bare det som er krysset av, lagres. Det som er annerledes enn i treet nå, er ikke krysset av. Trykk «Rediger» på en person for å rette eller fylle ut navn, datoer, steder, historie eller kilder før du legger inn.'),
      advarsler,
      farsnavnVarsel(),
      h('h3', {}, `Personer (${plan.personer.length})`),
      h('ul', { class: 'import-personer' }, personer),
      koblingsdel,
      vedleggsdel,
      bunn.el);
    oppdaterBunn();

    if (fokus) {
      let el = null;
      if (fokus.nokkel) el = forhand.querySelector(`input[data-nokkel="${CSS.escape(fokus.nokkel)}"]`);
      else if (fokus.velger) el = forhand.querySelector(`select[data-ref="${CSS.escape(fokus.velger)}"]`);
      else if (fokus.rediger) el = forhand.querySelector(`button[data-rediger="${CSS.escape(fokus.rediger)}"]`);
      else if (fokus.forsteFelt) el = forhand.querySelector(`.import-person[data-ref="${CSS.escape(fokus.forsteFelt)}"] .import-linje-felt :is(input, select, textarea)`);
      if (el) el.focus({ preventScroll: true });
    }
  }

  /** «N personer har farsnavnet som mellomnavn …» med knapp for å flytte det til etternavn */
  function farsnavnVarsel() {
    const n = farsnavnSomMellomnavn(raa).length;
    if (!n) return null;
    const hvem = n === 1 ? '1 person' : `${n} personer`;
    const eksempel = farsnavnSomMellomnavn(raa)[0].felt;
    if (flyttet) {
      return h('div', { class: 'import-farsnavn', role: 'note' },
        h('p', {}, `Farsnavnet er flyttet til etternavn for ${hvem}. Det står «Rettet av deg» ved etternavnet.`),
        h('button', { type: 'button', class: 'knapp liten', onclick: () => byttFarsnavn(false) }, 'Angre'));
    }
    return h('div', { class: 'import-farsnavn', role: 'note' },
      h('p', {}, `${hvem} har farsnavnet som mellomnavn og tomt etternavn (for eksempel ${eksempel.fornavn || ''} ${eksempel.mellomnavn}).`.replace(/\( /, '(')),
      h('button', { type: 'button', class: 'knapp liten', onclick: () => byttFarsnavn(true) }, 'Flytt farsnavnet til etternavn'));
  }

  function tegnKoblinger() {
    const { valgt } = plan;
    const boks = (l, tekst) => h('label', { class: `import-linje${l.laast ? ' laast' : ''}` },
      h('input', {
        type: 'checkbox', checked: valgt(l), disabled: !!l.laast, dataset: { nokkel: l.nokkel },
        onchange: (e) => { valg.av.set(l.nokkel, e.target.checked); tegn({ nokkel: l.nokkel }); }
      }),
      h('span', { class: 'import-linje-tekst' }, tekst));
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
    fyll(koblingsdel, plan.koblinger.length
      ? [h('h3', {}, `Koblinger (${plan.koblinger.length})`), h('ul', { class: 'import-koblinger' }, koblinger)]
      : null);

    // Vedlegg: bilder, avisutklipp og dokumenter
    const vedlegg = plan.vedlegg.map((l) => {
      const om = [
        l.v.kilde,
        l.v.fil ? `fila hentes fra ${vert(l.v.fil)}` : 'bare lenke, uten fil',
        l.v.lenke ? h('a', { href: l.v.lenke, target: '_blank', rel: 'noopener noreferrer' }, 'åpne lenken') : null
      ].filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x]));
      return h('li', {}, boks(l, [l.tekst, ' ', merke(l.status),
        h('span', { class: 'hint blokk' }, om),
        l.grunn ? h('span', { class: 'hint blokk' }, l.grunn) : null]));
    });
    fyll(vedleggsdel, plan.vedlegg.length
      ? [h('h3', {}, `Bilder og dokumenter (${plan.vedlegg.length})`), h('ul', { class: 'import-koblinger import-vedlegg' }, vedlegg)]
      : null);
  }

  /** Bunnlinja lages én gang per tegning og oppdateres på stedet, så et klikk på knappen aldri bommer */
  function lagBunn() {
    const tekst = h('p', { class: 'import-bunn-melding' });
    const neste = h('button', { type: 'button', class: 'knapp liten', onclick: () => visNeste() }, 'Vis neste');
    const leggInn = h('button', { type: 'button', class: 'knapp primar', onclick: () => utfor(leggInn) });
    const el = h('div', { class: 'import-bunn' }, tekst, h('div', { class: 'handlinger' }, neste, leggInn));
    return { el, tekst, neste, leggInn };
  }

  function oppdaterBunn() {
    if (!bunn) return;
    const uklare = plan.uklare.length;
    const feil = [...ugyldige.values()];
    let melding = '';
    if (feil.length) melding = `Rett ${feil.length === 1 ? 'datoen' : 'datoene'} før du legger inn (${feil.join(', ')}).`;
    else if (uklare) melding = `${uklare === 1 ? '1 person' : `${uklare} personer`} må velges før du legger inn.`;
    else if (plan.antall) melding = 'Bare det som er krysset av, lagres.';
    else melding = 'Ingenting er krysset av.';
    bunn.tekst.textContent = melding;
    bunn.tekst.classList.toggle('varsel', feil.length > 0 || uklare > 0);
    bunn.neste.hidden = !(uklare || feil.length);
    bunn.leggInn.disabled = !plan.antall || uklare > 0 || feil.length > 0;
    bunn.leggInn.textContent = plan.antall ? `Legg inn ${plan.antall} ${plan.antall === 1 ? 'endring' : 'endringer'}` : 'Ingenting å legge inn';
  }

  /** Hopper til neste person som må velges, eller neste dato som må rettes */
  function visNeste() {
    const kandidat = [...forhand.querySelectorAll('.import-person.uklar select[data-ref], .import-person input.ugyldig')];
    if (!kandidat.length) return;
    const aktiv = kandidat.indexOf(document.activeElement);
    const el = kandidat[(aktiv + 1) % kandidat.length];
    el.closest('.import-person').scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  }

  async function utfor(knapp) {
    clearTimeout(vent);
    plan = byggPlan(app.slekt, imp, valg);
    if (!plan.antall || plan.uklare.length || ugyldige.size) {
      oppdaterBunn();
      return;
    }
    knapp.disabled = true;
    knapp.textContent = 'Legger inn …';
    let svar;
    try {
      svar = await utforImport(app, plan, { erstattUkjent, hentFil });
      await hentFinnes();
      await app.lastPersoner();
    } catch (e) {
      feilmelding(e);
      knapp.disabled = false;
      knapp.textContent = 'Prøv igjen';
      return;
    }
    ferdig = true;
    bunn = null;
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

const vert = (adresse) => {
  try {
    return new URL(adresse).hostname.replace(/^www\./, '');
  } catch {
    return adresse;
  }
};

/**
 * Henter fila til et vedlegg fra adressen i blokken. Mange nettsteder slipper ikke filene sine ut til
 * andre sider; da feiler dette, og importen lagrer adressen som lenke i stedet.
 */
async function hentFil(adresse, type) {
  const svar = await fetch(adresse, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!svar.ok) throw new Error(`svarte ${svar.status}`);
  const blob = await svar.blob();
  const ct = (blob.type || svar.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('pdf') || (!ct && /\.pdf(\?|#|$)/i.test(adresse))) return forberedFil(new File([blob], 'fil.pdf', { type: 'application/pdf' }), type);
  if (ct.startsWith('image/')) return forberedFil(new File([blob], 'bilde', { type: ct }), type);
  throw new Error('er verken et bilde eller en PDF');
}
