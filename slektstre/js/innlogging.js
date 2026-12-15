// Innlogging med e-post: du får en kode på e-post og skriver den inn her.
import { h, feilmelding } from './hjelp.js';

export function visInnlogging(app, rot, { invitasjon, onFerdig }) {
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
          : h('p', { class: 'invitasjon-info ugyldig' }, 'Invitasjonslenken er brukt eller har gått ut. Be om en ny, eller logg inn hvis du allerede har bruker.'))
        : h('p', {}, 'Et privat slektstre for familien. Logg inn med e-posten din for å se det.')
    ];
  }

  function stegEpost() {
    const input = h('input', { type: 'email', id: 'epost', required: true, autocomplete: 'email', placeholder: 'navn@eksempel.no', value: epost });
    const knapp = h('button', { type: 'submit', class: 'knapp primar' }, 'Send meg en innloggingskode');
    const skjema = h('form', { class: 'skjema' },
      h('label', { for: 'epost' }, 'E-post'),
      input,
      knapp,
      erDemo ? h('p', { class: 'hint' }, 'Demo-modus: skriv hvilken som helst e-post. Uten invitasjon logger du inn som admin.') : null);
    skjema.addEventListener('submit', async (e) => {
      e.preventDefault();
      epost = input.value.trim();
      knapp.disabled = true;
      knapp.textContent = 'Sender …';
      try {
        await app.api.sendKode(epost, { nyBruker: !!gyldigInvitasjon });
        stegKode();
      } catch (err) {
        feilmelding(err);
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

export function visIngenTilgang(app, rot) {
  rot.replaceChildren(h('div', { class: 'innlogging-kort' },
    h('div', { class: 'innlogging-logo', 'aria-hidden': 'true' }, '🔒'),
    h('h1', {}, 'Ikke tilgang ennå'),
    h('p', {}, 'Du er logget inn som ', h('strong', {}, app.bruker.epost), ', men er ikke med i slektstreet ennå.'),
    h('p', {}, 'Be den som styrer treet om en invitasjonslenke, og åpne den på denne enheten.'),
    h('button', {
      type: 'button',
      class: 'knapp',
      onclick: async () => {
        await app.api.loggUt();
        location.reload();
      }
    }, 'Logg ut')));
}
