// Søk etter navn i toppfeltet: treff mens man skriver, med årstall og slektskap, og tastatur.
import { h, initialer } from './hjelp.js';
import { aarKort } from './person.js';
import { FARGER } from './relasjoner.js';

const MAKS = 8;

/** Uten aksenter og med å/aa, ø og æ likt, så «aase», «åse» og «Åse» gir samme treff */
export function brett(tekst) {
  return String(tekst || '').toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/aa/g, 'a')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Alle navnene til en person som ord: fornavn, mellomnavn, etternavn, født som og andre navn */
function navneord(p) {
  return brett([p.fornavn, p.mellomnavn, p.etternavn, p.fodenavn, p.andreNavn].filter(Boolean).join(' ')).split(' ').filter(Boolean);
}

/**
 * Personer som passer til søket, best først: [{ person, poeng }]. Hvert ord i søket må være
 * starten på et av navnene («ka ber» finner Kari Berg), eller et årstall personen er født eller døde i.
 */
export function sokPersoner(personer, sporring) {
  const ord = brett(sporring).split(' ').filter(Boolean);
  if (!ord.length) return [];
  const hel = brett(sporring);
  const ut = [];
  for (const p of personer) {
    if (p.ukjent) continue;
    const navn = navneord(p);
    const aar = [p.fodt, p.dod].map((d) => String(d || '').slice(0, 4));
    let poeng = 0;
    let passer = true;
    for (const [i, o] of ord.entries()) {
      if (/^\d+$/.test(o)) {
        if (aar.some((a) => a.startsWith(o))) poeng += 2;
        else passer = false;
        continue;
      }
      const j = navn.findIndex((n) => n.startsWith(o));
      if (j < 0) {
        passer = false;
        break;
      }
      poeng += navn[j] === o ? 3 : 1;
      if (i === 0 && j === 0) poeng += 2; // fornavnet først
    }
    if (!passer) continue;
    if (brett(p.navn) === hel) poeng += 10;
    else if (brett(p.navn).startsWith(hel)) poeng += 4;
    ut.push({ person: p, poeng });
  }
  return ut.sort((a, b) => b.poeng - a.poeng || a.person.navn.localeCompare(b.person.navn, 'no') ||
    String(a.person.fodt || '').localeCompare(String(b.person.fodt || '')));
}

/** Navnet med ordene som passer, uthevet */
function uthev(navn, ord) {
  return navn.split(/(\s+)/).map((del) => {
    const b = brett(del);
    const o = ord.find((x) => x && b.startsWith(x));
    if (!o || !b) return del;
    // Like mange tegn i originalen som i det brettede ordet (nesten alltid likt)
    const n = Math.min(del.length, o.length);
    return [h('mark', {}, del.slice(0, n)), del.slice(n)];
  });
}

/**
 * Kobler søkefeltet til en liste med treff. `relasjon(id)` gir { tekst, type } sett fra meg,
 * og `velg(person)` kalles når et treff velges. `les(person)` gir hvert treff en knapp rett til
 * personsiden (ingen knapp når den gir null, for eksempel når trykket på treffet går dit uansett).
 */
export function kobleSok(felt, liste, { personer, relasjon, velg, les = () => null }) {
  let treff = [];
  let aktiv = -1;
  let flere = 0;

  felt.setAttribute('role', 'combobox');
  felt.setAttribute('aria-autocomplete', 'list');
  felt.setAttribute('aria-expanded', 'false');
  felt.setAttribute('aria-controls', liste.id);
  liste.setAttribute('role', 'listbox');
  liste.setAttribute('aria-label', 'Treff');

  const lukk = () => {
    liste.hidden = true;
    felt.setAttribute('aria-expanded', 'false');
    felt.removeAttribute('aria-activedescendant');
    aktiv = -1;
  };

  const marker = (i) => {
    aktiv = i;
    for (const [j, el] of [...liste.querySelectorAll('.sok-treff')].entries()) {
      el.setAttribute('aria-selected', String(j === i));
      if (j === i) {
        felt.setAttribute('aria-activedescendant', el.id);
        el.scrollIntoView({ block: 'nearest' });
      }
    }
  };

  const ta = (i) => {
    const p = treff[i];
    if (!p) return;
    felt.value = '';
    lukk();
    felt.blur();
    velg(p);
  };

  // Musen og fingeren får en egen knapp. Med tastaturet: Shift + Enter
  const tilSiden = (p) => {
    felt.value = '';
    lukk();
    felt.blur();
    les(p)();
  };
  const lesKnapp = (p) => (les(p)
    ? h('button', { type: 'button', class: 'sok-les', tabindex: '-1', title: `Les om ${p.navn}`, onclick: (e) => { e.stopPropagation(); tilSiden(p); } }, 'Les')
    : null);

  const vis = () => {
    const q = felt.value.trim();
    if (!q) {
      treff = [];
      lukk();
      return;
    }
    const alle = sokPersoner(personer(), q);
    treff = alle.slice(0, MAKS).map((t) => t.person);
    flere = alle.length - treff.length;
    const ord = brett(q).split(' ').filter((o) => o && !/^\d+$/.test(o));
    const rader = treff.map((p, i) => {
      const r = relasjon(p.id) || {};
      const info = [aarKort(p), r.tekst ? r.tekst.replace(/\s*\(.*\)$/, '') : null, p.bosted || p.fodested].filter(Boolean);
      const bilde = h('span', { class: 'sok-bilde' }, p.bilde ? h('img', { src: p.bilde, alt: '' }) : initialer(p.navn));
      bilde.style.setProperty('--farge', FARGER[r.type] || FARGER.ukjent);
      return h('li', {
        id: `sok-treff-${i}`, class: 'sok-treff', role: 'option', 'aria-selected': 'false',
        onpointerdown: (e) => e.preventDefault(), // feltet beholder fokus til treffet er valgt
        onclick: () => ta(i),
        onpointermove: () => { if (aktiv !== i) marker(i); }
      },
      bilde,
      h('span', { class: 'sok-tekst' },
        h('span', { class: 'sok-navn' }, uthev(p.navn, ord)),
        info.length ? h('span', { class: 'sok-info' }, info.join(' · ')) : null),
      lesKnapp(p));
    });
    const mer = flere > 0 ? h('li', { class: 'sok-mer', role: 'presentation' }, `${flere} til – skriv mer for å finne færre`) : null;
    const ingen = !treff.length ? h('li', { class: 'sok-mer', role: 'presentation' }, `Ingen heter «${q}»`) : null;
    liste.replaceChildren(...rader, mer || ingen || '');
    liste.hidden = false;
    felt.setAttribute('aria-expanded', 'true');
    marker(treff.length ? 0 : -1);
  };

  felt.addEventListener('input', vis);
  felt.addEventListener('focus', () => { if (felt.value.trim()) vis(); });
  felt.addEventListener('blur', () => setTimeout(lukk, 120));
  felt.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (liste.hidden) vis();
      if (!treff.length) return;
      const steg = e.key === 'ArrowDown' ? 1 : -1;
      marker((aktiv + steg + treff.length) % treff.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const valgt = treff[Math.max(aktiv, 0)];
      if (valgt && e.shiftKey && les(valgt)) tilSiden(valgt);
      else if (valgt) ta(Math.max(aktiv, 0));
      else if (felt.value.trim()) {
        felt.classList.add('ingen-treff');
        setTimeout(() => felt.classList.remove('ingen-treff'), 900);
      }
    } else if (e.key === 'Escape') {
      if (!liste.hidden) {
        e.preventDefault();
        lukk();
      } else if (felt.value) felt.value = '';
      else felt.blur();
    }
  });
  return { lukk };
}
