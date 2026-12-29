// Innlogging med e-post: du får en kode på e-post og skriver den inn her.
import { h, feilmelding } from './hjelp.js';
import { IKKE_TILGANG } from './api-supabase.js';

export function visInnlogging(app, rot, { invitasjon, kode = null, onFerdig }) {
  let epost = '';
  const erDemo = app.api.erDemo;
  const gyldigInvitasjon = invitasjon && invitasjon.gyldig;

  const kort = h('div', { class: 'innlogging-kort' });
  rot.replaceChildren(kort);

  function hode() {
    return [
      h('div', { class: 'innlogging-logo', 'aria-hidden': 'true' }, '🌳'),
      h('h1', {}, 'Slekta vår'),
      invitasjon
        ? (gyldigInvitasjon
          ? h('p', { class: 'invitasjon-info' }, 'Du er invitert til å ta over karakteren ', h('strong', {}, invitasjon.navn), ' i slektstreet.')
          : h('p', { class: 'invitasjon-info ugyldig' }, 'Invitasjonslenken er brukt eller har gått ut. Hør med Tobias om en ny, eller logg inn hvis du allerede har bruker.'))
        : h('p', {}, 'Et privat slektstre for familien. Logg inn med e-posten din for å se det.')
    ];
  }

  function stegEpost() {
    const input = h('input', { type: 'email', id: 'epost', required: true, autocomplete: 'email', placeholder: 'navn@eksempel.no', value: epost });
    const knapp = h('button', { type: 'submit', class: 'knapp primar' }, 'Send meg en innloggingskode');
    const svar = h('p', { class: 'invitasjon-info ugyldig', role: 'alert', hidden: true });
    const skjema = h('form', { class: 'skjema' },
      h('label', { for: 'epost' }, 'E-post'),
      input,
      svar,
      knapp,
      gyldigInvitasjon ? null : h('p', { class: 'be-om-tilgang' }, 'Har du ikke tilgang ennå? ', h('strong', {}, 'Hør med Tobias.')),
      erDemo ? h('p', { class: 'hint' }, 'Demo-modus: skriv hvilken som helst e-post. Uten invitasjon logger du inn som admin.') : null);
    skjema.addEventListener('submit', async (e) => {
      e.preventDefault();
      epost = input.value.trim();
      svar.hidden = true;
      knapp.disabled = true;
      knapp.textContent = 'Sender …';
      try {
        // Ny bruker er lov med en gyldig invitasjonslenke, eller når admin har koblet e-posten til noen
        const nyBruker = !!gyldigInvitasjon || await app.api.epostErInvitert(epost).catch(() => false);
        await app.api.sendKode(epost, { nyBruker, invitasjon: gyldigInvitasjon ? kode : null });
        stegKode();
      } catch (err) {
        // Ukjent e-post er det vanligste, og svaret må bli stående. Resten vises som ellers.
        if (err && err.message === IKKE_TILGANG) {
          svar.textContent = err.message;
          svar.hidden = false;
        } else feilmelding(err);
        knapp.disabled = false;
        knapp.textContent = 'Send meg en innloggingskode';
      }
    });
    kort.replaceChildren(...hode(), skjema);
    input.focus();
  }

  function stegKode() {
    const input = h('input', {
      type: 'text', id: 'kode', inputmode: 'numeric', autocomplete: 'one-time-code',
      pattern: '[0-9]{6,10}', maxlength: '10', required: true, placeholder: '123456'
    });
    const knapp = h('button', { type: 'submit', class: 'knapp primar' }, 'Logg inn');
    const skjema = h('form', { class: 'skjema' },
      h('p', {}, 'Vi har sendt en e-post til ', h('strong', {}, epost), '. Skriv inn koden fra e-posten:'),
      h('label', { for: 'kode' }, 'Kode fra e-posten'),
      input,
      knapp,
      erDemo
        ? h('p', { class: 'hint' }, 'Demo-modus: skriv hvilke som helst seks siffer.')
        : h('p', { class: 'hint' }, 'Fikk du en lenke i stedet for en kode? Trykk på den, så blir du logget inn. Finner du ikke e-posten, se i søppelpost.'),
      h('button', { type: 'button', class: 'lenkeknapp', onclick: stegEpost }, 'Bruk en annen e-post'));
    skjema.addEventListener('submit', async (e) => {
      e.preventDefault();
      knapp.disabled = true;
      knapp.textContent = 'Logger inn …';
      try {
        await app.api.bekreftKode(epost, input.value.trim());
        onFerdig();
      } catch (err) {
        feilmelding(err);
        knapp.disabled = false;
        knapp.textContent = 'Logg inn';
      }
    });
    kort.replaceChildren(...hode(), skjema);
    input.focus();
  }

  stegEpost();
}

/** Finner invitasjonskoden i en innlimt lenke (…?invitasjon=KODE) eller i en kode alene */
export function lesInvitasjonskode(tekst) {
  const t = String(tekst || '').trim();
  if (!t) return null;
  const treff = t.match(/[?&#]invitasjon=([^&#\s]+)/);
  if (treff) {
    try {
      return decodeURIComponent(treff[1]);
    } catch {
      return treff[1];
    }
  }
  return /^[A-Za-z0-9_-]{8,}$/.test(t) ? t : null;
}

export function visIngenTilgang(app, rot, { feil = null, onInvitasjon = null } = {}) {
  const input = h('input', {
    type: 'text', id: 'invitasjonslenke', autocomplete: 'off', autocapitalize: 'off',
    autocorrect: 'off', spellcheck: 'false', placeholder: 'Lim inn lenken her'
  });
  const knapp = h('button', { type: 'submit', class: 'knapp primar' }, 'Bruk invitasjonen');
  const svar = h('p', { class: 'invitasjon-info ugyldig', role: 'alert', hidden: true });
  const skjema = h('form', { class: 'skjema' },
    h('label', { for: 'invitasjonslenke' }, 'Invitasjonslenke'),
    input,
    svar,
    knapp);
  skjema.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kode = lesInvitasjonskode(input.value);
    if (!kode) {
      svar.textContent = 'Fant ingen invitasjon i det du limte inn. Kopier hele lenken fra meldingen du fikk.';
      svar.hidden = false;
      input.focus();
      return;
    }
    knapp.disabled = true;
    knapp.textContent = 'Kobler deg til …';
    await onInvitasjon(kode);
  });

  rot.replaceChildren(h('div', { class: 'innlogging-kort' },
    h('div', { class: 'innlogging-logo', 'aria-hidden': 'true' }, '🔒'),
    h('h1', {}, 'Ikke tilgang ennå'),
    h('p', {}, 'Du er logget inn som ', h('strong', {}, app.bruker.epost), ', men er ikke med i slektstreet ennå.'),
    feil
      ? h('p', { class: 'invitasjon-info ugyldig', role: 'alert' },
        'Invitasjonen kunne ikke brukes: ', h('strong', {}, /[.!?]$/.test(feil) ? feil : feil + '.'),
        /brukt|utløpt|Ugyldig/i.test(feil) ? ' Hør med Tobias om en ny lenke.' : '')
      : null,
    onInvitasjon
      ? [
        h('p', {}, 'Har du fått en invitasjonslenke? Lim den inn her, så blir du koblet til karakteren din.'),
        skjema,
        h('p', { class: 'hint' }, 'Har du ingen lenke? Hør med Tobias.')
      ]
      : h('p', {}, 'Hør med Tobias om en invitasjonslenke, og åpne den på denne enheten.'),
    h('button', {
      type: 'button',
      class: 'knapp',
      style: { marginTop: '18px' },
      onclick: async () => {
        await app.api.loggUt();
        location.reload();
      }
    }, 'Logg ut')));
}
