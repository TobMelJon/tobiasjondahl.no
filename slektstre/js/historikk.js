// Historikk for én person (bare admin ser endringsloggen): hvem endret hva og når,
// og for teksten om personen kan en tidligere versjon vises og hentes tilbake.
import { h, feilmelding, melding } from './hjelp.js';
import { sideSkall, ikkeFunnet, mdNoder } from './profil.js';
import { beskriv, tidspunkt } from './admin.js';
import { fulltNavn } from './person.js';

export async function visHistorikk(app, side, id) {
  const p = app.slekt.byId.get(id);
  if (!p) return ikkeFunnet(app, side, id);
  const { artikkel, kropp } = sideSkall(app, p, 'historikk');
  side.replaceChildren(artikkel);
  if (!app.erAdmin()) {
    kropp.append(h('p', { class: 'dempet' }, 'Bare admin kan se historikken.'));
    return;
  }
  kropp.append(h('p', { class: 'dempet' }, 'Laster …'));

  let endringer;
  try {
    endringer = await app.api.hentEndringer(200, id);
  } catch (e) {
    feilmelding(e);
    kropp.replaceChildren(h('p', { class: 'dempet' }, 'Kunne ikke hente historikken.'));
    return;
  }
  if (!artikkel.isConnected) return;

  const alle = new Map([...app.personer, ...app.slettede].map((x) => [x.id, x]));
  const navnPaa = (x) => (alle.has(x) ? alle.get(x).navn : 'Ukjent person');
  const hvem = (brukerId) => {
    const x = [...alle.values()].find((q) => q.brukerId && q.brukerId === brukerId);
    return x ? x.navn : (brukerId ? 'En bruker' : 'Systemet');
  };

  const rader = endringer.map((e) => {
    const tekstEndret = e.tabell === 'personer' && e.handling === 'update' && e.gammel && e.ny &&
      (e.gammel.historie || '') !== (e.ny.historie || '');
    const forrige = h('div', { class: 'historikk-tekst', hidden: true });
    const visForrige = tekstEndret ? h('button', {
      type: 'button', class: 'lenke-knapp',
      onclick: () => {
        forrige.hidden = !forrige.hidden;
        visForrige.textContent = forrige.hidden ? 'Vis teksten slik den var før' : 'Skjul';
        if (!forrige.hidden && !forrige.childNodes.length) {
          forrige.append(...(e.gammel.historie ? mdNoder(app, e.gammel.historie) : [h('p', { class: 'dempet' }, 'Teksten var tom.')]),
            app.kanRedigere(p) ? h('button', {
              type: 'button', class: 'knapp liten',
              onclick: async () => {
                if (!confirm(`Hente tilbake teksten om ${p.navn} slik den var før denne endringen? Teksten som står der nå, blir erstattet (men ligger fortsatt i historikken).`)) return;
                try {
                  await app.api.lagrePerson({ id: p.id, historie: e.gammel.historie || '' });
                  melding('Teksten er hentet tilbake.', 'ok');
                  await app.lastPersoner();
                  app.ga(`#/person/${p.id}`);
                } catch (err) {
                  feilmelding(err);
                }
              }
            }, 'Hent tilbake denne versjonen') : null);
        }
      }
    }, 'Vis teksten slik den var før') : null;
    return h('li', {},
      h('span', { class: 'logg-tid' }, tidspunkt(e.tid)),
      h('span', {}, h('strong', {}, hvem(e.brukerId)), ' ', beskriv(e, navnPaa)),
      visForrige ? h('div', {}, visForrige) : null,
      forrige);
  });

  kropp.replaceChildren(
    h('section', { class: 'wiki-seksjon historikk' },
      h('h2', {}, `Endringer på siden til ${fulltNavn(p) || 'Ukjent person'}`),
      rader.length ? h('ul', { class: 'logg' }, rader) : h('p', { class: 'dempet' }, 'Ingen endringer er logget ennå.'),
      rader.length >= 200 ? h('p', { class: 'hint' }, 'Viser de 200 siste endringene.') : null));
}
