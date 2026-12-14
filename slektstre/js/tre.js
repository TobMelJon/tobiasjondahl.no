// Slektstreet: karakterkort koblet med ryddige vinkellinjer, med flytting og zoom.
import { h, initialer, aarKort } from './hjelp.js';
import { relasjon, FARGER } from './relasjoner.js';

export const KORT_B = 164;
export const KORT_H = 204;
const SLOT = 192;
const GEN_H = 292;
const MIN_K = 0.12;
const MAKS_K = 2.5;
const NS = 'http://www.w3.org/2000/svg';

const snitt = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// ---------------- Plassering ----------------

/**
 * Forfedre plasseres oppover (som et anetre). Rot-personen, søsken, partnere
 * og alle etterkommere av foreldrene plasseres nedover, sentrert under foreldrene.
 */
export function beregnOppsett(slekt, rotId) {
  const pos = new Map();
  const rot = slekt.byId.get(rotId);
  if (!rot) return pos;

  // 1) Anetre oppover
  let slot = 0;
  function forfedre(id, gen) {
    if (pos.has(id)) return null;
    const p = slekt.byId.get(id);
    const node = { id, gen, y: -gen * GEN_H };
    pos.set(id, node);
    const xs = [];
    for (const f of [p.far, p.mor]) {
      if (!f || !slekt.byId.has(f)) continue;
      const x = forfedre(f, gen + 1);
      if (x !== null) xs.push(x);
    }
    node.x = xs.length ? snitt(xs) : (slot++) * SLOT;
    return node.x;
  }
  const foreldre = slekt.foreldre(rotId);
  const fx = foreldre.map((f) => forfedre(f, 1)).filter((x) => x !== null);
  const senter = fx.length ? snitt(fx) : 0;

  // 2) Familieblokker nedover
  const brukt = new Set(pos.keys());
  // Den eldste i en søskenflokk får partneren på venstre side, slik at
  // søskenlinjen over dem ikke går over partneren.
  function byggBlokk(id, partnerVenstre = false) {
    brukt.add(id);
    const partnere = slekt.partnere(id).filter((q) => !brukt.has(q));
    partnere.forEach((q) => brukt.add(q));
    const enhet = partnerVenstre ? [...partnere, id] : [id, ...partnere];
    const barnIder = [...new Set(enhet.flatMap((e) => slekt.barn(e)))]
      .filter((b) => !brukt.has(b))
      .sort((a, b) => sammenlignAlder(slekt, a, b));
    const barn = [];
    barnIder.forEach((b, i) => {
      if (!brukt.has(b)) barn.push(byggBlokk(b, i === 0 && barnIder.length > 1));
    });
    const barnBredde = barn.reduce((s, b) => s + b.bredde, 0);
    return { enhet, barn, barnBredde, bredde: Math.max(enhet.length, barnBredde) };
  }

  const toppIder = foreldre.length
    ? [...new Set(foreldre.flatMap((f) => slekt.barn(f)))].sort((a, b) => sammenlignAlder(slekt, a, b))
    : [rotId];
  if (!toppIder.includes(rotId)) toppIder.push(rotId);
  const blokker = [];
  const ledigeTopp = toppIder.filter((id) => !brukt.has(id));
  ledigeTopp.forEach((id, i) => {
    if (!brukt.has(id)) blokker.push(byggBlokk(id, i === 0 && ledigeTopp.length > 1));
  });

  function plasser(blokk, venstre, gen) {
    let x0 = venstre + (blokk.bredde - blokk.barnBredde) * SLOT / 2;
    for (const b of blokk.barn) {
      plasser(b, x0, gen + 1);
      x0 += b.bredde * SLOT;
    }
    const midt = venstre + blokk.bredde * SLOT / 2;
    blokk.enhet.forEach((id, n) => {
      pos.set(id, { id, gen: -gen, x: midt + (n - (blokk.enhet.length - 1) / 2) * SLOT, y: gen * GEN_H });
    });
  }
  const total = blokker.reduce((s, b) => s + b.bredde, 0);
  let venstre = senter - total * SLOT / 2;
  for (const b of blokker) {
    plasser(b, venstre, 0);
    venstre += b.bredde * SLOT;
  }
  return pos;
}

function sammenlignAlder(slekt, a, b) {
  const aar = (id) => {
    const m = String(slekt.byId.get(id).fodt || '').match(/\d{4}/);
    return m ? Number(m[0]) : 9999;
  };
  return aar(a) - aar(b);
}

function generasjonsnavn(gen) {
  if (gen > 0) {
    return ['', 'Foreldre', 'Besteforeldre', 'Oldeforeldre', 'Tippoldeforeldre'][gen] ||
      'Tipp-'.repeat(gen - 4) + 'tippoldeforeldre';
  }
  if (gen === 0) return 'Min generasjon';
  return ['', 'Barnas generasjon', 'Barnebarnas generasjon', 'Oldebarnas generasjon'][-gen] || `${-gen} generasjoner ned`;
}

/** Vinkellinje gjennom punktene, med avrundede hjørner */
function vinkelsti(punkter, radius = 14) {
  const p = punkter.filter((pt, i) => i === 0 || pt[0] !== punkter[i - 1][0] || pt[1] !== punkter[i - 1][1]);
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [x0, y0] = p[i - 1];
    const [x1, y1] = p[i];
    const [x2, y2] = p[i + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0);
    const l2 = Math.hypot(x2 - x1, y2 - y1);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    const ax = x1 - ((x1 - x0) / l1) * r;
    const ay = y1 - ((y1 - y0) / l1) * r;
    const bx = x1 + ((x2 - x1) / l2) * r;
    const by = y1 + ((y2 - y1) / l2) * r;
    d += ` L${ax},${ay} Q${x1},${y1} ${bx},${by}`;
  }
  const siste = p[p.length - 1];
  return d + ` L${siste[0]},${siste[1]}`;
}

// ---------------- Visning ----------------

export class Tre {
  constructor(flate, { onVelg, synligOmrade }) {
    this.flate = flate;
    this.onVelg = onVelg;
    this.synligOmrade = synligOmrade;
    this.verden = h('div', { class: 'verden' });
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('class', 'linjer');
    this.svg.setAttribute('aria-hidden', 'true');
    this.verden.appendChild(this.svg);
    flate.appendChild(this.verden);
    this.vis = { x: 0, y: 0, k: 1 };
    this.animId = null;
    this.redusert = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.koblePekere();
  }

  tegn(slekt, rotId, { rotTekst = 'Meg' } = {}) {
    this.slekt = slekt;
    this.rotId = rotId;
    this.pos = beregnOppsett(slekt, rotId);
    this.rel = new Map();
    for (const id of this.pos.keys()) this.rel.set(id, relasjon(slekt, rotId, id));

    for (const e of [...this.verden.children]) if (e !== this.svg) e.remove();
    this.svg.replaceChildren();
    this.kort = new Map();

    if (!this.pos.size) return;
    const alle = [...this.pos.values()];
    this.grenser = {
      minX: Math.min(...alle.map((n) => n.x)) - KORT_B / 2,
      maxX: Math.max(...alle.map((n) => n.x)) + KORT_B / 2,
      minY: Math.min(...alle.map((n) => n.y)) - KORT_H / 2,
      maxY: Math.max(...alle.map((n) => n.y)) + KORT_H / 2
    };

    // Generasjonsnavn med svak linje
    const gener = [...new Set(alle.map((n) => n.gen))];
    for (const gen of gener) {
      const y = alle.find((n) => n.gen === gen).y;
      const strek = document.createElementNS(NS, 'line');
      strek.setAttribute('class', 'gen-strek');
      strek.setAttribute('x1', this.grenser.minX - 170);
      strek.setAttribute('x2', this.grenser.maxX + 60);
      strek.setAttribute('y1', y - KORT_H / 2 - 22);
      strek.setAttribute('y2', y - KORT_H / 2 - 22);
      this.svg.appendChild(strek);
      this.verden.appendChild(h('div', {
        class: 'gen-navn',
        style: { left: `${this.grenser.minX - 170}px`, top: `${y - KORT_H / 2 - 16}px` }
      }, generasjonsnavn(gen)));
    }

    this.tegnLinjer();

    for (const [id, n] of this.pos) {
      const p = slekt.byId.get(id);
      const r = this.rel.get(id);
      const kortTekst = id === rotId ? rotTekst : r.tekst.replace(/\s*\(.*\)$/, '');
      const aar = aarKort(p);
      const kort = h('button', {
        type: 'button',
        class: `kort${id === rotId ? ' er-rot' : ''}`,
        style: { left: `${n.x - KORT_B / 2}px`, top: `${n.y - KORT_H / 2}px` },
        dataset: { id },
        'aria-label': `${p.navn}, ${id === rotId ? rotTekst : r.tekst}`
      },
      h('span', { class: 'kort-bilde' },
        p.bilde ? h('img', { src: p.bilde, alt: '', loading: 'lazy', draggable: 'false' }) : initialer(p.navn)),
      h('span', { class: 'kort-relasjon' }, kortTekst),
      h('span', { class: 'kort-navn' }, p.navn),
      aar ? h('span', { class: 'kort-aar' }, aar) : null,
      p.brukerId ? h('span', { class: 'kort-bruker', title: 'Har egen bruker' }) : null);
      kort.style.setProperty('--farge', FARGER[id === rotId ? 'rot' : r.type] || FARGER.ukjent);
      kort.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.marker(id); });
      kort.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.marker(null); });
      kort.addEventListener('focus', () => this.marker(id));
      kort.addEventListener('blur', () => this.marker(null));
      this.kort.set(id, kort);
      this.verden.appendChild(kort);
    }
  }

  tegnLinjer() {
    const { slekt, pos } = this;
    const grupper = new Map();
    for (const [id, n] of pos) {
      const p = slekt.byId.get(id);
      const foreldre = [p.far, p.mor].filter((f) => f && pos.has(f) && Math.abs(pos.get(f).y - (n.y - GEN_H)) < 1);
      if (!foreldre.length) continue;
      const nokkel = foreldre.join('|');
      if (!grupper.has(nokkel)) grupper.set(nokkel, { nokkel, foreldre, barn: [] });
      grupper.get(nokkel).barn.push(id);
    }

    this.linjer = [];
    const lagSti = (d, klasse, data) => {
      const sti = document.createElementNS(NS, 'path');
      sti.setAttribute('d', d);
      sti.setAttribute('class', klasse);
      this.svg.appendChild(sti);
      this.linjer.push({ sti, ...data });
    };

    for (const g of grupper.values()) {
      const fp = g.foreldre.map((f) => pos.get(f));
      const bunn = Math.max(...fp.map((f) => f.y)) + KORT_H / 2;
      const xm = snitt(fp.map((f) => f.x));
      const y1 = bunn + 24;
      const barnTopp = Math.min(...g.barn.map((b) => pos.get(b).y)) - KORT_H / 2;
      const y2 = barnTopp - 30;
      for (const f of fp) {
        lagSti(vinkelsti([[f.x, bunn], [f.x, y1], [xm, y1]]), 'linje', { type: 'forelder', forelder: f.id, gruppe: g });
      }
      for (const b of g.barn) {
        const n = pos.get(b);
        lagSti(vinkelsti([[xm, y1], [xm, y2], [n.x, y2], [n.x, n.y - KORT_H / 2]]), 'linje', { type: 'barn', barn: b, gruppe: g });
      }
    }

    // Partnere side om side kobles med en kort strek
    for (const [id, n] of pos) {
      for (const q of slekt.partnere(id)) {
        if (q < id || !pos.has(q)) continue;
        const m = pos.get(q);
        if (Math.abs(m.y - n.y) > 1 || Math.abs(m.x - n.x) > SLOT + 1) continue;
        const [a, b] = n.x < m.x ? [n, m] : [m, n];
        const y = n.y - KORT_H * 0.12;
        lagSti(`M${a.x + KORT_B / 2},${y} L${b.x - KORT_B / 2},${y}`, 'linje partner-linje', { type: 'partner', a: id, b: q });
      }
    }
  }

  /** Lyser opp veien fra rot-personen til `id` */
  marker(id) {
    if (!this.linjer) return;
    const rel = id ? this.rel.get(id) : null;
    const sett = new Set(rel && rel.vei ? [this.rotId, ...rel.vei.map((s) => s.id)] : []);
    const lyse = [];
    for (const l of this.linjer) {
      let lys = false;
      if (sett.size > 1) {
        if (l.type === 'forelder') lys = sett.has(l.forelder) && l.gruppe.barn.some((b) => sett.has(b));
        else if (l.type === 'barn') lys = sett.has(l.barn) && l.gruppe.foreldre.some((f) => sett.has(f));
        else if (l.type === 'partner') lys = sett.has(l.a) && sett.has(l.b);
      }
      l.sti.classList.toggle('lys', lys);
      if (lys) lyse.push(l.sti);
    }
    lyse.forEach((s) => this.svg.appendChild(s));
    for (const [kid, kort] of this.kort) kort.classList.toggle('i-vei', sett.size > 1 && sett.has(kid));
    this.flate.classList.toggle('har-markering', sett.size > 1);
  }

  // ---------------- Flytt og zoom ----------------

  oppdater() {
    const { x, y, k } = this.vis;
    this.verden.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(4)})`;
  }

  animerTil(mal, ms = 600) {
    cancelAnimationFrame(this.animId);
    if (this.redusert) {
      Object.assign(this.vis, mal);
      this.oppdater();
      return;
    }
    const fra = { ...this.vis };
    const t0 = performance.now();
    const steg = (t) => {
      const u = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - u, 3);
      this.vis.x = fra.x + (mal.x - fra.x) * e;
      this.vis.y = fra.y + (mal.y - fra.y) * e;
      this.vis.k = fra.k + (mal.k - fra.k) * e;
      this.oppdater();
      if (u < 1) this.animId = requestAnimationFrame(steg);
    };
    this.animId = requestAnimationFrame(steg);
  }

  zoomRundt(px, py, faktor) {
    const k2 = Math.min(MAKS_K, Math.max(MIN_K, this.vis.k * faktor));
    const f = k2 / this.vis.k;
    this.vis.x = px - (px - this.vis.x) * f;
    this.vis.y = py - (py - this.vis.y) * f;
    this.vis.k = k2;
    this.oppdater();
  }

  zoom(faktor) {
    const o = this.synligOmrade();
    const k2 = Math.min(MAKS_K, Math.max(MIN_K, this.vis.k * faktor));
    const px = o.venstre + o.bredde / 2;
    const py = o.topp + o.hoyde / 2;
    const f = k2 / this.vis.k;
    this.animerTil({ k: k2, x: px - (px - this.vis.x) * f, y: py - (py - this.vis.y) * f }, 280);
  }

  tilpass(animer = true) {
    if (!this.grenser) return;
    const g = this.grenser;
    const boks = { x: g.minX - 180, y: g.minY - 40, b: g.maxX - g.minX + 240, h: g.maxY - g.minY + 80 };
    const o = this.synligOmrade();
    const k = Math.min(1, Math.max(MIN_K, Math.min(o.bredde / boks.b, o.hoyde / boks.h)));
    const mal = {
      k,
      x: o.venstre + o.bredde / 2 - (boks.x + boks.b / 2) * k,
      y: o.topp + o.hoyde / 2 - (boks.y + boks.h / 2) * k
    };
    if (animer) this.animerTil(mal);
    else {
      Object.assign(this.vis, mal);
      this.oppdater();
    }
  }

  /** Første visning: hele treet, eller rundt rot-personen hvis treet blir for lite (mobil) */
  startvisning() {
    this.tilpass(false);
    const n = this.pos && this.pos.get(this.rotId);
    if (!n || this.vis.k >= 0.5) return;
    const o = this.synligOmrade();
    const k = 0.55;
    Object.assign(this.vis, { k, x: o.venstre + o.bredde / 2 - n.x * k, y: o.topp + o.hoyde * 0.62 - n.y * k });
    this.oppdater();
  }

  sentrer(id, animer = true) {
    const n = this.pos && this.pos.get(id);
    if (!n) return;
    const o = this.synligOmrade();
    const k = Math.min(1, Math.max(this.vis.k, 0.75));
    const mal = { k, x: o.venstre + o.bredde / 2 - n.x * k, y: o.topp + o.hoyde / 2 - n.y * k };
    if (animer) this.animerTil(mal);
    else {
      Object.assign(this.vis, mal);
      this.oppdater();
    }
  }

  koblePekere() {
    const flate = this.flate;
    const pekere = new Map();
    let start = null;
    let knip = null;
    this.flyttet = false;
    this.harFlyttet = false;

    const knipData = () => {
      const [a, b] = [...pekere.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };

    flate.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancelAnimationFrame(this.animId);
      pekere.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pekere.size === 1) {
        this.flyttet = false;
        start = { x: e.clientX, y: e.clientY };
      }
      if (pekere.size === 2) knip = knipData();
    });

    window.addEventListener('pointermove', (e) => {
      if (!pekere.has(e.pointerId)) return;
      const forrige = pekere.get(e.pointerId);
      pekere.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pekere.size === 1) {
        if (!this.flyttet && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
          this.flyttet = true;
          this.harFlyttet = true;
          flate.classList.add('drar');
        }
        if (this.flyttet) {
          this.vis.x += e.clientX - forrige.x;
          this.vis.y += e.clientY - forrige.y;
          this.oppdater();
        }
      } else if (pekere.size === 2 && knip) {
        this.flyttet = true;
        this.harFlyttet = true;
        const naa = knipData();
        const r = flate.getBoundingClientRect();
        this.zoomRundt(naa.mx - r.left, naa.my - r.top, naa.d / knip.d);
        this.vis.x += naa.mx - knip.mx;
        this.vis.y += naa.my - knip.my;
        this.oppdater();
        knip = naa;
      }
    });

    const slipp = (e) => {
      if (!pekere.delete(e.pointerId)) return;
      if (pekere.size < 2) knip = null;
      if (pekere.size === 1) start = { ...[...pekere.values()][0] };
      if (!pekere.size) flate.classList.remove('drar');
    };
    window.addEventListener('pointerup', slipp);
    window.addEventListener('pointercancel', slipp);

    flate.addEventListener('wheel', (e) => {
      e.preventDefault();
      cancelAnimationFrame(this.animId);
      this.harFlyttet = true;
      const r = flate.getBoundingClientRect();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      this.zoomRundt(e.clientX - r.left, e.clientY - r.top, Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0015)));
    }, { passive: false });

    flate.addEventListener('click', (e) => {
      if (this.flyttet) return;
      const kort = e.target.closest('.kort');
      if (kort) this.onVelg(kort.dataset.id);
    });
  }
}
