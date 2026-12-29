// Små hjelpefunksjoner som brukes i hele appen

export const $ = (sel, rot = document) => rot.querySelector(sel);

/** Lager et HTML-element: h('div', { class: 'x', onclick: fn }, 'tekst', barn) */
export function h(tag, attrs = {}, ...barn) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const b of barn.flat(Infinity)) {
    if (b == null || b === false) continue;
    e.append(b instanceof Node ? b : String(b));
  }
  return e;
}

export const stor = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function initialer(navn) {
  const deler = String(navn || '?').trim().split(/\s+/);
  const forste = deler[0] ? deler[0][0] : '?';
  const siste = deler.length > 1 ? deler[deler.length - 1][0] : '';
  return (forste + siste).toUpperCase();
}

/** Deler tekst i avsnitt på tomme linjer */
export function avsnitt(tekst) {
  return String(tekst || '')
    .split(/\n\s*\n/)
    .map((a) => a.trim())
    .filter(Boolean)
    .map((a) => h('p', {}, a));
}

/** Gjør et bilde mindre (og til JPEG) før opplasting */
export async function skalerBilde(fil, maks = 1400, kvalitet = 0.85) {
  const url = URL.createObjectURL(fil);
  try {
    const img = await new Promise((ok, feil) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => feil(new Error('Kunne ikke lese bildet'));
      i.src = url;
    });
    const skala = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * skala);
    c.height = Math.round(img.naturalHeight * skala);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', kvalitet));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Kort melding nederst på skjermen, eventuelt med en knapp (f.eks. «Angre») */
export function melding(tekst, type = 'info', { knapp = null, varighet = null } = {}) {
  const boks = h('div', { class: `melding melding-${type}`, role: type === 'feil' ? 'alert' : 'status' }, h('span', {}, tekst));
  const fjern = () => {
    boks.classList.remove('vis');
    setTimeout(() => boks.remove(), 400);
  };
  if (knapp) {
    boks.appendChild(h('button', {
      type: 'button',
      class: 'melding-knapp',
      onclick: () => {
        fjern();
        knapp.onclick();
      }
    }, knapp.tekst));
  }
  document.body.appendChild(boks);
  requestAnimationFrame(() => boks.classList.add('vis'));
  setTimeout(fjern, varighet || (knapp ? 9000 : type === 'feil' ? 6000 : 3500));
}

/** Teksten i en feil, uansett om den kommer fra Supabase, nettleseren eller koden vår */
export function feiltekst(e) {
  return (e && (e.message || e.error_description || e.msg)) || String(e);
}

export function feilmelding(e) {
  console.error(e);
  melding(feiltekst(e), 'feil');
}

const stilarkene = new Map();
/** Henter et stilark første gang siden som bruker det, åpnes. Er det alt på siden, brukes det. */
export function stilark(fil) {
  if (!stilarkene.has(fil)) {
    stilarkene.set(fil, document.querySelector(`link[rel="stylesheet"][href$="${fil}"]`) ? Promise.resolve() : new Promise((ok) => {
      const ark = h('link', { rel: 'stylesheet', href: new URL(`../${fil}`, import.meta.url).href });
      ark.onload = ark.onerror = ok;
      document.head.append(ark);
    }));
  }
  return stilarkene.get(fil);
}
