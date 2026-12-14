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

const fireSiffer = (v) => {
  const m = String(v || '').match(/\d{4}/);
  return m ? m[0] : v;
};

export function aarstall(p) {
  const m = String((p && p.fodt) || '').match(/\d{4}/);
  return m ? Number(m[0]) : null;
}

/** "1940–2015", "f. 1998" eller "" */
export function aarKort(p) {
  if (p.fodt && p.dod) return `${fireSiffer(p.fodt)}–${fireSiffer(p.dod)}`;
  if (p.fodt) return `f. ${fireSiffer(p.fodt)}`;
  if (p.dod) return `d. ${fireSiffer(p.dod)}`;
  return '';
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

/** Kort melding nederst på skjermen */
export function melding(tekst, type = 'info') {
  const boks = h('div', { class: `melding melding-${type}`, role: type === 'feil' ? 'alert' : 'status' }, tekst);
  document.body.appendChild(boks);
  requestAnimationFrame(() => boks.classList.add('vis'));
  setTimeout(() => {
    boks.classList.remove('vis');
    setTimeout(() => boks.remove(), 400);
  }, type === 'feil' ? 6000 : 3500);
}

export function feilmelding(e) {
  const tekst = (e && (e.message || e.error_description || e.msg)) || String(e);
  console.error(e);
  melding(tekst, 'feil');
}

export const sorterEtterAlder = (a, b) => (aarstall(a) ?? 9999) - (aarstall(b) ?? 9999);
