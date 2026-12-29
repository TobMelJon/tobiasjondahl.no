// Innlogging med e-post og kode, og meldingen til dem som ikke har tilgang til huset.
const { h, btn } = window.SV;

const kort = (...barn) => h('div', { class: 'inn' }, h('div', { class: 'inn-kort' }, barn), h('a', { class: 'inn-ut', href: '/' }, 'Til forsiden'));
const feiltekst = () => h('p', { class: 'flag crit', role: 'alert', hidden: true });

/** invitert: kom hit fra lenken eieren sendte. Bare da lages det en ny bruker for en ukjent e-post. */
export function innlogging({ api, invitert, melding, ferdig }) {
  const rot = kort();
  const boks = rot.firstChild;
  let epost = '';
  const steg = (sendt) => {
    const feil = feiltekst();
    const inp = sendt
      ? h('input', { type: 'text', id: 'inn_kode', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6,10}', maxlength: 10, required: true })
      : h('input', { type: 'email', id: 'inn_epost', autocomplete: 'email', required: true, value: epost });
    const knapp = h('button', { type: 'submit', class: 'btn primary bred' }, sendt ? 'Logg inn' : 'Send meg en kode');
    const skjema = h('form', { class: 'inn-skjema', onsubmit: async (e) => {
      e.preventDefault(); feil.hidden = true; knapp.disabled = true;
      try {
        if (sendt) { await api.bekreftKode(epost, inp.value.trim()); await ferdig(); return; }
        epost = inp.value.trim(); await api.sendKode(epost, { nyBruker: invitert }); steg(true);
      } catch (x) { feil.textContent = x.message; feil.hidden = false; } finally { knapp.disabled = false; }
    } },
    h('label', { for: inp.id, text: sendt ? 'Kode fra e-posten' : 'E-post' }), inp, feil, knapp);
    boks.replaceChildren(
      h('h1', { text: 'Huset' }),
      h('p', { class: 'lede', text: sendt ? `Vi har sendt en e-post til ${epost}. Skriv inn koden, eller trykk på lenken i den. Se i søppelpost hvis den ikke dukker opp.` : invitert ? 'Du er invitert. Skriv e-postadressen du ble invitert med, så får du en kode.' : 'Dette er en privat app. Logg inn med e-posten din. Er du logget inn i slektstreet på denne enheten, er det samme innlogging.' }),
      melding && !sendt ? h('p', { class: 'banner', text: melding }) : null || '',
      skjema,
      sendt || invitert ? '' : h('p', { class: 'small', text: 'Har du ikke tilgang ennå? Hør med Tobias.' }),
      sendt ? btn('Bruk en annen e-post', () => steg(false), 'ghost') : h('a', { class: 'small', href: '?demo' }, 'Se et eksempelhus uten å logge inn'));
    inp.focus();
  };
  queueMicrotask(() => steg(false));
  return rot;
}

export function ingenTilgang({ epost, provIgjen, loggUt }) {
  return kort(
    h('h1', { class: 'lang', text: 'Du er ikke med her ennå' }),
    h('p', { class: 'lede' }, 'Du er logget inn som ', h('b', { text: epost }), '. Denne appen har sin egen tilgangsliste, og den e-posten står ikke på den.'),
    h('p', { class: 'lede', text: 'Skulle du hatt tilgang? Hør med Tobias, og prøv igjen.' }),
    h('div', { class: 'acts' }, btn('Prøv igjen', provIgjen, 'primary'), btn('Logg ut', loggUt)),
    h('a', { class: 'small', href: '?demo' }, 'Se et eksempelhus'));
}

export function ikkeKontakt({ tekst, provIgjen }) {
  return kort(h('h1', { class: 'lang', text: 'Får ikke åpnet huset' }), h('p', { class: 'lede', text: tekst }), h('div', { class: 'acts' }, btn('Prøv igjen', provIgjen, 'primary')));
}
