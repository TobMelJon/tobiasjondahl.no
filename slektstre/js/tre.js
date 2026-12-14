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

function plasserKort(kort, n) {
  kort.style.left = `${n.x - KORT_B / 2}px`;
  kort.style.top = `${n.y - KORT_H / 2}px`;
}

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

  /**
   * Tegner treet med `rotId` i midten. Slektskapet på kortene regnes fra `fraId`
   * (den som er logget inn), så tanter og onkler heter det samme uansett hvem som er i midten.
   * Med `animer` glir kortene fra gammel til ny plass.
   */
  tegn(slekt, rotId, { fraId = null, fraTekst = 'Meg', animer = false } = {}) {
    const gammelPos = this.pos || new Map();
    const gamleKort = this.kort || new Map();
    const forrigeRot = this.rotId;
    this.slekt = slekt;
    this.rotId = rotId;
    this.fraId = fraId && slekt.byId.has(fraId) ? fraId : rotId;
    this.fraTekst = fraTekst;
    const pos = beregnOppsett(slekt, rotId);

    // Hold et felles kort i ro, slik at resten glir rundt det i stedet for å hoppe
    const anker = [rotId, forrigeRot].find((id) => id && gammelPos.has(id) && pos.has(id));
    let dx = 0;
    let dy = 0;
    if (anker) {
      dx = gammelPos.get(anker).x - pos.get(anker).x;
      dy = gammelPos.get(anker).y - pos.get(anker).y;
    } else if (gammelPos.size && pos.has(rotId)) {
      const o = this.synligOmrade();
      const { x, y, k } = this.vis;
      dx = (o.venstre + o.bredde / 2 - x) / k - pos.get(rotId).x;
      dy = (o.topp + o.hoyde / 2 - y) / k - pos.get(rotId).y;
    }
    for (const n of pos.values()) {
      n.x += dx;
      n.y += dy;
    }
    this.pos = pos;

    this.rel = new Map();
    for (const id of pos.keys()) this.rel.set(id, relasjon(slekt, this.fraId, id));

    const glir = animer && !this.redusert && gammelPos.size > 0;
    for (const e of [...this.verden.querySelectorAll('.gen-navn')]) e.remove();
    this.svg.replaceChildren();
    for (const [id, el] of gamleKort) {
      if (glir && !pos.has(id)) {
        el.classList.add('borte');
        el.tabIndex = -1;
        setTimeout(() => el.remove(), 400);
      } else {
        el.remove();
      }
    }
    this.kort = new Map();

    if (!pos.size) {
      this.grenser = null;
      return;
    }
    const alle = [...pos.values()];
    this.grenser = {
      minX: Math.min(...alle.map((n) => n.x)) - KORT_B / 2,
      maxX: Math.max(...alle.map((n) => n.x)) + KORT_B / 2,
      minY: Math.min(...alle.map((n) => n.y)) - KORT_H / 2,
      maxY: Math.max(...alle.map((n) => n.y)) + KORT_H / 2
    };

    // Generasjonsnavn med svak linje. Navnene regnes fra meg, ikke fra den i midten.
    const tilMidten = this.rel.get(rotId);
    const forskyvning = tilMidten && tilMidten.vei
      ? tilMidten.vei.reduce((s, st) => s + (st.steg === 'f' || st.steg === 'm' ? 1 : st.steg === 'd' ? -1 : 0), 0)
      : 0;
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
      }, generasjonsnavn(gen + forskyvning)));
    }

    this.tegnLinjer();

    const flytt = [];
    for (const [id, n] of pos) {
      const kort = this.lagKort(id);
      const fra = glir && gamleKort.has(id) ? gammelPos.get(id) : null;
      if (fra) flytt.push([kort, n]);
      else if (glir) kort.classList.add('ny');
      plasserKort(kort, fra || n);
      this.kort.set(id, kort);
      this.verden.appendChild(kort);
    }

    this.verden.classList.toggle('flytter', glir);
    if (glir) {
      void this.verden.offsetWidth; // start overgangen fra gammel plass
      for (const [kort, n] of flytt) plasserKort(kort, n);
      clearTimeout(this.flytteTid);
      this.flytteTid = setTimeout(() => this.verden.classList.remove('flytter'), 560);
    }
  }

  lagKort(id) {
    const p = this.slekt.byId.get(id);
    const r = this.rel.get(id);
    const erMidt = id === this.rotId;
    const erFra = id === this.fraId;
    const tekst = erFra ? this.fraTekst : r.tekst;
    const aar = aarKort(p);
    const kort = h('button', {
      type: 'button',
      class: `kort${erMidt ? ' er-rot' : ''}`,
      dataset: { id },
      title: erMidt ? `Les mer om ${p.navn}` : `Sett ${p.navn.split(' ')[0]} i midten`,
      'aria-label': `${p.navn}, ${tekst}. ${erMidt ? 'Åpne profilen' : 'Sett i midten av treet'}`
    },
    h('span', { class: 'kort-bilde' },
      p.bilde ? h('img', { src: p.bilde, alt: '', loading: 'lazy', draggable: 'false' }) : initialer(p.navn)),
    h('span', { class: 'kort-relasjon' }, erFra ? this.fraTekst : r.tekst.replace(/\s*\(.*\)$/, '')),
    h('span', { class: 'kort-navn' }, p.navn),
    aar ? h('span', { class: 'kort-aar' }, aar) : null,
    p.brukerId ? h('span', { class: 'kort-bruker', title: 'Har egen bruker' }) : null,
    erMidt ? h('span', { class: 'kort-mer', 'aria-hidden': 'true' }, 'Les mer') : null);
    kort.style.setProperty('--farge', FARGER[erFra ? 'rot' : r.type] || FARGER.ukjent);
    kort.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.marker(id); });
    kort.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.marker(null); });
    kort.addEventListener('focus', () => this.marker(id));
    kort.addEventListener('blur', () => this.marker(null));
    return kort;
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

  /** Lyser opp veien fra meg (eller den i midten) til `id` */
  marker(id) {
    if (!this.linjer) return;
    const rel = id ? this.rel.get(id) : null;
    const sett = new Set(rel && rel.vei ? [this.fraId, ...rel.vei.map((s) => s.id)] : []);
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
    this.sisteVisning = () => this.tilpass(false);
    this.harFlyttet = false;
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
    this.sisteVisning = () => this.startvisning();
    const n = this.pos && this.pos.get(this.rotId);
    if (!n || this.vis.k >= 0.5) return;
    const o = this.synligOmrade();
    const k = 0.55;
    Object.assign(this.vis, { k, x: o.venstre + o.bredde / 2 - n.x * k, y: o.topp + o.hoyde * 0.62 - n.y * k });
    this.oppdater();
  }

  /**
   * Zoomer inn på personen i midten, med foreldre over, søsken og partner
   * ved siden av og barn under.
   */
  fokuser(id = this.rotId, animer = true) {
    const n = this.pos && this.pos.get(id);
    if (!n) return;
    const s = this.slekt;
    const naere = [id, ...s.foreldre(id), ...s.barn(id), ...s.sosken(id), ...s.partnere(id)]
      .map((q) => this.pos.get(q)).filter(Boolean);
    const halvBredde = Math.max(...naere.map((m) => Math.abs(m.x - n.x))) + KORT_B / 2 + 40;
    const minY = Math.min(...naere.map((m) => m.y)) - KORT_H / 2 - 50;
    const maxY = Math.max(...naere.map((m) => m.y)) + KORT_H / 2 + 40;
    const o = this.synligOmrade();
    const minK = o.bredde < 600 ? 0.5 : 0.35;
    const k = Math.min(1, Math.max(minK, Math.min(o.bredde / (2 * halvBredde), o.hoyde / (maxY - minY))));
    const mal = { k, x: o.venstre + o.bredde / 2 - n.x * k, y: o.topp + o.hoyde / 2 - ((minY + maxY) / 2) * k };
    this.sisteVisning = () => this.fokuser(id, false);
    this.harFlyttet = false;
    if (animer) this.animerTil(mal, 650);
    else {
      cancelAnimationFrame(this.animId);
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
