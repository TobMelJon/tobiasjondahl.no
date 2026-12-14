// Adminsiden: invitasjoner og medlemmer.
import { h, feilmelding, melding } from './hjelp.js';
import { lukkKnapp, personBrikke, visInvitasjon, invitasjonsLenke } from './profil.js';

const dato = (iso) => (iso ? new Date(iso).toLocaleDateString('no-NO', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export async function visAdmin(app, side) {
  if (!app.erAdmin()) {
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app), h('h1', {}, 'Bare for admin')));
    return;
  }
  const innhold = h('article', { class: 'side-innhold admin' }, lukkKnapp(app), h('h1', {}, 'Admin'), h('p', { class: 'dempet' }, 'Laster …'));
  side.replaceChildren(innhold);

  let invitasjoner, medlemmer;
  try {
    [invitasjoner, medlemmer] = await Promise.all([app.api.hentInvitasjoner(), app.api.hentMedlemmer()]);
  } catch (e) {
    feilmelding(e);
    return;
  }
  const navnPaa = (id) => (app.slekt.byId.get(id) || { navn: '(slettet)' }).navn;
  const nå = Date.now();

  // ----- Inviter -----
  const utenBruker = app.personer.filter((p) => !p.brukerId).sort((a, b) => a.navn.localeCompare(b.navn, 'no'));
  const ventende = new Set(invitasjoner.filter((i) => !i.brukt && new Date(i.utloper) > nå).map((i) => i.personId));
  const invitasjonBoks = h('div', { class: 'invitasjon-boks', hidden: true });

  const inviter = h('section', {},
    h('h2', {}, 'Inviter familien'),
    h('p', {}, 'Lag en invitasjonslenke og send den til personen. Når de åpner lenken og logger inn med e-posten sin, tar de over karakteren sin og kan fylle ut sin egen profil.'),
    invitasjonBoks,
    utenBruker.length
      ? h('ul', { class: 'admin-liste' }, utenBruker.map((p) => h('li', {},
        personBrikke(app, p.id),
        ventende.has(p.id) ? h('span', { class: 'merke' }, 'Invitert') : null,
        h('button', {
          type: 'button', class: 'knapp liten',
          onclick: async () => {
            try {
              const inv = await app.api.lagInvitasjon(p.id);
              visInvitasjon(invitasjonBoks, p.navn, inv.kode);
              invitasjonBoks.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch (e) {
              feilmelding(e);
            }
          }
        }, 'Lag lenke'))))
      : h('p', { class: 'dempet' }, 'Alle personer i treet har egen bruker.'));

  // ----- Invitasjoner -----
  const status = (i) => (i.brukt ? `Brukt ${dato(i.brukt)}` : new Date(i.utloper) < nå ? 'Utløpt' : `Venter, gjelder til ${dato(i.utloper)}`);
  const invListe = h('section', {},
    h('h2', {}, 'Invitasjoner'),
    invitasjoner.length
      ? h('ul', { class: 'admin-liste' }, invitasjoner.map((i) => h('li', {},
        h('span', { class: 'admin-navn' }, navnPaa(i.personId)),
        h('span', { class: `merke${i.brukt ? ' ok' : ''}` }, status(i)),
        !i.brukt && new Date(i.utloper) > nå ? h('button', {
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
              visAdmin(app, side);
            } catch (e) {
              feilmelding(e);
            }
          }
        }, 'Slett'))))
      : h('p', { class: 'dempet' }, 'Ingen invitasjoner ennå.'));

  // ----- Medlemmer -----
  const medListe = h('section', {},
    h('h2', {}, 'Medlemmer'),
    h('ul', { class: 'admin-liste' }, medlemmer.map((m) => {
      const p = app.personer.find((x) => x.brukerId === m.brukerId);
      const erMeg = m.brukerId === app.meg.brukerId;
      return h('li', {},
        p ? personBrikke(app, p.id) : h('span', { class: 'admin-navn' }, 'Bruker uten karakter'),
        h('span', { class: `merke${m.rolle === 'admin' ? ' ok' : ''}` }, m.rolle === 'admin' ? 'Admin' : 'Medlem'),
        erMeg ? null : h('button', {
          type: 'button', class: 'knapp liten',
          onclick: async () => {
            const ny = m.rolle === 'admin' ? 'medlem' : 'admin';
            if (ny === 'admin' && !confirm('Gi denne personen admin-tilgang? Admin kan endre og slette alt i treet.')) return;
            try {
              await app.api.settRolle(m.brukerId, ny);
              visAdmin(app, side);
            } catch (e) {
              feilmelding(e);
            }
          }
        }, m.rolle === 'admin' ? 'Fjern admin' : 'Gjør til admin'));
    })));

  const demo = app.api.erDemo ? h('section', {},
    h('h2', {}, 'Demo-modus'),
    h('p', {}, 'Siden er ikke koblet til Supabase ennå, så alt lagres bare i denne nettleseren. Se slektstre/README.md for hvordan du kobler den til.'),
    h('button', {
      type: 'button', class: 'knapp fare',
      onclick: () => {
        if (!confirm('Slette alle demo-endringer og starte på nytt?')) return;
        app.api.nullstill();
        location.hash = '';
        location.reload();
      }
    }, 'Nullstill demo-data')) : null;

  innhold.replaceChildren(...[lukkKnapp(app), h('h1', {}, 'Admin'), inviter, invListe, medListe, demo].filter(Boolean));
}
