/*
 * Interaktivt, illustrert slektstre.
 * Leser personene fra data.js (window.SLEKT) og tegner dem som et tre i SVG:
 * forfedrene i trekronen, "rot"-personen ved stammen, søsken ved siden av
 * og etterkommere som røtter under bakken.
 */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const R = 42;          // radius på personsirklene
  const SLOT = 190;      // horisontal avstand mellom personer
  const GEN = 210;       // vertikal avstand mellom generasjoner
  const BAKKE = 140;     // y-posisjon til bakken
  const NED_GEN = 180;   // avstand mellom generasjoner under bakken
  const MIN_K = 0.15, MAKS_K = 3;

  const FARGER = {
    rot: '#c8961c', far: '#2f6690', mor: '#b4533b',
    sosken: '#5b8a3c', etterkommer: '#7b5ea7'
  };
  const SIDENAVN = {
    rot: 'Meg', far: 'Farsiden', mor: 'Morsiden',
    sosken: 'Søsken', etterkommer: 'Etterkommere'
  };
  const BLADFARGER = ['#5f8f4e', '#7aa65a', '#4c7a3f', '#8db65f', '#6b9a4a', '#a3c46e', '#d39a3a', '#c9822f'];

  const $ = (id) => document.getElementById(id);
  const svg = $('tre');
  const gVerden = $('verden');
  const panel = $('panel');
  const header = document.querySelector('.topp');
  const redusertBevegelse = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const DATA = window.SLEKT;
  if (!DATA || !Array.isArray(DATA.personer)) return feil('Fant ingen slektsdata. Sjekk at data.js lastes.');

  const personer = new Map(DATA.personer.map((p) => [p.id, p]));
  const rotId = DATA.rot;
  const rot = personer.get(rotId);
  if (!rot) return feil(`Fant ikke rot-personen «${rotId}» i data.js.`);

  // Hvem er barn av hvem
  const barnAv = new Map();
  for (const p of personer.values()) {
    for (const f of [p.far, p.mor]) {
      if (!f) continue;
      if (!barnAv.has(f)) barnAv.set(f, []);
      barnAv.get(f).push(p.id);
    }
  }

  // ---------- Hjelpefunksjoner ----------
  function feil(tekst) {
    const e = $('feil');
    e.textContent = tekst;
    e.hidden = false;
  }

  function el(navn, attrs = {}, forelder) {
    const e = document.createElementNS(NS, navn);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (forelder) forelder.appendChild(e);
    return e;
  }

  const stor = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function aarstall(p) {
    const m = String((p && p.fodt) || '').match(/\d{4}/);
    return m ? Number(m[0]) : 9999;
  }
  const kortAar = (v) => { const m = String(v || '').match(/\d{4}/); return m ? m[0] : v; };

  function aarKort(p) {
    if (p.fodt && p.dod) return `${kortAar(p.fodt)}–${kortAar(p.dod)}`;
    if (p.fodt) return `f. ${kortAar(p.fodt)}`;
    if (p.dod) return `d. ${kortAar(p.dod)}`;
    return '';
  }

  function aarLang(p) {
    if (p.fodt && p.dod) return `${p.fodt} – ${p.dod}`;
    if (p.fodt) return `Født ${p.fodt}`;
    if (p.dod) return `Død ${p.dod}`;
    return '';
  }

  function initialer(navn) {
    const deler = String(navn || '?').trim().split(/\s+/);
    const forste = deler[0] ? deler[0][0] : '?';
    const siste = deler.length > 1 ? deler[deler.length - 1][0] : '';
    return (forste + siste).toUpperCase();
  }

  // Fast tilfeldighet, slik at bladene havner likt hver gang
  let frø = 20241214;
  function rnd() {
    frø |= 0; frø = (frø + 0x6D2B79F5) | 0;
    let t = Math.imul(frø ^ (frø >>> 15), 1 | frø);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const tilfeldig = (liste) => liste[Math.floor(rnd() * liste.length)];

  // ---------- Plassering ----------
  const info = new Map();

  // Forfedre: rekursivt oppover, hver "blad-person" får sin egen plass
  let nesteSlot = 0;
  function forfedre(id, gen, sti, barnId) {
    if (!personer.has(id) || info.has(id)) return null;
    const p = personer.get(id);
    const i = {
      id, gen, sti, barnId,
      type: gen === 0 ? 'rot' : 'forfar',
      side: gen === 0 ? 'rot' : sti[0],
      y: -gen * GEN
    };
    info.set(id, i);
    const xs = [];
    const fx = p.far ? forfedre(p.far, gen + 1, [...sti, 'far'], id) : null;
    if (fx !== null) xs.push(fx);
    const mx = p.mor ? forfedre(p.mor, gen + 1, [...sti, 'mor'], id) : null;
    if (mx !== null) xs.push(mx);
    i.x = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : (nesteSlot++) * SLOT;
    return i.x;
  }
  forfedre(rotId, 0, [], null);
  const rotInfo = info.get(rotId);

  // Søsken: ved siden av rot-personen, eldre til venstre og yngre til høyre
  const sosken = [...personer.values()].filter((p) =>
    p.id !== rotId && !info.has(p.id) &&
    ((rot.far && p.far === rot.far) || (rot.mor && p.mor === rot.mor)));
  const rotAar = aarstall(rot);
  const eldre = sosken.filter((p) => aarstall(p) < rotAar).sort((a, b) => aarstall(b) - aarstall(a));
  const yngre = sosken.filter((p) => aarstall(p) >= rotAar).sort((a, b) => aarstall(a) - aarstall(b));
  const leggTilSosken = (p, x) => info.set(p.id, {
    id: p.id, gen: 0, type: 'sosken', side: 'sosken', x, y: 0,
    halv: !(p.far === rot.far && p.mor === rot.mor)
  });
  eldre.forEach((p, n) => leggTilSosken(p, rotInfo.x - SLOT * (n + 1)));
  yngre.forEach((p, n) => leggTilSosken(p, rotInfo.x + SLOT * (n + 1)));

  // Etterkommere: under bakken, sentrert under rot-personen
  const nedInfo = new Map();
  let nedSlot = 0;
  function etterkommere(id, dybde, sti) {
    const barn = (barnAv.get(id) || [])
      .filter((b) => !info.has(b) && !nedInfo.has(b))
      .sort((a, b) => aarstall(personer.get(a)) - aarstall(personer.get(b)));
    const xs = [];
    for (const b of barn) {
      const p = personer.get(b);
      const steg = p.kjonn === 'k' ? 'datter' : p.kjonn === 'm' ? 'sønn' : 'barn';
      const i = {
        id: b, gen: -(dybde + 1), sti: [...sti, steg], forelderId: id,
        type: 'etterkommer', side: 'etterkommer',
        y: BAKKE + 150 + dybde * NED_GEN
      };
      nedInfo.set(b, i);
      const ux = etterkommere(b, dybde + 1, i.sti);
      i.x = ux !== null ? ux : (nedSlot++) * SLOT;
      xs.push(i.x);
    }
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  }
  const nedSenter = etterkommere(rotId, 0, []);
  if (nedSenter !== null) {
    const skift = rotInfo.x - nedSenter;
    for (const i of nedInfo.values()) { i.x += skift; info.set(i.id, i); }
  }

  // ---------- Relasjoner ----------
  function relasjon(i) {
    const p = personer.get(i.id);
    if (i.type === 'rot') return 'Meg';
    if (i.type === 'sosken') {
      const ord = p.kjonn === 'k' ? 'søster' : p.kjonn === 'm' ? 'bror' : 'søsken';
      return stor(i.halv ? 'halv' + ord : ord);
    }
    if (i.type === 'etterkommer') {
      const n = i.sti.length;
      if (n === 1) return stor(i.sti[0]);
      return ['', '', 'Barnebarn', 'Oldebarn', 'Tippoldebarn'][n] || 'Etterkommer';
    }
    const s = i.sti, n = s.length;
    if (n === 1) return stor(s[0]);
    if (n === 2) return stor(s[0] + s[1]);
    const prefiks = n === 3 ? 'olde' : 'tipp-'.repeat(n - 4) + 'tippolde';
    const detalj = s[0] + s[1] + 's ' + s.slice(2, -1).map((x) => x + 's ').join('') + s[n - 1];
    return `${stor(prefiks + s[n - 1])} (${detalj})`;
  }

  function generasjonsnavn(gen) {
    if (gen >= 0) {
      return ['Meg', 'Foreldre', 'Besteforeldre', 'Oldeforeldre', 'Tippoldeforeldre'][gen] ||
        stor('tipp-'.repeat(gen - 4) + 'tippoldeforeldre');
    }
    return ['', 'Barn', 'Barnebarn', 'Oldebarn'][-gen] || 'Etterkommere';
  }

  // ---------- Tegning ----------
  const defs = el('defs', {}, svg);
  const klipp = el('clipPath', { id: 'rund' }, defs);
  el('circle', { r: R }, klipp);

  const blad = el('g', { id: 'blad' }, defs);
  el('path', { d: 'M0,0 C6,-9 18,-9 26,0 C18,9 6,9 0,0 Z' }, blad);
  el('path', { d: 'M2,0 L23,0', stroke: 'rgba(30,50,20,.35)', 'stroke-width': 1, fill: 'none' }, blad);

  const jordGrad = el('linearGradient', { id: 'jord', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el('stop', { offset: '0', 'stop-color': '#9cc070' }, jordGrad);
  el('stop', { offset: '0.035', 'stop-color': '#6f9a4f' }, jordGrad);
  el('stop', { offset: '0.06', 'stop-color': '#7a5a3c' }, jordGrad);
  el('stop', { offset: '1', 'stop-color': '#4e3726' }, jordGrad);

  const gBakgrunn = el('g', { class: 'bakgrunn' }, gVerden);
  const gGrener = el('g', { class: 'grener' }, gVerden);
  const gBlader = el('g', { class: 'blader', 'aria-hidden': 'true' }, gVerden);
  const gNoder = el('g', { class: 'noder' }, gVerden);

  const grenElementer = new Map();

  function gren(d, bredde, nokkel) {
    const g = el('g', { class: 'gren', 'data-key': nokkel }, gGrener);
    el('path', { d, class: 'gren-kant', 'stroke-width': bredde + 4 }, g);
    const kjerne = el('path', { d, class: 'gren-kjerne', 'stroke-width': bredde }, g);
    if (bredde > 6) el('path', { d, class: 'gren-tekstur', 'stroke-width': Math.max(1.5, bredde * 0.22) }, g);
    grenElementer.set(nokkel, g);
    return kjerne;
  }

  function leggBlad(x, y, vinkel, skala) {
    el('use', {
      href: '#blad',
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${vinkel.toFixed(0)}) scale(${skala.toFixed(2)})`,
      fill: tilfeldig(BLADFARGER)
    }, gBlader);
  }

  function bladerLangs(path, antall, fra = 0.3, til = 0.92) {
    const L = path.getTotalLength();
    for (let n = 0; n < antall; n++) {
      const pt = path.getPointAtLength(L * (fra + rnd() * (til - fra)));
      leggBlad(pt.x + (rnd() - 0.5) * 18, pt.y + (rnd() - 0.5) * 18, rnd() * 360, 0.7 + rnd() * 0.6);
    }
  }

  function bladkrone(x, y) {
    for (let n = 0; n < 12; n++) {
      const v = (-200 + rnd() * 220) * Math.PI / 180;
      const r = R + 8 + rnd() * 26;
      leggBlad(x + Math.cos(v) * r, y + Math.sin(v) * r, rnd() * 360, 0.75 + rnd() * 0.55);
    }
  }

  const alle = [...info.values()];
  const minX = Math.min(...alle.map((i) => i.x));
  const maxX = Math.max(...alle.map((i) => i.x));
  const rx = rotInfo.x;

  // Generasjonslinjer og navn
  const gener = [...new Set(alle.map((i) => i.gen))].sort((a, b) => b - a);
  for (const gen of gener) {
    const y = alle.find((i) => i.gen === gen).y;
    el('line', { x1: minX - SLOT, x2: maxX + SLOT, y1: y, y2: y, class: `gen-linje${gen < 0 ? ' under' : ''}` }, gBakgrunn);
    const t = el('text', { x: minX - SLOT, y: y - 10, class: `gen-navn${gen < 0 ? ' under' : ''}` }, gBakgrunn);
    t.textContent = generasjonsnavn(gen);
  }

  // Bakken
  const bredde = maxX - minX + 3000;
  el('ellipse', { cx: rx, cy: BAKKE + 700, rx: bredde, ry: 720, fill: 'url(#jord)', class: 'bakke' }, gBakgrunn);
  gBakgrunn.insertBefore(gBakgrunn.lastChild, gBakgrunn.firstChild);

  // Stammen fra rot-personen ned til bakken
  const stamme = el('g', { class: 'gren stamme', 'data-key': 'stamme-ned' }, gGrener);
  el('path', {
    class: 'stamme-form',
    d: `M${rx - 17},${R - 4} C${rx - 17},${R + 40} ${rx - 22},${BAKKE - 30} ${rx - 44},${BAKKE + 16} ` +
       `L${rx + 44},${BAKKE + 16} C${rx + 22},${BAKKE - 30} ${rx + 17},${R + 40} ${rx + 17},${R - 4} Z`
  }, stamme);
  grenElementer.set('stamme-ned', stamme);
  // Små dekorative røtter
  for (const [dx, dy] of [[-90, 40], [-40, 60], [45, 55], [95, 35]]) {
    el('path', {
      class: 'rot-dekor',
      d: `M${rx + dx * 0.25},${BAKKE + 12} Q${rx + dx * 0.6},${BAKKE + dy * 0.4} ${rx + dx},${BAKKE + dy}`
    }, gGrener);
  }

  // Grener til foreldre
  for (const i of info.values()) {
    if (i.type !== 'rot' && i.type !== 'forfar') continue;
    const p = personer.get(i.id);
    const foreldre = [p.far, p.mor]
      .map((f) => info.get(f))
      .filter((f) => f && f.barnId === i.id);
    if (!foreldre.length) {
      if (i.type === 'forfar') bladkrone(i.x, i.y);
      continue;
    }
    const fx = i.x, fy = i.y - GEN * 0.4;
    const b = Math.max(5, 24 - i.gen * 4.5);
    gren(`M${i.x},${i.y - R + 2} L${fx},${fy}`, b + 2, `stamme:${i.id}`);
    for (const f of foreldre) {
      const kjerne = gren(
        `M${fx},${fy} C${fx},${fy - 35} ${f.x},${f.y + R + 45} ${f.x},${f.y + R - 2}`,
        b, `arm:${i.id}:${f.id}`);
      bladerLangs(kjerne, 4 + Math.round(rnd() * 3));
    }
  }

  // Grener til søsken (fra samme forgrening som rot-personen)
  const rotHarForeldre = [rot.far, rot.mor].some((f) => info.has(f));
  for (const i of info.values()) {
    if (i.type !== 'sosken' || !rotHarForeldre) continue;
    const fx = rx, fy = -GEN * 0.4;
    const kjerne = gren(
      `M${i.x},${-R + 2} C${i.x},${-R - 50} ${fx + (i.x - fx) * 0.3},${fy + 12} ${fx},${fy}`,
      8, `sosken:${i.id}`);
    bladerLangs(kjerne, 3, 0.15, 0.6);
  }

  // Røtter ned til etterkommere
  for (const i of info.values()) {
    if (i.type !== 'etterkommer') continue;
    const f = info.get(i.forelderId);
    const sx = f.x, sy = f.type === 'rot' ? BAKKE + 10 : f.y + R - 2;
    gren(`M${sx},${sy} C${sx},${sy + 60} ${i.x},${i.y - R - 60} ${i.x},${i.y - R + 2}`,
      Math.max(4, 10 + i.gen * 2), `ned:${i.forelderId}:${i.id}`).parentNode.classList.add('rot-gren');
  }

  // Personene
  for (const i of info.values()) tegnNode(i);

  function tegnNode(i) {
    const p = personer.get(i.id);
    const ytre = el('g', {
      class: `node type-${i.type}`,
      transform: `translate(${i.x} ${i.y})`,
      tabindex: 0, role: 'button',
      'aria-label': `${p.navn}, ${relasjon(i)}`,
      'data-id': i.id
    }, gNoder);
    const indre = el('g', { class: 'node-indre' }, ytre);
    el('circle', { r: R + 7, class: 'node-glod' }, indre);
    el('circle', { r: R, class: 'node-bunn' }, indre);
    if (p.bilde) {
      el('image', {
        href: encodeURI(p.bilde), x: -R, y: -R, width: 2 * R, height: 2 * R,
        preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#rund)'
      }, indre);
    } else {
      const t = el('text', { class: 'initialer', 'text-anchor': 'middle', dy: '0.35em' }, indre);
      t.textContent = initialer(p.navn);
    }
    el('circle', { r: R, class: 'node-ring', stroke: FARGER[i.side] }, indre);

    // Navn (deles på to linjer hvis det er langt)
    const navn = String(p.navn || '');
    let linjer = [navn];
    if (navn.length > 16 && navn.includes(' ')) {
      const kutt = navn.lastIndexOf(' ');
      linjer = [navn.slice(0, kutt), navn.slice(kutt + 1)];
    }
    const etikett = el('g', { class: 'etikett' }, ytre);
    const skilt = el('rect', { class: 'etikett-bakgrunn', rx: 9 }, etikett);
    let y = R + 23;
    for (const linje of linjer) {
      const t = el('text', { class: 'navn', 'text-anchor': 'middle', y }, etikett);
      t.textContent = linje;
      y += 17;
    }
    const aar = aarKort(p);
    if (aar) {
      const t = el('text', { class: 'aar-tekst', 'text-anchor': 'middle', y: y - 1 }, etikett);
      t.textContent = aar;
    }
    // Navneskilt bak teksten, slik at grenene går bak navnet
    const bb = etikett.getBBox();
    skilt.setAttribute('x', bb.x - 8);
    skilt.setAttribute('y', bb.y - 3);
    skilt.setAttribute('width', bb.width + 16);
    skilt.setAttribute('height', bb.height + 6);
    const tittel = el('title', {}, ytre);
    tittel.textContent = `${p.navn} – ${relasjon(i)}`;
  }

  // Fargeforklaring
  const forklaring = $('forklaring');
  for (const side of Object.keys(SIDENAVN)) {
    if (!alle.some((i) => i.side === side)) continue;
    const li = document.createElement('li');
    li.style.setProperty('--farge', FARGER[side]);
    li.textContent = SIDENAVN[side];
    forklaring.appendChild(li);
  }

  // Søkeliste
  const navneliste = $('navneliste');
  for (const i of info.values()) {
    const o = document.createElement('option');
    o.value = personer.get(i.id).navn;
    navneliste.appendChild(o);
  }

  // ---------- Visning: flytt og zoom ----------
  const vis = { x: 0, y: 0, k: 1 };
  let animId = null;

  function oppdater() {
    gVerden.setAttribute('transform', `translate(${vis.x.toFixed(2)} ${vis.y.toFixed(2)}) scale(${vis.k.toFixed(4)})`);
  }

  function zoomRundt(px, py, faktor) {
    const k2 = clamp(vis.k * faktor, MIN_K, MAKS_K);
    const f = k2 / vis.k;
    vis.x = px - (px - vis.x) * f;
    vis.y = py - (py - vis.y) * f;
    vis.k = k2;
    oppdater();
  }

  function animerTil(mal, ms = 650) {
    cancelAnimationFrame(animId);
    if (redusertBevegelse) { Object.assign(vis, mal); oppdater(); return; }
    const fra = { ...vis };
    const t0 = performance.now();
    const steg = (t) => {
      const u = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - u, 3);
      vis.x = fra.x + (mal.x - fra.x) * e;
      vis.y = fra.y + (mal.y - fra.y) * e;
      vis.k = fra.k + (mal.k - fra.k) * e;
      oppdater();
      if (u < 1) animId = requestAnimationFrame(steg);
    };
    animId = requestAnimationFrame(steg);
  }

  const panelApent = () => panel.classList.contains('apen');
  const smalSkjerm = () => window.innerWidth <= 760;

  function synligOmrade(medPanel = panelApent()) {
    const topp = header.offsetHeight;
    let bredde = svg.clientWidth;
    let hoyde = svg.clientHeight - topp;
    if (medPanel) {
      if (smalSkjerm()) hoyde -= panel.offsetHeight;
      else bredde -= panel.offsetWidth;
    }
    return { topp, bredde, hoyde };
  }

  function tilpass(animer = true) {
    const b = gNoder.getBBox();
    const boks = { x: b.x - 40, y: b.y - 70, w: b.width + 80, h: b.height + 70 + (nedInfo.size ? 40 : BAKKE + 40) };
    const o = synligOmrade(false);
    const k = clamp(Math.min(o.bredde / boks.w, o.hoyde / boks.h) * 0.95, MIN_K, 1.1);
    const mal = {
      k,
      x: o.bredde / 2 - (boks.x + boks.w / 2) * k,
      y: o.topp + o.hoyde / 2 - (boks.y + boks.h / 2) * k
    };
    if (animer) animerTil(mal); else { Object.assign(vis, mal); oppdater(); }
  }

  function sentrerPa(i) {
    const o = synligOmrade();
    const k = clamp(Math.max(vis.k, 0.85), MIN_K, 1.3);
    animerTil({ k, x: o.bredde / 2 - i.x * k, y: o.topp + o.hoyde / 2 - i.y * k });
  }

  function zoomKnapp(faktor) {
    const o = synligOmrade();
    const k2 = clamp(vis.k * faktor, MIN_K, MAKS_K);
    const px = o.bredde / 2, py = o.topp + o.hoyde / 2;
    const f = k2 / vis.k;
    animerTil({ k: k2, x: px - (px - vis.x) * f, y: py - (py - vis.y) * f }, 300);
  }

  // Dra og knip
  const pekere = new Map();
  let flyttet = false;
  let start = null;
  let knip = null;

  function knipData() {
    const [a, b] = [...pekere.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }

  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelAnimationFrame(animId);
    pekere.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pekere.size === 1) { flyttet = false; start = { x: e.clientX, y: e.clientY }; }
    if (pekere.size === 2) knip = knipData();
    svg.classList.add('drar');
  });

  window.addEventListener('pointermove', (e) => {
    if (!pekere.has(e.pointerId)) return;
    const forrige = pekere.get(e.pointerId);
    pekere.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pekere.size === 1) {
      if (!flyttet && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) flyttet = true;
      if (flyttet) {
        vis.x += e.clientX - forrige.x;
        vis.y += e.clientY - forrige.y;
        oppdater();
      }
    } else if (pekere.size === 2 && knip) {
      flyttet = true;
      const naa = knipData();
      const r = svg.getBoundingClientRect();
      zoomRundt(naa.mx - r.left, naa.my - r.top, naa.d / knip.d);
      vis.x += naa.mx - knip.mx;
      vis.y += naa.my - knip.my;
      oppdater();
      knip = naa;
    }
  });

  function slipp(e) {
    if (!pekere.delete(e.pointerId)) return;
    if (pekere.size < 2) knip = null;
    if (pekere.size === 1) { const [p] = pekere.values(); start = { ...p }; }
    if (!pekere.size) svg.classList.remove('drar');
  }
  window.addEventListener('pointerup', slipp);
  window.addEventListener('pointercancel', slipp);

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelAnimationFrame(animId);
    const r = svg.getBoundingClientRect();
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomRundt(e.clientX - r.left, e.clientY - r.top, Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });

  svg.addEventListener('click', (e) => {
    if (flyttet) return;
    const node = e.target.closest('.node');
    if (node) velg(node.dataset.id);
    else if (panelApent()) lukkPanel();
  });

  gNoder.addEventListener('keydown', (e) => {
    const node = e.target.closest('.node');
    if (node && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); velg(node.dataset.id); }
  });

  $('zoomInn').addEventListener('click', () => zoomKnapp(1.35));
  $('zoomUt').addEventListener('click', () => zoomKnapp(1 / 1.35));
  $('tilpass').addEventListener('click', () => tilpass());
  $('lukk').addEventListener('click', lukkPanel);

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea')) return;
    if (e.key === 'Escape') lukkPanel();
    else if (e.key === '+' || e.key === '=') zoomKnapp(1.35);
    else if (e.key === '-') zoomKnapp(1 / 1.35);
    else if (e.key === '0') tilpass();
  });

  // ---------- Valg og panel ----------
  function linje(i) {
    const nokler = new Set();
    const ider = new Set([i.id, rotId]);
    if (i.type === 'forfar') {
      let c = i;
      while (c && c.barnId) {
        nokler.add(`arm:${c.barnId}:${c.id}`);
        nokler.add(`stamme:${c.barnId}`);
        ider.add(c.barnId);
        c = info.get(c.barnId);
      }
    } else if (i.type === 'sosken') {
      nokler.add(`sosken:${i.id}`);
    } else if (i.type === 'etterkommer') {
      let c = i;
      while (c && c.forelderId) {
        nokler.add(`ned:${c.forelderId}:${c.id}`);
        ider.add(c.forelderId);
        c = info.get(c.forelderId);
      }
      nokler.add('stamme-ned');
    }
    return { nokler, ider };
  }

  function velg(id, { sentrer = true } = {}) {
    const i = info.get(id);
    if (!i) return;
    const { nokler, ider } = linje(i);
    svg.classList.add('har-valg');
    for (const n of gNoder.querySelectorAll('.node')) {
      n.classList.toggle('valgt', n.dataset.id === id);
      n.classList.toggle('i-linje', ider.has(n.dataset.id));
    }
    for (const [nokkel, g] of grenElementer) g.classList.toggle('aktiv', nokler.has(nokkel));
    visPanel(i);
    if (sentrer) sentrerPa(i);
    history.replaceState(null, '', '#' + encodeURIComponent(id));
  }

  function lukkPanel() {
    panel.classList.remove('apen');
    panel.setAttribute('aria-hidden', 'true');
    panel.inert = true;
    svg.classList.remove('har-valg');
    for (const n of gNoder.querySelectorAll('.node')) n.classList.remove('valgt', 'i-linje');
    for (const g of grenElementer.values()) g.classList.remove('aktiv');
    history.replaceState(null, '', location.pathname + location.search);
  }

  function visPanel(i) {
    const p = personer.get(i.id);
    panel.style.setProperty('--farge', FARGER[i.side]);

    const bilde = $('panelBilde');
    bilde.replaceChildren();
    if (p.bilde) {
      const img = document.createElement('img');
      img.src = encodeURI(p.bilde);
      img.alt = `Bilde av ${p.navn}`;
      bilde.appendChild(img);
    } else {
      bilde.textContent = initialer(p.navn);
    }

    $('panelRelasjon').textContent = relasjon(i);
    $('panelNavn').textContent = p.navn;
    settTekst($('panelAar'), aarLang(p));
    settTekst($('panelSted'), p.sted ? `Fra ${p.sted}` : '');

    const historie = $('panelHistorie');
    historie.replaceChildren();
    for (const avsnitt of String(p.historie || '').split(/\n\s*\n/)) {
      if (!avsnitt.trim()) continue;
      const para = document.createElement('p');
      para.textContent = avsnitt.trim();
      historie.appendChild(para);
    }

    const familie = $('panelFamilie');
    familie.replaceChildren();
    const foreldre = [p.far, p.mor].filter((f) => personer.has(f));
    const sosk = [...personer.values()]
      .filter((q) => q.id !== p.id && ((p.far && q.far === p.far) || (p.mor && q.mor === p.mor)))
      .map((q) => q.id);
    const barn = barnAv.get(p.id) || [];
    familieListe(familie, 'Foreldre', foreldre);
    familieListe(familie, 'Søsken', sosk);
    familieListe(familie, 'Barn', barn);

    panel.classList.add('apen');
    panel.setAttribute('aria-hidden', 'false');
    panel.inert = false;
    panel.scrollTop = 0;
  }

  function settTekst(e, tekst) {
    e.textContent = tekst;
    e.hidden = !tekst;
  }

  function familieListe(forelder, tittel, ider) {
    if (!ider.length) return;
    const h = document.createElement('h3');
    h.textContent = tittel;
    const ul = document.createElement('ul');
    for (const id of ider) {
      const q = personer.get(id);
      const li = document.createElement('li');
      if (info.has(id)) {
        const knapp = document.createElement('button');
        knapp.type = 'button';
        knapp.style.setProperty('--farge', FARGER[info.get(id).side]);
        knapp.textContent = q.navn;
        knapp.addEventListener('click', () => velg(id));
        li.appendChild(knapp);
      } else {
        li.textContent = q.navn;
      }
      ul.appendChild(li);
    }
    forelder.append(h, ul);
  }

  // ---------- Søk ----------
  const sok = $('sok');
  function finn() {
    const q = sok.value.trim().toLowerCase();
    if (!q) return;
    const kandidater = [...info.keys()].map((id) => personer.get(id));
    const treff = kandidater.find((p) => p.navn.toLowerCase() === q) ||
      kandidater.find((p) => p.navn.toLowerCase().includes(q));
    if (treff) {
      velg(treff.id);
      sok.blur();
    } else {
      sok.classList.add('ingen-treff');
      setTimeout(() => sok.classList.remove('ingen-treff'), 900);
    }
  }
  sok.addEventListener('change', finn);
  sok.addEventListener('keydown', (e) => { if (e.key === 'Enter') finn(); });

  // ---------- Start ----------
  // Tilpass ved endret vindusstørrelse, men bare til brukeren har flyttet på treet selv
  let brukerHarFlyttet = false;
  svg.addEventListener('pointerdown', () => { brukerHarFlyttet = true; });
  svg.addEventListener('wheel', () => { brukerHarFlyttet = true; }, { passive: true });
  window.addEventListener('resize', () => { if (!brukerHarFlyttet && !panelApent()) tilpass(false); });

  tilpass(false);
  const fraLenke = decodeURIComponent(location.hash.slice(1));
  if (fraLenke && info.has(fraLenke)) velg(fraLenke);
})();
