// Adminsiden: invitasjoner, ting å sjekke, duplikater, papirkurv, endringslogg og medlemmer.
import { h, feilmelding, melding } from './hjelp.js';
import { vilHaDemo, delingsadresse } from './lager.js';
import { lukkKnapp, personBrikke, visInvitasjon, invitasjonsLenke } from './profil.js';
import { avvikIHeleTreet, finnDuplikater, parNokkel, synligeIder } from './regler.js';
import { navnMedAar, livTekst, fulltNavn, erDod } from './person.js';
import { visDato } from './dato.js';
import { sokPersoner, kobleSok } from './sok.js';

const dato = (iso) => (iso ? new Date(iso).toLocaleDateString('no-NO', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const LOGG_FORST = 15;
const LOGG_FLERE = 40;

export const tidspunkt = (iso) => (iso ? new Date(iso).toLocaleString('no-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

const FELTNAVN = {
  fornavn: 'fornavn', mellomnavn: 'mellomnavn', etternavn: 'etternavn', fodenavn: 'født som', andreNavn: 'andre navn',
  kjonn: 'kjønn', fodt: 'født', dod: 'død', erDod: 'død (ja/nei)', fodested: 'fødested', dodssted: 'dødssted',
  bosted: 'bosted', yrke: 'yrke', hobbyer: 'hobbyer', historie: 'historie', kilder: 'kilder', bildeSti: 'profilbilde',
  variant: 'type', sikkerhet: 'sikkerhet', start: 'fra', slutt: 'til', avsluttet: 'status', kilde: 'kilde', merknad: 'merknad'
};

export async function visAdmin(app, side, { slaa = null } = {}) {
  if (!app.erAdmin()) {
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app), h('h1', {}, 'Bare for admin')));
    return;
  }
  const innhold = h('article', { class: 'side-innhold admin' }, lukkKnapp(app), h('h1', {}, 'Admin'), h('p', { class: 'dempet' }, 'Laster …'));
  side.replaceChildren(innhold);

  let invitasjoner, medlemmer, endringer, ikkeSamme;
  try {
    [invitasjoner, medlemmer, endringer, ikkeSamme] = await Promise.all([app.api.hentInvitasjoner(), app.api.hentMedlemmer(), app.api.hentEndringer(LOGG_FORST),
      // Går det ikke å hente sjekkede par, virker resten av siden likevel (uten «Ikke samme person»)
      app.api.hentIkkeSamme().catch((e) => { console.warn(e); return null; })]);
  } catch (e) {
    feilmelding(e);
    return;
  }
  const alle = new Map([...app.personer, ...app.slettede].map((p) => [p.id, p]));
  const navnPaa = (id) => (alle.get(id) || { navn: '(slettet for godt)' }).navn;
  const naa = Date.now();
  const tegnPaaNytt = () => visAdmin(app, side);

  // ----- Inviter -----
  const utenBruker = app.personer.filter((p) => !p.brukerId && !p.ukjent && !erDod(p)).sort((a, b) => a.navn.localeCompare(b.navn, 'no'));
  const aktive = invitasjoner.filter((i) => !i.brukt && new Date(i.utloper) > naa);
  const ventende = new Set(aktive.map((i) => i.personId));
  const ventendeEpost = new Map(aktive.filter((i) => i.epost).map((i) => [i.personId, i.epost]));
  const invitasjonBoks = h('div', { class: 'invitasjon-boks', hidden: true });

  // «Koble e-post»: admin skriver e-posten personen logger inn med
  const visKobleEpost = (p) => {
    const input = h('input', {
      type: 'email', id: 'kobleEpost', required: true, autocomplete: 'off', placeholder: 'navn@eksempel.no',
      value: ventendeEpost.get(p.id) || ''
    });
    const knapp = h('button', { type: 'submit', class: 'knapp primar' }, 'Koble');
    const skjema = h('form', { class: 'koble-epost' },
      h('p', {}, h('strong', {}, `Koble e-post til ${p.navn}`)),
      h('label', { for: 'kobleEpost' }, 'E-posten personen logger inn med'),
      h('div', { class: 'kopier-rad' }, input, knapp,
        h('button', { type: 'button', class: 'knapp', onclick: () => { invitasjonBoks.hidden = true; } }, 'Avbryt')),
      h('p', { class: 'hint' }, 'Har personen logget inn før, blir de koblet med en gang. Ellers blir de koblet første gang de logger inn med denne e-posten, uansett telefon eller nettleser. Da trenger de ingen lenke, bare adressen til slektstreet.'));
    skjema.addEventListener('submit', async (e) => {
      e.preventDefault();
      const epost = input.value.trim();
      knapp.disabled = true;
      try {
        const svar = await app.api.koblEpost(p.id, epost);
        if (svar === 'koblet') {
          melding(`${p.navn} er koblet til ${epost.toLowerCase()} og kan bruke slektstreet nå.`, 'ok', { varighet: 10000 });
          await app.lastPersoner();
        } else {
          melding(`Klart. Når ${epost.toLowerCase()} logger inn på slektstreet, blir de koblet til ${p.navn}. Send dem adressen ${delingsadresse()}`, 'ok', { varighet: 15000 });
        }
        tegnPaaNytt();
      } catch (err) {
        feilmelding(err);
        knapp.disabled = false;
      }
    });
    invitasjonBoks.hidden = false;
    invitasjonBoks.replaceChildren(skjema);
    invitasjonBoks.scrollIntoView({ behavior: 'smooth', block: 'center' });
    input.focus();
  };

  // Lang liste i en stor familie: vis de første og finn resten med søket (samme søk som øverst på siden).
  // Radene lages først når de skal vises, siden slektskapet til hver person tar litt tid å regne ut.
  const forsteAntall = 6;
  let visAlleInviter = false;
  const rader = new Map();
  const inviterRad = (p) => {
    if (!rader.has(p.id)) {
      rader.set(p.id, h('li', { dataset: { navn: p.navn.toLowerCase() } },
        personBrikke(app, p.id),
        ventendeEpost.has(p.id)
          ? h('span', { class: 'merke', title: ventendeEpost.get(p.id) }, 'Venter på e-post')
          : ventende.has(p.id) ? h('span', { class: 'merke' }, 'Invitert') : null,
        h('button', { type: 'button', class: 'knapp liten', 'aria-label': `Koble e-post til ${p.navn}`, onclick: () => visKobleEpost(p) }, 'Koble e-post'),
        h('button', {
          type: 'button', class: 'knapp liten', 'aria-label': `Lag lenke til ${p.navn}`,
          onclick: async () => {
            try {
              const inv = await app.api.lagInvitasjon(p.id);
              visInvitasjon(invitasjonBoks, p.navn, inv.kode);
              invitasjonBoks.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch (e) {
              feilmelding(e);
            }
          }
        }, 'Lag lenke')));
    }
    return rader.get(p.id);
  };
  const ingenInviter = h('p', { class: 'dempet', hidden: true });
  const filtrerInviter = () => {
    const q = inviterSok.value.trim();
    const liste = q ? sokPersoner(utenBruker, q).map((t) => t.person) : visAlleInviter ? utenBruker : utenBruker.slice(0, forsteAntall);
    inviterListe.replaceChildren(...liste.map(inviterRad));
    flereInviter.hidden = visAlleInviter || Boolean(q) || utenBruker.length <= forsteAntall;
    ingenInviter.hidden = !q || liste.length > 0;
    if (q && !liste.length) {
      // Si hvorfor: de som har bruker eller er døde, står ikke i lista
      const andre = sokPersoner(app.personer.filter((p) => !p.ukjent), q).map((t) => t.person).slice(0, 3);
      const grunn = (p) => (p.brukerId ? `${p.navn} har allerede egen bruker (se Medlemmer).` : erDod(p) ? `${p.navn} er død og kan ikke inviteres.` : '');
      const forklart = andre.map(grunn).filter(Boolean);
      ingenInviter.textContent = forklart.length ? forklart.join(' ') : `Ingen heter «${q}».`;
    }
  };
  const inviterSok = h('input', { type: 'search', class: 'admin-sok', placeholder: 'Finn person …', 'aria-label': 'Finn person å invitere', oninput: filtrerInviter });
  const flereInviter = h('button', {
    type: 'button', class: 'knapp liten',
    onclick: () => { visAlleInviter = true; filtrerInviter(); }
  }, `Vis alle ${utenBruker.length}`);
  const inviterListe = h('ul', { class: 'admin-liste inviter' });
  const inviter = h('section', {},
    h('h2', {}, 'Inviter familien'),
    h('p', {}, 'Lag en invitasjonslenke og send den til personen, eller koble e-posten deres direkte med «Koble e-post». Når de logger inn, tar de over karakteren sin og kan fylle ut sin egen profil.'),
    invitasjonBoks,
    utenBruker.length
      ? [utenBruker.length > forsteAntall ? inviterSok : null, inviterListe, ingenInviter, flereInviter]
      : h('p', { class: 'dempet' }, 'Alle levende personer i treet har egen bruker.'));
  filtrerInviter();

  // ----- Verdt å sjekke -----
  const avvik = avvikIHeleTreet(app.slekt);
  const visAntall = 12;
  const avvikListe = h('ul', { class: 'sjekk-liste' }, avvik.map((a, i) => h('li', { hidden: i >= visAntall || undefined },
    h('a', { href: `#/person/${a.ider[a.ider.length - 1]}` }, a.tekst))));
  const sjekk = h('section', {},
    h('h2', {}, 'Verdt å sjekke'),
    avvik.length
      ? [h('p', {}, 'Ting som ser rare ut i treet, som årstall som ikke går opp eller personer som ikke er koblet til noen. Det kan være riktig, men er verdt et blikk.'),
        avvikListe,
        avvik.length > visAntall ? h('button', {
          type: 'button', class: 'knapp liten',
          onclick: (e) => {
            avvikListe.querySelectorAll('li[hidden]').forEach((li) => { li.hidden = false; });
            e.target.remove();
          }
        }, `Vis alle ${avvik.length}`) : null]
      : h('p', { class: 'dempet' }, 'Fant ingenting rart.'));

  // ----- Slå sammen -----
  const velgA = personVelger(app, 'slaa-a', slaa);
  const velgB = personVelger(app, 'slaa-b', null);
  const forhandsvisning = h('div', { class: 'sammenslaaing' });
  const slaaKnapp = h('button', { type: 'button', class: 'knapp primar', disabled: true }, 'Slå sammen');
  let behold = null;

  const oppdaterSammenslaaing = () => {
    const a = app.slekt.byId.get(velgA.value);
    const b = app.slekt.byId.get(velgB.value);
    slaaKnapp.disabled = !(a && b && a.id !== b.id);
    if (!a || !b || a.id === b.id) {
      forhandsvisning.replaceChildren();
      return;
    }
    // Behold den med bruker, ellers den med mest informasjon
    const poeng = (p) => (p.brukerId ? 100 : 0) + Object.values(p).filter((v) => v && typeof v === 'string').length +
      app.slekt.foreldreKanter(p.id).length + app.slekt.barneKanter(p.id).length + app.slekt.partnerKanter(p.id).length;
    if (!behold || ![a.id, b.id].includes(behold)) behold = poeng(a) >= poeng(b) ? a.id : b.id;
    const kort = (p) => h('label', { class: `sammenslaa-valg${behold === p.id ? ' valgt' : ''}` },
      h('input', {
        type: 'radio', name: 'behold', value: p.id, checked: behold === p.id,
        onchange: () => { behold = p.id; oppdaterSammenslaaing(); }
      }),
      h('span', {},
        h('strong', {}, behold === p.id ? 'Beholdes: ' : 'Slås inn: '), navnMedAar(p),
        h('span', { class: 'hint' }, [livTekst(p), p.brukerId ? 'har egen bruker' : '',
          `${app.slekt.foreldreKanter(p.id).length} foreldre, ${app.slekt.partnerKanter(p.id).length} partnere, ${app.slekt.barneKanter(p.id).length} barn`].filter(Boolean).join(' · '))));
    forhandsvisning.replaceChildren(kort(a), kort(b),
      h('p', { class: 'hint' }, 'Koblingene til den som slås inn flyttes over. Tomme felt fylles ut, og historie og kilder legges sammen. Den som slås inn havner i papirkurven.'));
  };
  velgA.addEventListener('change', oppdaterSammenslaaing);
  velgB.addEventListener('change', oppdaterSammenslaaing);
  slaaKnapp.addEventListener('click', async () => {
    const fjern = behold === velgA.value ? velgB.value : velgA.value;
    if (!confirm(`Slå sammen ${navnPaa(fjern)} inn i ${navnPaa(behold)}?`)) return;
    try {
      await app.api.slaaSammen(behold, fjern);
      await app.lastPersoner();
      melding('Personene er slått sammen.', 'ok');
      app.ga(`#/person/${behold}`);
    } catch (e) {
      feilmelding(e);
    }
  });

  // «Kanskje samme person»: hvert par sjekkes. Samme person slås sammen under; ikke samme person
  // lagres, så paret ikke kommer opp igjen. Er en av dem senere slått inn i en annen, gjelder
  // avgjørelsen den den ble slått inn i.
  const kanAvvise = ikkeSamme !== null;
  let avviste = ikkeSamme || [];
  let avvisteApen = false;
  const gjeldende = (id) => {
    const sett = new Set();
    let x = id;
    while (alle.get(x) && alle.get(x).slattInnI && !sett.has(x)) {
      sett.add(x);
      x = alle.get(x).slattInnI;
    }
    return x;
  };
  const visNavn = (id) => {
    const p = alle.get(gjeldende(id));
    return p ? navnMedAar(p) : '(slettet for godt)';
  };
  const personLenke = (p) => h('a', { href: `#/person/${p.id}` }, navnMedAar(p));
  const visDuplikater = 20;
  const duplikatBoks = h('div', { 'aria-live': 'polite' });
  const tegnDuplikater = () => {
    const avvist = new Set(avviste.map((x) => parNokkel(gjeldende(x.a), gjeldende(x.b))));
    const duplikater = finnDuplikater(app.personer, app.slekt, avvist);
    const ikkeSammeKnapp = (a, b) => h('button', {
      type: 'button', class: 'knapp liten',
      onclick: async (e) => {
        const knapp = e.currentTarget;
        knapp.disabled = true;
        try {
          await app.api.markerIkkeSamme(a.id, b.id);
          avviste = await app.api.hentIkkeSamme();
          melding('Lagret: ikke samme person. Paret kommer ikke opp igjen.', 'ok');
          tegnDuplikater();
        } catch (feil) {
          knapp.disabled = false;
          feilmelding(feil);
        }
      }
    }, 'Ikke samme person');
    const sjekket = avviste.length ? h('details', {
      class: 'avviste-par', open: avvisteApen || undefined,
      ontoggle: (e) => { avvisteApen = e.currentTarget.open; }
    },
    h('summary', {}, `Sjekket, ikke samme person (${avviste.length})`),
    h('ul', { class: 'admin-liste' }, [...avviste].sort((x, y) => String(y.avgjort).localeCompare(String(x.avgjort))).map((x) => h('li', {},
      h('span', {}, `${visNavn(x.a)} og ${visNavn(x.b)}`, h('span', { class: 'hint' }, ` sjekket ${dato(x.avgjort)}`)),
      h('button', {
        type: 'button', class: 'knapp liten',
        onclick: async (e) => {
          const knapp = e.currentTarget;
          knapp.disabled = true;
          try {
            await app.api.angreIkkeSamme(x.id);
            avviste = avviste.filter((y) => y.id !== x.id);
            melding('Paret kan komme opp i lista igjen.', 'ok');
            tegnDuplikater();
          } catch (feil) {
            knapp.disabled = false;
            feilmelding(feil);
          }
        }
      }, 'Angre'))))) : null;
    duplikatBoks.replaceChildren(
      duplikater.length ? h('div', {},
        h('h3', {}, 'Kanskje samme person'),
        kanAvvise ? h('p', { class: 'hint' }, 'Sjekk hvert par. «Samme person» fyller ut sammenslåingen under, der du ser hva som skjer før noe lagres. «Ikke samme person» tar paret ut av lista for godt.') : null,
        h('ul', { class: 'admin-liste' }, duplikater.slice(0, visDuplikater).map(([a, b]) => h('li', {},
          h('span', { class: 'admin-navn' }, personLenke(a), ' og ', personLenke(b)),
          h('button', {
            type: 'button', class: 'knapp liten',
            onclick: () => {
              velgA.value = a.id;
              velgB.value = b.id;
              behold = null;
              oppdaterSammenslaaing();
              velgA.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, kanAvvise ? 'Samme person' : 'Se på'),
          kanAvvise ? ikkeSammeKnapp(a, b) : null))),
        duplikater.length > visDuplikater ? h('p', { class: 'hint' }, `Viser ${visDuplikater} av ${duplikater.length}. Resten kommer fram etter hvert som du sjekker disse.`) : null)
        : h('p', { class: 'dempet' }, avviste.length ? 'Ingen flere å sjekke.' : 'Fant ingen som ser like ut.'),
      ...(sjekket ? [sjekket] : []));
  };
  tegnDuplikater();

  const slaaSammen = h('section', { id: 'slaa-sammen' },
    h('h2', {}, 'Duplikater og sammenslåing'),
    h('p', {}, 'Har samme person blitt lagt inn to ganger? Slå dem sammen, så blir koblingene samlet på én.'),
    duplikatBoks,
    h('div', { class: 'felt-rad' },
      h('div', { class: 'felt' }, h('label', { for: 'slaa-a' }, 'Person 1'), velgA),
      h('div', { class: 'felt' }, h('label', { for: 'slaa-b' }, 'Person 2'), velgB)),
    forhandsvisning,
    slaaKnapp);

  // ----- Papirkurv -----
  const papirkurv = h('section', {},
    h('h2', {}, 'Papirkurv'),
    app.slettede.length
      ? h('ul', { class: 'admin-liste' }, [...app.slettede].sort((a, b) => String(b.slettet).localeCompare(String(a.slettet))).map((p) => h('li', {},
        h('span', { class: 'admin-navn' }, navnMedAar(p),
          h('span', { class: 'hint' }, ` slettet ${dato(p.slettet)}${p.slattInnI ? `, slått sammen med ${navnPaa(p.slattInnI)}` : ''}`)),
        h('button', {
          type: 'button', class: 'knapp liten',
          onclick: async () => {
            try {
              await app.api.gjenopprettPerson(p.id);
              await app.lastPersoner();
              melding(`${p.navn} er tilbake i treet.`, 'ok');
              tegnPaaNytt();
            } catch (e) {
              feilmelding(e);
            }
          }
        }, 'Gjenopprett'),
        h('button', {
          type: 'button', class: 'knapp liten fare',
          onclick: async () => {
            if (!confirm(`Slette ${p.navn} for godt? Koblingene og bildene forsvinner, og det kan ikke angres.`)) return;
            try {
              await app.api.slettForGodt(p.id);
              await app.lastPersoner();
              tegnPaaNytt();
            } catch (e) {
              feilmelding(e);
            }
          }
        }, 'Slett for godt'))))
      : h('p', { class: 'dempet' }, 'Papirkurven er tom.'));

  // ----- Siste endringer -----
  const hvem = (brukerId) => {
    const p = [...alle.values()].find((x) => x.brukerId && x.brukerId === brukerId);
    return p ? p.navn : (brukerId ? 'En bruker' : 'Systemet');
  };
  // De nyeste først; «Vis flere» henter eldre endringer litt om gangen, så siden laster fort
  const loggRad = (e) => h('li', {},
    h('span', { class: 'logg-tid' }, tidspunkt(e.tid)),
    h('span', {}, h('strong', {}, hvem(e.brukerId)), ' ', beskriv(e, navnPaa)));
  const loggListe = h('ul', { class: 'logg' }, endringer.map(loggRad));
  const sett = new Set(endringer.map((e) => e.id));
  let hentet = endringer.length;
  const flereLogg = h('button', {
    type: 'button', class: 'knapp liten', hidden: endringer.length < LOGG_FORST,
    onclick: async () => {
      flereLogg.disabled = true;
      try {
        const eldre = await app.api.hentEndringer(LOGG_FLERE, null, hentet);
        hentet += eldre.length;
        // Nye endringer kan ha kommet til i mellomtiden; de som alt vises, hoppes over
        loggListe.append(...eldre.filter((e) => !sett.has(e.id)).map((e) => { sett.add(e.id); return loggRad(e); }));
        flereLogg.hidden = eldre.length < LOGG_FLERE;
      } catch (e) {
        feilmelding(e);
      }
      flereLogg.disabled = false;
    }
  }, 'Vis flere');
  const logg = h('section', {},
    h('h2', {}, 'Siste endringer'),
    endringer.length
      ? [loggListe, h('p', { class: 'logg-mer' }, flereLogg)]
      : h('p', { class: 'dempet' }, 'Ingen endringer ennå.'));

  // ----- Invitasjoner -----
  const status = (i) => (i.brukt ? `Brukt ${dato(i.brukt)}` : new Date(i.utloper) < naa ? 'Utløpt'
    : i.epost ? 'Venter på innlogging' : `Venter, gjelder til ${dato(i.utloper)}`);
  const invListe = h('section', {},
    h('h2', {}, 'Invitasjoner'),
    invitasjoner.length
      ? h('ul', { class: 'admin-liste' }, invitasjoner.map((i) => h('li', {},
        h('span', {}, h('span', { class: 'admin-navn' }, navnPaa(i.personId)), i.epost ? h('span', { class: 'dempet invitasjon-epost' }, i.epost) : null),
        h('span', { class: `merke${i.brukt ? ' ok' : ''}` }, status(i)),
        !i.brukt && !i.epost && new Date(i.utloper) > naa ? h('button', {
          type: 'button', class: 'knapp liten',
          onclick: async () => {
            try {
              await navigator.clipboard.writeText(invitasjonsLenke(i.kode));
              melding('Lenken er kopiert.', 'ok');
            } catch {
              prompt('Kopier lenken:', invitasjonsLenke(i.kode));
            }
          }
        }, 'Kopier lenke') : null,
        h('button', {
          type: 'button', class: 'knapp liten fare',
          onclick: async () => {
            try {
              await app.api.slettInvitasjon(i.kode);
              tegnPaaNytt();
            } catch (e) {
              feilmelding(e);
            }
          }
        }, 'Slett'))))
      : h('p', { class: 'dempet' }, 'Ingen invitasjoner ennå.'));

  // ----- Medlemmer -----
  // Medlemmer ser sin egen slekt: forfedre, alle som stammer fra dem, og partnerne deres.
  // Admin kan gi et medlem slekta til flere personer (samme regel, regnet fra hver av dem),
  // eller «Ser hele treet» (alt, men ikke private notater og vedlegg).
  const alleAntall = app.personer.length;
  const synligTekst = (m, p) => {
    if (m.rolle === 'admin' || m.serAlt) return `Ser alle ${alleAntall}`;
    const ser = synligeIder(app.personer, app.relasjoner || [], p ? p.id : null, m.brukerId, m.ekstra || []);
    const n = app.personer.filter((x) => ser.has(x.id)).length;
    return `Ser ${n} av ${alleAntall}`;
  };
  // «Ser også slekta til»: personer medlemmet får slekta til, med søk for å legge til flere
  const ekstraSlekter = (m, p, oppdater) => {
    m.ekstra = m.ekstra || [];
    const kort = m.brukerId.slice(0, 8);
    const valgte = h('ul', { class: 'merkelapper' });
    const felt = h('input', {
      type: 'text', id: `slekt-${kort}`, placeholder: 'Legg til slekta til …', autocomplete: 'off',
      'aria-label': `Gi ${p ? p.navn : 'medlemmet'} tilgang til slekta til en person`
    });
    const liste = h('ul', { class: 'sok-liste', id: `slekt-${kort}-treff`, hidden: true });
    const tegn = () => valgte.replaceChildren(...m.ekstra.map((id) => {
      const x = app.slekt.byId.get(id);
      const navn = x ? navnMedAar(x) : 'Slettet person';
      return h('li', {}, navn, h('button', {
        type: 'button', class: 'fjern-merkelapp', 'aria-label': `Fjern slekta til ${navn}`,
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            await app.api.fjernSlekt(m.brukerId, id);
            m.ekstra = m.ekstra.filter((y) => y !== id);
            tegn();
            oppdater();
          } catch (err) {
            feilmelding(err);
            tegn();
          }
        }
      }, '×'));
    }));
    kobleSok(felt, liste, {
      personer: () => app.personer.filter((x) => !x.ukjent && !m.ekstra.includes(x.id) && (!p || x.id !== p.id)),
      relasjon: (id) => app.relasjonTilMeg(id),
      velg: async (x) => {
        try {
          await app.api.leggTilSlekt(m.brukerId, x.id);
          m.ekstra = [...m.ekstra, x.id];
          tegn();
          oppdater();
        } catch (err) {
          feilmelding(err);
        }
      }
    });
    tegn();
    return h('div', { class: 'ekstra-slekt', hidden: !!m.serAlt },
      h('span', { class: 'dempet ekstra-slekt-tittel' }, 'Ser også slekta til:'),
      valgte,
      h('div', { class: 'ekstra-slekt-sok' }, felt, liste));
  };
  const medListe = h('section', {},
    h('h2', {}, 'Medlemmer'),
    h('p', { class: 'dempet' }, 'Medlemmer ser sin egen slekt: forfedrene sine, alle som stammer fra dem, og partnerne deres. Familien til partnerne ser de ikke. Under «Ser også slekta til» kan du gi et medlem slekta til en person til, regnet på samme måte: velger du en person langt oppe, får medlemmet bare den grenen; velger du en som står lenger ned, får det alle linjene til den personen. Kryss av for «Ser hele treet» for å vise alt. Private notater, og vedlegg merket «Bare for meg», ser bare admin.'),
    h('p', { class: 'dempet' }, 'Et medlem kan endre det det ser av sin egen slekt (også slekter du gir det her): rette opplysninger og tekst, legge til personer, koblinger og bilder. Siden til en som har egen bruker, endrer bare personen selv og du. Medlemmer kan ikke slette personer eller bilder andre har lagt inn, og «Ser hele treet» gir bare innsyn. Alt som endres, står under «Siste endringer».'),
    h('ul', { class: 'admin-liste' }, medlemmer.map((m) => {
      const p = app.personer.find((x) => x.brukerId === m.brukerId);
      const erMeg = m.brukerId === app.meg.brukerId;
      const serAlt = m.rolle === 'medlem' ? h('label', { class: 'ser-alt', title: 'La medlemmet se hele treet, ikke bare sin egen slekt. Endre kan det fortsatt bare i sin egen slekt.' },
        h('input', {
          type: 'checkbox', checked: !!m.serAlt,
          onchange: async (e) => {
            const boks = e.currentTarget;
            boks.disabled = true;
            try {
              await app.api.settSerAlt(m.brukerId, boks.checked);
              m.serAlt = boks.checked;
              antall.textContent = synligTekst(m, p);
              if (slekter) slekter.hidden = m.serAlt;
            } catch (err) {
              boks.checked = !boks.checked;
              feilmelding(err);
            } finally {
              boks.disabled = false;
            }
          }
        }), ' Ser hele treet') : null;
      const antall = h('span', { class: 'dempet liten-tekst' }, synligTekst(m, p));
      const slekter = m.rolle === 'medlem' ? ekstraSlekter(m, p, () => { antall.textContent = synligTekst(m, p); }) : null;
      return h('li', {},
        p ? personBrikke(app, p.id) : h('span', { class: 'admin-navn' }, 'Bruker uten karakter'),
        h('span', { class: `merke${m.rolle === 'admin' ? ' ok' : ''}` }, m.rolle === 'admin' ? 'Admin' : 'Medlem'),
        antall,
        serAlt,
        erMeg ? null : h('button', {
          type: 'button', class: 'knapp liten',
          onclick: async () => {
            const ny = m.rolle === 'admin' ? 'medlem' : 'admin';
            if (ny === 'admin' && !confirm('Gi denne personen admin-tilgang? Admin kan endre og slette alt i treet.')) return;
            try {
              await app.api.settRolle(m.brukerId, ny);
              tegnPaaNytt();
            } catch (e) {
              feilmelding(e);
            }
          }
        }, m.rolle === 'admin' ? 'Fjern admin' : 'Gjør til admin'),
        slekter);
    })));

  const demo = app.api.erDemo ? h('section', {},
    h('h2', {}, 'Demo-modus'),
    h('p', {}, vilHaDemo() ? 'Alle her er oppdiktet. Det du endrer, lagres bare i denne nettleseren.'
      : 'Siden er ikke koblet til Supabase ennå, så alt lagres bare i denne nettleseren. Se slektstre/README.md for hvordan du kobler den til.'),
    h('button', {
      type: 'button', class: 'knapp fare',
      onclick: () => {
        if (!confirm('Slette alle demo-endringer og starte på nytt?')) return;
        app.api.nullstill();
        location.hash = '';
        location.reload();
      }
    }, 'Nullstill demo-data')) : null;

  // ----- Importer -----
  const importer = h('section', {},
    h('h2', {}, 'Importer funn'),
    h('p', {}, 'Har du funn fra slektsgransking i en importblokk, kan du lime den inn og se nøyaktig hva som endres før noe lagres.'),
    h('div', { class: 'handlinger' }, h('a', { class: 'knapp', href: '#/importer' }, 'Importer funn'),
      h('a', { class: 'knapp', href: new URL('../oppskrift/', import.meta.url).href }, 'Slik lager du en blokk')));

  innhold.replaceChildren(...[lukkKnapp(app), h('h1', {}, 'Admin'), inviter, sjekk, importer, slaaSammen, papirkurv, logg, invListe, medListe, demo].filter(Boolean));
  if (slaa) {
    oppdaterSammenslaaing();
    slaaSammen.scrollIntoView({ block: 'start' });
    velgB.focus({ preventScroll: true });
  }
}

function personVelger(app, id, valgt) {
  const personer = [...app.personer].sort((a, b) => (a.ukjent - b.ukjent) || a.navn.localeCompare(b.navn, 'no'));
  return h('select', { id },
    h('option', { value: '' }, '— Velg person —'),
    personer.map((p) => h('option', { value: p.id, selected: p.id === valgt }, navnMedAar(p))));
}

/** Gjør en linje i endringsloggen om til en setning */
export function beskriv(e, navnPaa) {
  const navn = (x) => (x ? (fulltNavn(x) || 'Ukjent person') : '?');
  if (e.tabell === 'personer') {
    const p = e.ny || e.gammel;
    if (e.handling === 'insert') return `la til ${navn(p)}`;
    if (e.handling === 'delete') return `slettet ${navn(p)} for godt`;
    if (!e.gammel.slettet && e.ny.slettet) return e.ny.slattInnI ? `slo sammen ${navn(e.ny)} med ${navnPaa(e.ny.slattInnI)}` : `slettet ${navn(e.ny)}`;
    if (e.gammel.slettet && !e.ny.slettet) return `gjenopprettet ${navn(e.ny)}`;
    const felter = Object.keys(FELTNAVN).filter((f) => f in e.ny && JSON.stringify(e.gammel[f] ?? null) !== JSON.stringify(e.ny[f] ?? null));
    if (!felter.length) return `endret ${navn(e.ny)}`;
    const vis = (f, v) => (v == null || v === '' ? 'tomt' : (f === 'fodt' || f === 'dod') ? visDato(v) : typeof v === 'string' && v.length > 40 ? '…' : String(v));
    return `endret ${navn(e.gammel)}: ` + felter.map((f) => (['historie', 'kilder', 'bildeSti', 'hobbyer'].includes(f)
      ? FELTNAVN[f] : `${FELTNAVN[f]} ${vis(f, e.gammel[f])} → ${vis(f, e.ny[f])}`)).join(', ');
  }
  const r = e.ny || e.gammel;
  const a = navnPaa(r.fra);
  const b = navnPaa(r.til);
  const hva = r.type === 'forelder' ? `${a} som forelder til ${b}` : `${a} og ${b} som partnere`;
  if (e.handling === 'insert') return `koblet ${hva}`;
  if (e.handling === 'delete') return `fjernet koblingen ${hva}`;
  const felter = Object.keys(FELTNAVN).filter((f) => f in e.ny && JSON.stringify(e.gammel[f] ?? null) !== JSON.stringify(e.ny[f] ?? null));
  if (e.gammel.fra !== e.ny.fra || e.gammel.til !== e.ny.til) return `flyttet koblingen ${navnPaa(e.gammel.fra)}–${navnPaa(e.gammel.til)} til ${hva}`;
  return `endret koblingen ${hva}${felter.length ? ` (${felter.map((f) => FELTNAVN[f]).join(', ')})` : ''}`;
}
