/* 3D-visningen av huset. Avtalen står i hus/DATAMODELL.md. Modulen leser data og tegner, og endrer aldri noe selv.
   modell.js regner ut geometrien, bygg.js lager flatene, merker.js tegner punktene, styring.js flytter kameraet. */
import { BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Scene, ShapeUtils, SphereGeometry, Vector2, Vector3, WebGLRenderer } from './vendor/three.js';
import { inni, lesHus, liste, naermest, plasser, takHoyde, tall, UTE, uteSomRom, utvid } from './modell.js';
import { byggHus, byggTomt } from './bygg.js';
import { KURSFARGER, Merker } from './merker.js';
import { lagStyring, POL } from './styring.js';
import { dagsbane, himmelnavn, innst, kl, nesteOpp, solPos, synlig } from './sol3d.js';
import { STIL } from './stil.js';
import { kle, UTSEENDER } from './utseende.js';

export { UTSEENDER };

const LYST = {
  ytter: '#f7f5f0', indre: '#fbfaf6', snitt: '#4b525c', ramme: '#ffffff', dor: '#b98f63', ytterdor: '#f3f1ec', glass: '#9cc3d6', plate: '#d9d3c7', dekke: '#e9e6de',
  gulv: '#dcc7a6', gulvUtleie: '#cbcbb4', flis: '#d8dcdb', lyst: '#e4d6bf', skifer: '#aeb1b3', betong: '#c9c7c2', flisUtleie: '#cdd6cf', tak: '#7f7a76', takkant: '#f4f1ea', ute: '#c0a680', uteKant: '#b39873',
  tomtBilde: '#c9d1bf', rute: 'rgba(255,255,255,.4)', skrift: 'rgba(52,62,48,.62)', tomtKant: '#cdb48d', stikke: '#c79a63', snor: '#c8503c', bordskygge: 0.4, merkeTom: '#ffffff',
  tre: '#a98a66', betong: '#c9c8c4', pipetopp: '#5b6068', himmel: 2.15, sol: 1.75, valgt: '#1d4f91', valgtGulv: '#9dbbe2', kurs: '#f2b134', lys: { ok: '#7fc79d', warn: '#ecc56c', crit: '#e58a7f' }, sak: '#e58a7f'
};
const MORKT = {
  ...LYST, mork: true, snitt: '#262b33', glass: '#7fa9bd', tomtBilde: '#5d6a5a', rute: 'rgba(255,255,255,.13)', skrift: 'rgba(235,240,230,.62)', tomtKant: '#7d6748',
  bordskygge: 0.75, merkeTom: '#f4f1ea', himmel: 1.75, sol: 1.5, valgt: '#4f8fe0'
};
const EL = { Vann: 0, Avløp: 0, Ventilasjon: 0, Smarthus: 0, Annet: 0 };
const erEl = t => EL[t] !== 0;
const ALVOR = ['kritisk', 'høy', 'middels', 'lav'];
const nb = v => String(Math.round(v * 10) / 10).replace('.', ',');
const RAD = Math.PI / 180, FOV = 24;
const mjuk = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const signal = dbm => (!tall(dbm) ? null : dbm >= -60 ? 'ok' : dbm >= -70 ? 'warn' : 'crit');
const lagEl = (tag, klasse, tekst) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (tekst != null) e.textContent = tekst; return e; };
const antall = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;

/* Himmelen etter hvor høyt sola står: øverst, midt på og ved horisonten. */
const HIMMEL = [[-14, '#0a1220', '#101c30', '#1a2a44'], [-6, '#1c2b4a', '#3b4c74', '#8a6f7c'], [-1, '#43618f', '#8f9fbc', '#eeb58a'], [5, '#769dcb', '#b4cbe2', '#f6d9b4'], [16, '#83aedb', '#bcd6ec', '#ecf1f2'], [90, '#7aabdf', '#b5d3ee', '#e9f1f7']];
function himmelfarge(alt, mork) {
  const i = Math.max(1, HIMMEL.findIndex(q => q[0] >= alt)), a = HIMMEL[i - 1], b = HIMMEL[i], t = Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0]))), f = k => { const c = new Color(a[k]).lerp(new Color(b[k]), t); return '#' + (mork ? c.lerp(new Color('#12161c'), 0.45) : c).getHexString(); };
  return `linear-gradient(${f(1)} 0,${f(2)} 26%,${f(3)} 55%)`;
}

export function lagHus3d(element, { data, onVelg, onTapt, naa, utseende } = {}) {
  const klokke = typeof naa === 'function' ? naa : () => Date.now();
  const rot = lagEl('div', 'h3d'), stil = lagEl('style'); stil.textContent = STIL;
  const flate = lagEl('canvas', 'h3d-flate'); flate.tabIndex = 0; flate.setAttribute('role', 'application');
  flate.setAttribute('aria-label', '3D-modell av huset. Piltaster snur, pluss og minus zoomer, 0 nullstiller. Tabulator går gjennom rommene.');
  const navnelag = lagEl('div', 'h3d-navn'), melding = lagEl('p', 'h3d-melding'); melding.setAttribute('role', 'status'); melding.hidden = true;
  const om = lagEl('details', 'h3d-om'), tilbake = lagEl('button', 'h3d-tilbake', 'Nullstill visning'); tilbake.type = 'button'; tilbake.hidden = true; om.hidden = true;
  const tomt = lagEl('div', 'h3d-tomt'); tomt.hidden = true;
  rot.append(stil, flate, navnelag, melding, tomt, om, tilbake); element.append(rot);

  let R;
  try { R = new WebGLRenderer({ canvas: flate, antialias: true, alpha: true, powerPreference: 'default' }); }
  catch {
    flate.remove(); navnelag.remove(); om.remove(); tilbake.remove(); melding.remove(); tomt.hidden = false;
    tomt.append(lagEl('h2', '', 'Kan ikke vise huset i 3D her'), lagEl('p', '', 'Nettleseren har ikke støtte for 3D-grafikk (WebGL), eller den er slått av. Prøv en annen nettleser eller enhet. Resten av husappen virker som før.'));
    const ingen = () => {}; return { oppdater: ingen, settEtasje: ingen, settLag: ingen, settKurs: ingen, velg: ingen, stopp() { rot.remove(); } };
  }

  /* ---------- tilstand ---------- */
  const mobil = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 600;
  const roligMq = matchMedia('(prefers-reduced-motion: reduce)'), morkMq = matchMedia('(prefers-color-scheme: dark)');
  const rolig = () => roligMq.matches;
  const erMork = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t !== 'light' && morkMq.matches); };
  const lag = { el: false, nett: false, saker: false, tak: true, sol: false, spreng: false };
  /* skjermpunkter øverst og nederst som er dekket av knappene til appen */
  const kant = { topp: 0, bunn: 0, kort: 0 };
  const kam = { az: 0.55, pol: 1.12, dist: 30, x: 0, y: 1, z: 0 };
  let U = UTSEENDER[utseende] || UTSEENDER.naturtro;
  const farger = () => ({ ...(erMork() && !U.flate ? MORKT : LYST), ...U.F });
  let D = {}, H = null, F = farger(), B = null, T = null, geoNokkel = '', etasje = null, kursId = null, valgt = null, stoppet = false, tapt = false;
  let storrelse = 20, liten = false, bredde = 0, hoyde = 0, raf = 0, bev = null, rort = false, merkeliste = [], etiketter = new Map(), punktInfo = new Map(), solInfo = null, solTid = 0, tregt = 0, grovt = false, finTid = 0, forrigeTid = 0, sfaere = 10;

  R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false;
  const scene = new Scene(), kamera = new PerspectiveCamera(FOV, 1, 0.5, 200), himmel = new HemisphereLight('#ffffff', '#cfcbc4', 1.7), sol = new DirectionalLight('#fff4e4', 2);
  sol.castShadow = true; sol.shadow.mapSize.set(mobil ? 1536 : 2048, mobil ? 1536 : 2048); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.04; sol.shadow.radius = 5;
  scene.add(himmel, sol, sol.target);
  const husrot = new Group(), pynt = new Group(), solrot = new Group(); scene.add(husrot, pynt, solrot);
  const merker = new Merker(husrot, F), stråle = new Raycaster(), v3 = new Vector3();
  const pyntRydd = [], solRydd = [];
  const tomListe = l => { for (const x of l) x.dispose(); l.length = 0; };

  /* ---------- tegning, bare når noe er endret ---------- */
  const be = () => { if (!raf && !stoppet && !tapt) raf = requestAnimationFrame(tegn); };
  function tegn(t) {
    raf = 0; if (stoppet || !bredde || !hoyde) return;
    if (bev) steg(t);
    const dt = t - forrigeTid; forrigeTid = t;
    /* Henger enheten etter mens noe beveger seg, tegnes det grovere, og skarpt igjen når det står stille. */
    if (dt < 250) { tregt = dt > 34 ? tregt + 1 : Math.max(0, tregt - 1); if (tregt > 6 && !grovt) { grovt = true; opplosning(); } }
    if (grovt) { clearTimeout(finTid); finTid = setTimeout(() => { grovt = false; tregt = 0; opplosning(); be(); }, 220); }
    holdUte(); settKamera(); const px = piksler(); liten = px < 38; navnelag.classList.toggle('liten', liten);
    for (const m of merker.liste) m.loft = loft(m.rom);
    for (const m of merker.liste) if (m.dyk) m.dy = m.dyk * Math.min(m.rom.plan.d * px * 0.36, Math.max(25, Math.min(45, px * (liten ? 0.95 : 1.1))));
    storrelse = Math.max(20, Math.min(34, px * 0.46)); plasserNavn(px); merker.oppdater(bredde, hoyde, storrelse, klynger());
    R.render(scene, kamera); if (bev) be();
  }
  function opplosning() { const k = Math.min(devicePixelRatio || 1, 2), maks = grovt ? 0.9e6 : 3.2e6; R.setPixelRatio(Math.min(k, Math.max(0.75, Math.sqrt(maks / Math.max(bredde * hoyde, 1))))); R.setSize(bredde, hoyde, false); }
  function settKamera() {
    const s = Math.sin(kam.pol); kamera.position.set(kam.x + Math.sin(kam.az) * s * kam.dist, kam.y + Math.cos(kam.pol) * kam.dist, kam.z + Math.cos(kam.az) * s * kam.dist);
    kamera.up.set(0, 1, 0); kamera.lookAt(kam.x, kam.y, kam.z); kamera.near = Math.max(0.3, kam.dist - sfaere * 2.5); kamera.far = kam.dist + sfaere * 4; kamera.aspect = bredde / hoyde; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld();
  }
  /* Kameraet skal ikke inn i huset: utenfra holdes det utenfor vegger og tak, og sett ovenfra over veggene. */
  function holdUte() {
    if (!H.husramme || (bev && bev.til) || sprengt()) return; const r = H.husramme, p = husrot.position, a = aapenEtasje(), s = Math.sin(kam.pol), d = [Math.sin(kam.az) * s, Math.cos(kam.pol), Math.cos(kam.az) * s];
    const luft = 1.1, y1 = (a ? a.gulv + a.H : H.tak ? H.tak.topp + H.tak.tykk : 3) + p.y + luft * 0.6, b = [[r.x0 + p.x - luft, r.x1 + p.x + luft], [-1e3, y1], [r.y0 + p.z - luft, r.y1 + p.z + luft]], m = [kam.x, kam.y, kam.z];
    if (m.some((v, i) => v < b[i][0] || v > b[i][1])) { const k = m.map((v, i) => v + d[i] * kam.dist); if (k.some((v, i) => v < b[i][0] || v > b[i][1])) return; }
    let ut = Infinity; for (let i = 0; i < 3; i++) if (Math.abs(d[i]) > 1e-4) ut = Math.min(ut, ((d[i] > 0 ? b[i][1] : b[i][0]) - m[i]) / d[i]); if (ut > 0 && kam.dist < ut) kam.dist = ut;
  }
  const piksler = () => hoyde / (2 * Math.tan(FOV * RAD / 2) * kam.dist);

  /* ---------- bygging ---------- */
  /* Rommene det er lyspunkter i. Er ingen lagt inn, regnes det som lys i alle. */
  function lysrom() { const l = liste(D.punkter).filter(p => p.type === 'Lys' && p.romId && !p.uteplassId).map(p => p.romId); return new Set(l.length ? l : H.rom.map(r => r.id)); }
  /* Lampene om kvelden: en liten kule der lyspunktet er, og lyset det kaster på gulvet i rommet. De uten plassering lyser midt i rommet. */
  let lamper = [];
  function tennLamper() {
    for (const x of lamper) { x.mesh.parent && x.mesh.parent.remove(x.mesh); x.rydd.forEach(r => r.dispose()); } lamper = []; if (!U.lamper) return;
    const per = new Map(); for (const m of merkeliste) if (m.slag === 'punkt' && m.type === 'Lys' && etasjeTil(m.rom) >= 0) { const i = m.rom.uteplass && m.rom.fast ? -1 : etasjeTil(m.rom); if (!per.has(i)) per.set(i, []); per.get(i).push(m); }
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), l = g.createRadialGradient(64, 64, 0, 64, 64, 64); l.addColorStop(0, 'rgba(255,176,88,.85)'); l.addColorStop(0.35, 'rgba(255,148,62,.36)'); l.addColorStop(1, 'rgba(255,130,50,0)'); g.fillStyle = l; g.fillRect(0, 0, 128, 128);
    for (const [i, liste] of per) {
      const p = [], uv = [], ix = [], kuler = [];
      for (const m of liste) { const y = navnGulv(m.rom) + 0.022, ute = m.rom.etasje === UTE, f = ute ? Array.from({ length: 24 }, (_, k) => [m.x + Math.cos(k * 0.2618) * 1.7, m.z + Math.sin(k * 0.2618) * 1.7]) : m.rom.form, o = p.length / 3, R0 = ute ? 1.7 : 2.7; for (const q of f) { p.push(q[0], y, q[1]); uv.push((q[0] - m.x) / R0 / 2 + 0.5, (q[1] - m.z) / R0 / 2 + 0.5); } for (const t of ShapeUtils.triangulateShape(f.map(q => new Vector2(q[0], q[1])), [])) ix.push(...t.map(k => k + o)); kuler.push([m.x, m.uplassert ? navnGulv(m.rom) + m.rom.h - 0.15 : m.y, m.z]); }
      const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
      const kart = new CanvasTexture(c), mat = new MeshBasicMaterial({ map: kart, transparent: true, blending: 2, depthWrite: false, side: 2, opacity: 0.75 }), mesh = new Mesh(geo, mat); mesh.raycast = () => {}; mesh.renderOrder = 2;
      const kg = new SphereGeometry(0.075, 12, 8), km = new MeshBasicMaterial({ color: '#ffdf9e' }), k = new InstancedMesh(kg, km, kuler.length), M = new Matrix4(); kuler.forEach((q, j) => k.setMatrixAt(j, M.makeTranslation(...q))); k.frustumCulled = false; k.raycast = () => {}; const G = new Group(); G.add(mesh, k);
      (i < 0 ? B.ute : B.etasjer[i].gruppe).add(G); lamper.push({ mesh: G, rydd: [geo, kart, mat, kg, km, k] });
    }
  }
  function bygg() {
    if (B) { husrot.remove(B.rot); B.rydd.forEach(x => x.dispose()); } if (T) { husrot.remove(T.gruppe); T.rydd.forEach(x => x.dispose()); }
    H.lysrom = U.lamper ? lysrom() : null; B = byggHus(H, F, mobil); lamper = [];
    const inn = innst((D.meta || {}).sol);
    T = byggTomt(H, B.bakke, B.terreng, F, { forside: true, nord: inn.forside == null ? null : 180 - inn.forside, mobil });
    kle(U, B, T, H.lysrom); husrot.add(T.gruppe, B.rot);
    const r = T.ramme; husrot.position.set(-(r.x0 + r.x1) / 2, -B.bakke, -(r.y0 + r.y1) / 2);
    sfaere = Math.hypot(r.x1 - r.x0, r.y1 - r.y0) / 2 + 1; const k = sol.shadow.camera, s = sfaere + 0.5;
    k.left = k.bottom = -s; k.right = k.top = s; k.near = 1; k.far = s * 5; k.updateProjectionMatrix();
    for (const e of B.etasjer) Object.assign(e, { t: 0, y: 0 }); if (B.tak) Object.assign(B.tak, { t: 0, y: 0 });
  }
  const aktiv = () => { const i = etasje == null || etasje === UTE ? -1 : H.etasjer.findIndex(e => e.navn === etasje); return i; };
  /* Sprengt visning: alle etasjene samtidig, løftet fra hverandre, så man ser hva som ligger over hva. */
  const sprengt = () => lag.spreng && aktiv() < 0 && !!H.ramme && H.etasjer.length > 0;
  /* Den øverste synlige etasjen når rommene i den er åpne ovenfra. I sprengt visning er alle åpne. */
  const aapenEtasje = () => { const i = aktiv(); if (i >= 0) return H.etasjer[i]; return sprengt() || (!lag.tak && H.tak) ? (H.tak ? H.tak.over : null) : null; };
  const etasjeTil = r => H.etasjer.findIndex(e => e.navn === (r.paa || r.etasje));
  const erAapen = r => { if (sprengt()) return etasjeTil(r) >= 0 && r.etasje !== UTE; const a = aapenEtasje(); return !!a && (r.etasje === a.navn || r.paa === a.navn); };
  /* Hvor mye etasjen til et rom er løftet akkurat nå. */
  const loft = r => { const i = etasjeTil(r); return i >= 0 && !(r.uteplass && r.fast) ? B.etasjer[i].y : 0; };
  const sprengvinkel = () => 0.74 + 0.2 * Math.min(1, Math.max(0, bredde / Math.max(hoyde, 1) - 0.6));
  function sprengAvstand() { const r = H.husramme; if (!r) return 0; const d = (r.y1 - r.y0) * Math.cos(0.5) + (r.x1 - r.x0) * Math.sin(0.5) * 0.45; return Math.min(7.5, Math.max(1.8, d / Math.tan(sprengvinkel()) - 1.6)); }

  /* Hvor hver etasje skal: til er 1 når den skal bort, y er løftet. Det øverste går først opp og kommer sist ned. */
  function maal(i) {
    if (sprengt()) { const g = sprengAvstand(); let n = -1; const l = B.etasjer.map((e, j) => { if (H.etasjer[j].omriss.length) n++; return { o: e, til: 0, y: Math.max(0, n) * g, ute: 1 }; }); if (B.tak) l.push({ o: B.tak, til: 1, y: Math.max(0, n) * g + 3 }); return l; }
    const l = B.etasjer.map((e, j) => ({ o: e, til: i < 0 || j <= i ? 0 : 1, y: i < 0 || j <= i ? 0 : 2.6 + 1.1 * (j - i) }));
    if (B.tak) { const bort = !(i < 0 && lag.tak); l.push({ o: B.tak, til: bort ? 1 : 0, y: bort ? 2.8 + 1.1 * (i < 0 ? 0 : B.etasjer.length - i) : 0 }); }
    return l;
  }
  /* ute: hvor mye av terrassen er tonet bort. I sprengt visning ville den ligget foran etasjen under. */
  function settGruppe(o, t, y, ute = 0) {
    o.ute = ute;
    o.t = t; o.y = y; o.gruppe.visible = t < 0.995; o.gruppe.position.y = y; const kaster = t < 0.5;
    for (const m of o.gruppe.children) { if (m.isGroup) { m.visible = t < 0.4; continue; } if (m.userData.skygge == null) m.userData.skygge = m.castShadow; m.castShadow = m.userData.skygge && kaster; }
    for (const m of o.mats) {
      if (m.userData.op == null) { m.userData.op = m.opacity; m.userData.tr = m.transparent; }
      const tr = m.userData.tr || t > 0.001; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = m.userData.op * (1 - t);
    }
    if (o.mats2) for (const m of o.mats2) { const bort = Math.max(t, ute); m.visible = bort < 0.995; m.transparent = bort > 0.001; m.opacity = 1 - bort; }
    if (o.uteMesh) for (const m of o.uteMesh) m.castShadow = kaster && ute < 0.5;
  }
  function boks() {
    const i = aktiv(), e = i >= 0 && H.etasjer[i].omriss.length ? H.etasjer[i] : null, p = husrot.position;
    if (!H.ramme) { const r = T.ramme; return { x0: r.x0 + p.x, x1: r.x1 + p.x, z0: r.y0 + p.z, z1: r.y1 + p.z, y0: -0.3, y1: 0.8 }; }
    const pkt = e ? e.omriss.flatMap(o => o.ytre) : null, r = pkt ? { x0: Math.min(...pkt.map(q => q[0])), x1: Math.max(...pkt.map(q => q[0])), y0: Math.min(...pkt.map(q => q[1])), y1: Math.max(...pkt.map(q => q[1])) } : H.ramme;
    const u = e ? 0 : 0.7; return { x0: r.x0 - u + p.x, x1: r.x1 + u + p.x, z0: r.y0 - u + p.z, z1: r.y1 + u + p.z, y0: (e ? e.gulv : B.bakke) + p.y, y1: (e ? e.gulv + e.H : aktiv() < 0 && lag.tak ? H.topp : H.tak ? H.tak.raft : 1) + p.y };
  }
  /* Punktene som skal være med i bildet. Hele huset: taket, pipa og det som står rundt, men ikke hjørnene av tomta. */
  function utstrekning(b) {
    const p = husrot.position, l = [], pt = (x, y, z) => l.push([x + p.x, y + p.y, z + p.z]);
    if (sprengt()) {
      const g = sprengAvstand(); let n = -1;
      for (const e of H.etasjer) if (e.omriss.length) { n++; for (const o of e.omriss) for (const q of o.ytre) { pt(q[0], e.gulv + n * g, q[1]); pt(q[0], e.gulv + e.H + n * g, q[1]); } }
      return l;
    }
    if (H.husramme && aktiv() < 0) {
      const T0 = H.tak, r = H.husramme, y1 = T0 ? T0.raft : 2;
      for (const x of [r.x0, r.x1]) for (const z of [r.y0, r.y1]) { pt(x, B.terreng(x, z), z); pt(x, y1, z); }
      if (T0 && lag.tak) { for (const o of T0.skall) { const u = utvid(o, T0.utstikk); u.forEach((a, i) => { const c = u[(i + 1) % u.length], m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; for (const q of [a, m]) pt(q[0], takHoyde(T0, ...q) + T0.tykk, q[1]); }); } if (H.pipe) pt(H.pipe.x + H.pipe.b / 2, H.pipe.topp, H.pipe.y + H.pipe.d / 2); }
      for (const u of H.uteplasser) if (!u.inne) { if (u.form) { const topp = u.type === 'carport' ? 0 : Math.max(0, ...u.rekkverk.map(q => q.hoyde)); for (const q of u.form) { pt(q[0], u.hoyde + topp, q[1]); pt(q[0], B.terreng(...q), q[1]); } } else for (const q of [u.fra, u.til]) pt(q[0], q[2] + 0.5, q[1]); }
      for (const q of H.ute) for (const a of q.form) pt(a[0], B.terreng(...a), a[1]);
      return l;
    }
    for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) l.push([x, y, z]);
    return l;
  }
  /* Avstanden og midtpunktet som gjør at alt sammen får plass med luft rundt, sett fra den gitte vinkelen. Nederst er det satt av plass til knappene. */
  function innramming(az, pol) {
    const b = boks(), M = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], w = Math.max(bredde, 1), h = Math.max(hoyde, 1), s = Math.sin(pol), c = Math.cos(pol), sa = Math.sin(az), ca = Math.cos(az);
    const H0 = [ca, 0, -sa], O = [-sa * c, s, -ca * c], K = [sa * s, c, ca * s], prikk = (a, q) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2], th = Math.tan(FOV * RAD / 2), tw = th * w / h;
    const luft = Math.max(16, Math.min(w, h) * (aktiv() < 0 ? 0.075 : 0.05)), side = tw * (1 - 2 * luft / w), opp = th * (1 - 2 * Math.min(luft + kant.topp, h * 0.3) / h), ned = th * (1 - 2 * Math.min(luft + 40 + kant.bunn, h * 0.34) / h), q = [];
    for (const e of utstrekning(b)) { const v = e.map((t, i) => t - M[i]); q.push([prikk(H0, v), prikk(O, v), prikk(K, v)]); }
    const storst = f => Math.max(...q.map(f)), d = Math.max(4, (storst(v => v[0] + side * v[2]) + storst(v => -v[0] + side * v[2])) / (2 * side), (storst(v => v[1] + opp * v[2]) + storst(v => -v[1] + ned * v[2])) / (opp + ned));
    const flytt = (i, a, e) => (storst(v => v[i] - a * (d - v[2])) - storst(v => -v[i] - e * (d - v[2]))) / 2, fx = flytt(0, side, side), fy = flytt(1, opp, ned);
    return { az, pol, dist: d, x: M[0] + H0[0] * fx + O[0] * fy, y: M[1] + O[1] * fy, z: M[2] + H0[2] * fx + O[2] * fy };
  }
  function utsyn() {
    const inne = H.ramme && aktiv() >= 0, smal = bredde / Math.max(hoyde, 1) < 0.85;
    if (sprengt()) return innramming(smal ? 0.5 : 0.42, sprengvinkel());
    return inne ? innramming(0, 0.42) : innramming(smal ? 0.72 : 0.55, H.ramme ? (lag.tak || !H.tak ? 1.17 : 0.62) : 0.98);
  }
  /* Går mykt til riktig etasje og utsnitt. Med redusert bevegelse skjer det med en gang. */
  function gaTil(ny, animer) {
    const mal = maal(aktiv()), fra = { ...kam }, u = ny || null;
    if (u) { u.az = fra.az + Math.atan2(Math.sin(u.az - fra.az), Math.cos(u.az - fra.az)); }
    const n = mal.length, grupper = mal.map((m, i) => ({ ...m, fra: m.o.t, fraUte: m.o.ute || 0, ute: m.ute || 0, fraY: m.o.t > 0.99 && !m.til ? m.o.y || m.y + 3 : m.o.y, vent: 0 }));
    /* Det øverste løftes først. På vei ned lander det nederste først. */
    const flyttes = grupper.filter(g => g.fra !== g.til || g.fraY !== g.y || g.fraUte !== g.ute), opp = flyttes.some(g => g.y > g.fraY);
    flyttes.forEach((g, i) => { g.vent = (opp ? flyttes.length - 1 - i : i) * Math.min(0.16, 0.4 / Math.max(1, flyttes.length)); });
    if (!animer || rolig() || !bredde) { grupper.forEach(g => settGruppe(g.o, g.til, g.y, g.ute)); if (u) Object.assign(kam, u); bev = null; R.shadowMap.needsUpdate = true; if (B) strekene(); }
    else { bev = { t0: 0, tid: flyttes.length ? 1050 : 620, grupper, flyttes, fra, til: u }; if (flyttes.length) pynt.visible = false; }
    be();
  }
  /* Kameraet går til det som er valgt. Retningen beholdes, men dreies så vidt hvis veggen punktet sitter på, vender bort. */
  function flyTil(v) {
    const m = v.type === 'rom' ? null : punktInfo.get(v.type + ':' + v.id), r = m ? m.rom : H.rom.find(q => q.id === v.id); if (!r || !bredde || !etasjeVises(r)) return;
    const p = husrot.position, inne = !!aapenEtasje(), til = { ...kam }, y0 = navnGulv(r) + maalLoft(r), th = Math.tan(FOV * RAD / 2), tw = th * bredde / hoyde;
    if (m && !m.uplassert) {
      Object.assign(til, { x: m.x + p.x, y: m.y + maalLoft(r) + p.y, z: m.z + p.z, dist: Math.max(inne ? 9 : 14, 2.1 / Math.min(tw, th)) });
      if (m.vegg && inne) { const a = Math.atan2(m.vegg[0], m.vegg[1]), d = Math.atan2(Math.sin(kam.az - a), Math.cos(kam.az - a)), g = 1.15; if (Math.abs(d) > g) til.az = kam.az - d + Math.sign(d) * g; }
    } else {
      const c = Math.abs(Math.cos(kam.az)), s = Math.abs(Math.sin(kam.az)), { b, d } = r.plan, B0 = b * c + d * s, D0 = (d * c + b * s) * Math.max(Math.cos(kam.pol), 0.35) + r.h * Math.sin(kam.pol);
      Object.assign(til, { x: r.midt.x + p.x, y: y0 + p.y + (inne ? 0.5 : r.h / 2), z: r.midt.y + p.z, dist: Math.max(inne ? 9 : 16, B0 / tw * 0.72, D0 / th * 0.72) });
    }
    til.dist = Math.min(til.dist, Math.max(kam.dist, utsyn().dist));
    /* midt i det som er ledig mellom knappene, ikke midt i lerretet */
    const f = (kant.bunn + (kant.bunn ? Math.max(kant.kort, 100) : kant.kort) - kant.topp) / 2 * 2 * th * til.dist / hoyde, c0 = Math.cos(til.pol); til.x += Math.sin(til.az) * c0 * f; til.z += Math.cos(til.az) * c0 * f; til.y -= Math.sin(til.pol) * f;
 styring.stans(); rort = true; tilbake.hidden = false; gaTil(til, true);
  }
  const navnGulv = r => (r.uteplass ? r.flate : B.romflater.get(r.id).y);
  /* Løftet etasjen får når den er på plass, også om den er på vei. */
  const maalLoft = r => { const i = etasjeTil(r); return i >= 0 && !(r.uteplass && r.fast) ? maal(aktiv())[i].y : 0; };
  function steg(t) {
    if (!bev.t0) bev.t0 = t; const k = Math.min(1, (t - bev.t0) / bev.tid), e = mjuk(k), maks = Math.max(0, ...bev.flyttes.map(g => g.vent));
    for (const g of bev.flyttes) {
      const p = k === 1 ? 1 : Math.min(1, Math.max(0, (k - g.vent) / (1 - maks))), bort = g.til > g.fra, f = g.til === g.fra ? 0 : mjuk(Math.min(1, Math.max(0, bort ? (p - 0.3) / 0.7 : p / 0.6)));
      settGruppe(g.o, g.fra + (g.til - g.fra) * f, g.fraY + (g.y - g.fraY) * mjuk(p), g.fraUte + (g.ute - g.fraUte) * p);
    }
    /* skyggene er halve arbeidet. På en treg enhet tegnes de sjeldnere mens noe flytter seg. */
    if (bev.flyttes.length && (!grovt || k === 1 || (bev.n = (bev.n || 0) + 1) % 4 === 0)) R.shadowMap.needsUpdate = true;
    if (bev.til) for (const n in bev.til) kam[n] = bev.fra[n] + (bev.til[n] - bev.fra[n]) * e;
    if (k === 1) { const f = bev.flyttes.length; bev = null; if (f) strekene(); }
  }

  /* ---------- lys ---------- */
  function lyssett() {
    const inn = innst((D.meta || {}).sol); solInfo = null; tomListe(solRydd); solrot.clear();
    const inne = !!aapenEtasje(); let ret = inne ? new Vector3(-0.4, 1.5, 0.45) : new Vector3(-0.6, 1, 0.75), L = U.lys || { sol: F.sol, himmel: F.himmel, farge: '#fff3e2', hFarge: '#ffffff' }, styrke = L.sol, farge = L.farge, h = L.himmel * (inne && U.lamper ? 1.5 : 1), hFarge = L.hFarge, lokk = false;
    if (lag.sol) {
      const ms = klokke(), p = solPos(ms, inn.lat, inn.lon), oppe = synlig(p, inn), kjent = inn.forside != null; solInfo = { p, oppe, kjent, ms, inn };
      const v = (az, alt) => { const a = (az - (kjent ? inn.forside : 180)) * RAD, c = Math.cos(alt * RAD); return new Vector3(-Math.sin(a) * c, Math.sin(alt * RAD), Math.cos(a) * c); };
      if (p.alt < -0.833) { const natt = Math.min(1, -p.alt / 9); styrke = 0; h = F.himmel * (0.72 - 0.34 * natt); hFarge = '#b9cbea'; }
      else if (!oppe) { styrke = 0; h = F.himmel * 0.8; hFarge = '#dde6f2'; }
      else if (kjent) { ret = v(p.az, Math.max(p.alt, 1.5)); const lav = Math.min(1, Math.max(0, p.alt) / 28); styrke = inne ? 2.1 + 1.3 * lav : 2.2 + 0.7 * lav; farge = new Color('#ffb066').lerp(new Color('#fff3df'), Math.sqrt(lav)); h = F.himmel * (inne ? 0.86 : 0.78); hFarge = inne ? '#f3f3f2' : '#dfe9f7'; lokk = true; }
      if (kjent) solbane(dagsbane(ms, inn.lat, inn.lon), v, p);
      if (!solTid) solTid = setInterval(() => { if (!document.hidden) { lyssett(); visMelding(); be(); } }, 60000);
    } else if (solTid) { clearInterval(solTid); solTid = 0; }
    rot.style.background = lag.sol && !U.flate ? himmelfarge(solInfo.p.alt, F.mork) : U.bakgrunn || '';
    sol.position.copy(ret.normalize().multiplyScalar(sfaere * 2.4)); const demp = kursId ? (inne ? 0.86 : 0.62) : 1; sol.intensity = styrke * demp; sol.color.set(farge); himmel.intensity = h * demp; himmel.color.set(hFarge);
    /* Når vi ser ned i en etasje, skal sola likevel bare slippe inn gjennom vinduene. Et usynlig lokk kaster skyggen. */
    const aapen = aapenEtasje(); for (const e of B.etasjer) if (e.lokk) e.lokk.visible = lokk && (e.data === aapen || sprengt());
    /* sett innenfra er rutene mørke, lyset er inne */
    for (const e of B.etasjer) if (e.glassLys) { const m = e.glassLys.material; m.emissiveIntensity = inne ? 0.06 : 0.85; m.color.set(inne ? '#6f86ad' : '#c99a55'); m.userData.op = inne ? 0.5 : 0.86; if (e.t < 0.01) m.opacity = m.userData.op; }
    R.shadowMap.needsUpdate = true;
  }
  function solbane(bane, v, p) {
    const r = sfaere * 0.98, opp = bane.filter(q => q.alt > -0.5); if (opp.length > 1) {
      const pkt = []; for (let i = 1; i < bane.length; i++) if (bane[i].alt > -0.5 && bane[i - 1].alt > -0.5) { const a = v(bane[i - 1].az, bane[i - 1].alt), b = v(bane[i].az, bane[i].alt); pkt.push(a.x * r, a.y * r, a.z * r, b.x * r, b.y * r, b.z * r); }
      const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pkt, 3)); const m = new LineBasicMaterial({ color: '#e0a030', transparent: true, opacity: 0.75 }); solRydd.push(g, m); solrot.add(new LineSegments(g, m));
    }
    const kule = new SphereGeometry(1, 24, 16), m1 = new MeshBasicMaterial({ color: '#ffc34a' }), m2 = new MeshBasicMaterial({ color: '#e0a030' }); solRydd.push(kule, m1, m2);
    for (const q of bane) if (q.hel && q.alt > 0) { const x = new Mesh(kule, m2); x.scale.setScalar(sfaere * 0.009); x.position.copy(v(q.az, q.alt)).multiplyScalar(r); solrot.add(x); }
    if (p.alt > -0.833) { const x = new Mesh(kule, m1); x.scale.setScalar(sfaere * 0.042); x.position.copy(v(p.az, Math.max(0, p.alt))).multiplyScalar(r); solrot.add(x); }
  }

  /* ---------- innhold: punkter, nett og saker ---------- */
  const navnY = r => r.uteplass ? r.flate + 0.02 : B.romflater.get(r.id).y + (r.etasje === UTE ? 0.02 : r.h * 0.4);
  function innhold() {
    const kurser = D.kurser || {}, rom = new Map(H.rom.map(r => [r.id, r])), gulvY = r => (r.uteplass ? r.flate : B.romflater.get(r.id).y), ut = [], ute = new Map();
    /* uteplassId går foran romId. Finnes ikke uteplassen, gjelder rommet. */
    const sted = p => { if (p.uteplassId) { if (!ute.has(p.uteplassId)) ute.set(p.uteplassId, uteSomRom(H, p.uteplassId)); if (ute.get(p.uteplassId)) return ute.get(p.uteplassId); } return rom.get(p.romId); };
    punktInfo = new Map(); vifte = null; settKursfarger();
    const alle = [...liste(D.punkter).map(p => ({ slag: 'punkt', p })), ...liste(D.nett).map(p => ({ slag: 'nett', p }))].filter(q => sted(q.p));
    const uten = new Map();
    for (const q of alle) {
      const r = sted(q.p), s = plasser(r, q.p), kurs = q.slag === 'punkt' ? kurser[q.p.kursId] || null : null;
      const m = { slag: q.slag, id: q.p.id, type: q.p.type || 'Annet', navn: q.p.navn || q.p.type || 'Uten navn', rom: r, kurs, kursId: q.p.kursId || null, romId: q.p.romId || null, el: q.slag === 'punkt' && erEl(q.p.type), uplassert: !s };
      m.ukjent = m.el && !kurs; m.farge = m.el && kurs ? kursfarger.get(m.kursId) : null;
      if (s) Object.assign(m, { x: s.x, y: gulvY(r) + s.z, z: s.y, over: s.z, vegg: s.vegg }); else { if (!uten.has(r)) uten.set(r, []); uten.get(r).push(m); }
      ut.push(m); punktInfo.set(q.slag + ':' + m.id, m);
    }
    /* De uten plassering samles i ett merke under romnavnet, se samle(). */
    for (const [r, l] of uten) for (const m of l) Object.assign(m, { y: navnY(r), over: 0, x: r.midt.x, z: r.midt.y });
    const saker = new Map(); for (const s of liste(D.saker)) if (s.status !== 'løst' && rom.has(s.romId)) { if (!saker.has(s.romId)) saker.set(s.romId, []); saker.get(s.romId).push(s); }
    for (const [id, l] of saker) { const r = rom.get(id), a = ALVOR.find(x => l.some(s => s.alvor === x)) || 'lav'; ut.push({ slag: 'sak', id, type: 'sak', alvor: a, antall: l.length, rom: r, x: r.midt.x, z: r.midt.y, y: navnY(r), dyk: -0.9, over: 0 }); }
    merkeliste = ut; tennLamper();
  }
  /* Kursene får hver sin farge etter rekkefølgen i skapet. Etter ti begynner fargene på nytt. */
  let kursfarger = new Map();
  function settKursfarger() {
    const nr = k => { const n = parseFloat(k.nr); return Number.isFinite(n) ? n : 1e6; }, l = liste(D.kurser).sort((a, b) => String(a.skapId || '').localeCompare(String(b.skapId || '')) || nr(a) - nr(b) || String(a.id).localeCompare(String(b.id)));
    kursfarger = new Map(l.map((k, i) => [k.id, KURSFARGER[i % KURSFARGER.length]]));
  }
  /* Merker som ligger oppå hverandre på skjermen, slås sammen til ett med antallet i. Det valgte og de som er tonet ned, holdes utenfor. */
  let vifte = null;
  function klynger() {
    const l = [], p = husrot.position, inne = !!aapenEtasje(), r2 = (storrelse * (inne ? 1.02 : 1.7)) ** 2;
    if (vifte && Math.abs(Math.log(kam.dist / vifte.dist)) > 0.25 && !bev) vifte = null;
    for (const m of merker.liste) {
      m.iKlynge = null; if (m.uplassert || m.slag === 'sak' || m.slag === 'samling') continue; m.rad = 0; m.dy = 0;
      if (vifte && vifte.l.has(m)) { const i = vifte.l.get(m), n = vifte.l.size, a = i / n * Math.PI * 2 - Math.PI / 2, r = Math.max(0.85, 0.62 / Math.sin(Math.PI / Math.max(n, 3))); m.rad = Math.cos(a) * r; m.dy = Math.sin(a) * r * storrelse; continue; }
      if (!m.treff || erValgt(m.slag, m.id)) continue;
      v3.set(m.x + p.x, m.y + m.loft + p.y, m.z + p.z).project(kamera); if (v3.z > 1) continue;
      const x = (v3.x + 1) / 2 * bredde, y = (1 - v3.y) / 2 * hoyde, hvor = inne ? m.rom : m.rom.paa || m.rom.etasje, k = l.find(q => q.hvor === hvor && (q.sx - x) ** 2 + (q.sy - y) ** 2 < r2);
      if (k) k.m.push(m); else l.push({ hvor, sx: x, sy: y, m: [m] });
    }
    const ut = []; for (const { m: q } of l) if (q.length > 1) {
      const n = q.length, snitt = f => q.reduce((a, m) => a + f(m), 0) / n, farge = q.every(m => m.farge === q[0].farge) ? q[0].farge : null;
      const k = { slag: 'klynge', type: '', antall: n, farge, medlemmer: q, rom: q[0].rom, x: snitt(m => m.x), y: snitt(m => m.y + m.loft), z: snitt(m => m.z), alfa: 1, skala: 1.2, treff: true, glod: q.some(m => m.glod) };
      for (const m of q) m.iKlynge = k; ut.push(k);
    }
    return ut;
  }
  /* Ett merke per rom for alt som mangler plassering, med antallet i. Bare når vi ser ned i rommet, ellers ser det ut som om det sitter på fasaden. */
  function samle(vis, kurs) {
    const aapen = aapenEtasje(), l = new Map();
    for (const m of vis) if (m.uplassert) { m.samling = null; if (aapen && erAapen(m.rom) && !(kurs && m.kursId !== kurs && !erValgt(m.slag, m.id))) { if (!l.has(m.rom)) l.set(m.rom, []); l.get(m.rom).push(m); } }
    const ut = new Map();
    for (const [r, q] of l) { const v = q.some(m => erValgt(m.slag, m.id)), s = { slag: 'samling', id: r.id, type: 'Annet', antall: q.length, eneste: q.length === 1 ? q[0] : null, uplassert: true, rom: r, x: r.midt.x, z: r.midt.y, y: navnY(r), over: 0, dyk: 1, alfa: 1, skala: v ? 1.3 : 1.1, treff: true }; for (const m of q) m.samling = s; ut.set(r, s); }
    return ut;
  }
  const etasjeVises = r => { if (sprengt() && (r.etasje === UTE || r.uteplass)) return false; const i = aktiv(); return i < 0 ? true : r.etasje === H.etasjer[i].navn || r.paa === H.etasjer[i].navn; };
  const erValgt = (t, id) => !!valgt && valgt.type === t && valgt.id === id;

  /* Setter farger, merker, streker og tekster ut fra lag, kurs og valg. */
  function fargelegg() {
    const aapen = aapenEtasje(), kurs = kursId != null && kursId !== '' ? kursId : null, siste = {};
    for (const m of liste(D.nettmal)) if (m.romId && (!siste[m.romId] || `${m.dato || ''} ${m.tid || ''}` > `${siste[m.romId].dato || ''} ${siste[m.romId].tid || ''}`)) siste[m.romId] = m;
    const alle = merkeliste.filter(m => etasjeVises(m.rom)).filter(m => {
      if (m.slag === 'sak') return lag.saker && !kurs;
      if (erValgt(m.slag, m.id)) return true;
      if (m.slag === 'nett') return lag.nett;
      if (kurs) return m.kursId === kurs || (lag.el && m.el);
      return m.el ? lag.el : erValgt('rom', m.rom.id) || erValgt('rom', m.romId);
    });
    for (const m of alle) { const paa = kurs && m.slag === 'punkt' && m.kursId === kurs; m.alfa = kurs && !paa && !erValgt(m.slag, m.id) ? 0.16 : 1; m.glod = !!paa; m.skala = (paa ? 1.25 : kurs ? 0.8 : 1) * (erValgt(m.slag, m.id) ? 1.3 : 1) * (m.slag === 'sak' ? 1.15 : 1); m.treff = m.alfa > 0.5; }
    const utenPos = samle(alle, kurs), vis = [...alle.filter(m => !m.uplassert), ...utenPos.values()], tent = new Set(merkeliste.filter(m => kurs && m.kursId === kurs).map(m => m.rom.id)), medSak = new Map(merkeliste.filter(m => m.slag === 'sak').map(m => [m.rom.id, m.alvor]));
    merker.svak.value = kurs ? 0.9 : aapen ? 0.42 : 0.3; rot.dataset.kurs = kurs ? '1' : ''; merker.sett(vis, F);
    for (const [id, q] of B.romflater) {
      const c = q.mesh.material.color.copy(q.farge); if (q.glod) q.mesh.material.emissive.copy(q.glod); else q.mesh.material.emissive.set(0);
      if (lag.nett && !kurs) { const s = siste[id] && signal(siste[id].dbm); if (s) c.lerp(new Color(F.lys[s]), 0.7); }
      if (lag.saker && !kurs && medSak.has(id)) c.lerp(new Color(F.sak), 0.5);
      if (kurs) { if (tent.has(id)) { c.lerp(new Color(F.kurs), 0.5); q.mesh.material.emissive.set(F.kurs).multiplyScalar(0.05); } else c.multiplyScalar(0.55); }
      if (erValgt('rom', id)) { c.lerp(new Color(F.valgtGulv), 0.72); }
      /* et rom på en terrasse synes bare når det er merket, ellers er terrassen gulvet */
      if (q.bareMerket) q.mesh.visible = !c.equals(q.farge);
    }
    sistVis = [vis, kurs]; strekene(); etikettene(aapen, siste, utenPos, tent, kurs, alle); omModellen(); visMelding(); be();
  }
  let sistVis = null;
  const strekene = () => { if (!sistVis) return; if (bev && bev.flyttes.length) { pynt.visible = false; return; } pynt.visible = true; strek(...sistVis); };
  function strek(vis, kurs) {
    tomListe(pyntRydd); pynt.clear(); pynt.position.copy(husrot.position);
    /* loddstrek ned til gulvet, så man ser hvor det som henger høyt, faktisk står */
    const p = []; for (const m of vis) if (m.over > 0.5 && m.alfa > 0.5) { const l = loft(m.rom); p.push(m.x, m.y + l, m.z, m.x, m.y + l - m.over + 0.02, m.z); }
    if (p.length) { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); const m = new LineBasicMaterial({ color: '#59636f', transparent: true, opacity: 0.55 }); pyntRydd.push(g, m); const l = new LineSegments(g, m); l.renderOrder = 10; pynt.add(l); }
    /* ramme rundt valgt rom */
    const q = valgt && valgt.type === 'rom' ? B.romflater.get(valgt.id) : null;
    if (q && etasjeVises(q.rom)) { const z = q.y + 0.03 + loft(q.rom); stenger(q.rom.form.map((a, i, l) => [[a[0], z, a[1]], [l[(i + 1) % l.length][0], z, l[(i + 1) % l.length][1]]]), 0.035, F.valgt, 1, !!aapenEtasje()); }
    if (sprengt()) hjelpelinjer();
    if (!lag.nett || kurs) return;
    const st = new Map(vis.filter(m => m.slag === 'nett').map(m => [m.id, m])), kabel = [], fiber = [], luft = [];
    for (const n of liste(D.nett)) { const a = st.get(n.id), b = st.get(n.forelderId); if (!a || !b) continue; const s = [[a.x, a.y + loft(a.rom), a.z], [b.x, b.y + loft(b.rom), b.z]];
      if (n.kobling === 'kabel') kabel.push(s); else if (n.kobling === 'fiber') fiber.push(s);
      else { const L = Math.hypot(s[0][0] - s[1][0], s[0][1] - s[1][1], s[0][2] - s[1][2]), k = Math.max(2, Math.round(L / 0.36)), pk = t => s[0].map((v, i) => v + (s[1][i] - v) * t); for (let i = 0; i < k; i++) luft.push([pk((i + 0.22) / k), pk((i + 0.78) / k)]); } }
    stenger(kabel, 0.024, '#0f8478', 0.95); stenger(fiber, 0.03, '#c2622c', 0.95); stenger(luft, 0.022, '#0f8478', 0.85);
  }
  /* Stiplede lodd fra hjørnene i en etasje til den over, så man ser hvordan de står på hverandre. */
  function hjelpelinjer() {
    const p = [], l = H.etasjer.map((e, i) => ({ e, y: B.etasjer[i].y })).filter(q => q.e.omriss.length);
    for (let i = 1; i < l.length; i++) { const u = l[i - 1], o = l[i], y0 = u.e.gulv + u.e.H + u.y, y1 = o.e.gulv - 0.3 + o.y; for (const q of o.e.omriss) for (const h of q.ytre) if (u.e.omriss.some(w => inni(w.ytre, ...h) || naermest(w.ytre, ...h).d < 0.3)) for (let z = y0; z < y1; z += 0.34) p.push(h[0], z, h[1], h[0], Math.min(z + 0.18, y1), h[1]); }
    if (!p.length) return; const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); const m = new LineBasicMaterial({ color: F.mork ? '#aeb8c4' : '#59636f', transparent: true, opacity: 0.6 }); pyntRydd.push(g, m); pynt.add(new LineSegments(g, m));
  }
  function stenger(l, r, farge, op, dybde = false) {
    if (!l.length) return; const g = new CylinderGeometry(1, 1, 1, 8), m = new MeshBasicMaterial({ color: farge, transparent: true, opacity: op, depthTest: dybde }), x = new InstancedMesh(g, m, l.length), M = new Matrix4(), q = new Quaternion(), opp = new Vector3(0, 1, 0);
    l.forEach(([a, b], i) => { const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 1e-3; q.setFromUnitVectors(opp, d.divideScalar(L)); M.compose(new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new Vector3(r, L, r)); x.setMatrixAt(i, M); });
    x.frustumCulled = false; x.renderOrder = 12; pyntRydd.push(g, m, x); pynt.add(x);
  }

  /* ---------- tekst oppå modellen ---------- */
  function etikettene(aapen, siste, utenPos, tent, kurs, vis) {
    const fokus = document.activeElement && navnelag.contains(document.activeElement) ? document.activeElement.dataset.rom : null, nye = new Map();
    const synlige = H.rom.filter(r => erAapen(r) || (r.etasje === UTE && aktiv() < 0 && !sprengt()) || (!aapen && erValgt('rom', r.id)));
    for (const r of synlige) {
      const e = lagEl('button', 'h3d-rom'); e.type = 'button'; e.dataset.rom = r.id; e.append(lagEl('b', '', r.navn));
      const m = lag.nett && siste[r.id] && tall(siste[r.id].dbm) ? `${String(siste[r.id].dbm).replace('-', '−')} dBm` : null; e.append(lagEl('span', '', m || `${r.malt ? '' : 'ca. '}${nb(r.areal)} m²`));
      if (utenPos.has(r) && aapen) { const i = lagEl('i', '', `${utenPos.get(r).antall} uten plass`); i.dataset.n = utenPos.get(r).antall; e.append(i); } e.setAttribute('aria-pressed', String(erValgt('rom', r.id)));
      if (kurs && !tent.has(r.id)) e.classList.add('dempet'); e.addEventListener('click', () => brukervalg({ type: 'rom', id: r.id }));
      nye.set(r.id, { e, r, x: r.midt.x, y: navnY(r), z: r.midt.y, ned: vis.some(m => m.rom === r && !m.uplassert && m.slag !== 'sak' && Math.hypot(m.x - r.midt.x, m.z - r.midt.y) < 0.8), plass: r.midt.d ? r.midt.d * 2 : 2, samling: utenPos.get(r) || null });
    }
    if (sprengt()) H.etasjer.forEach((e, i) => { if (!e.omriss.length) return; if (fokusEtasje == null && valgt && valgt.type === 'rom') { const q = H.rom.find(r => r.id === valgt.id); if (q && etasjeTil(q) === i) fokusEtasje = i; } const v = e.omriss[0].ytre.reduce((a, b) => (b[0] * 0.9 - b[1] * 0.4 < a[0] * 0.9 - a[1] * 0.4 ? b : a)), t = lagEl('button', 'h3d-rom h3d-etasje'); t.type = 'button'; t.append(lagEl('b', '', e.navn)); t.setAttribute('aria-pressed', String(fokusEtasje === i)); t.addEventListener('click', () => { fokusEtasje = fokusEtasje === i ? null : i; fargelegg(); }); nye.set('etasje' + i, { e: t, i, x: v[0], y: e.gulv + 0.4, z: v[1], plass: 99, navn: true }); });
    if (aapen && !sprengt()) for (const [i, l] of aapen.hull.entries()) { const x0 = Math.min(...l.map(q => q[0])), x1 = Math.max(...l.map(q => q[0])), y0 = Math.min(...l.map(q => q[1])), y1 = Math.max(...l.map(q => q[1])); const e = lagEl('span', 'h3d-rom hull'); e.append(lagEl('span', '', 'ikke målt')); nye.set('hull' + i, { e, x: (x0 + x1) / 2, y: aapen.gulv, z: (y0 + y1) / 2, plass: Math.min(x1 - x0, y1 - y0) }); }
    if (aktiv() < 0 && !sprengt() && H.ramme) H.etasjer.forEach((e, i) => { if (!B.etasjer[i].tom) return; const t = lagEl('span', 'h3d-rom hull'); t.append(lagEl('b', '', e.navn), lagEl('span', '', 'ikke målt')); nye.set('tom' + i, { e: t, x: (H.ramme.x0 + H.ramme.x1) / 2, y: e.gulv + 1, z: H.ramme.y1, plass: 9 }); });
    const v = valgt && valgt.type !== 'rom' ? vis.find(m => m.slag === valgt.type && m.id === valgt.id) : null;
    if (v) {
      const e = lagEl('div', 'h3d-kort'); e.append(lagEl('b', '', v.navn)); const k = v.kurs;
      if (v.slag === 'punkt') { const s = lagEl('span', '', v.type === 'Annet' ? '' : v.type); if (v.el) s.append(v.type ? ' · ' : '', k ? Object.assign(lagEl('i', 'h3d-prikk'), { style: `background:${v.farge}` }) : '', k ? lagEl('em', 'ok', `${k.nr != null && String(k.nr).trim() ? 'Kurs ' + String(k.nr).trim() + ' ' : ''}${k.navn || ''}`.trim() || 'Kurs uten navn') : lagEl('em', 'varsel', 'ukjent kurs')); e.append(s); }
      else e.append(lagEl('span', '', v.type)); if (v.uplassert) e.append(lagEl('span', 'varsel', 'Plassering ikke satt'));
      nye.set('kort', { e, x: v.x, y: v.y, z: v.z, m: v.samling || v, kort: true });
    }
    if (solInfo && solInfo.kjent) for (const q of dagsbane(solInfo.ms, solInfo.inn.lat, solInfo.inn.lon)) if (q.hel && q.alt > 1) { const e = lagEl('span', 'h3d-tid', kl(q.ms).slice(0, 2)), a = (q.az - solInfo.inn.forside) * RAD, c = Math.cos(q.alt * RAD), r = sfaere * 1.03; nye.set('tid' + q.ms, { e, fri: true, x: -Math.sin(a) * c * r, y: Math.sin(q.alt * RAD) * r, z: Math.cos(a) * c * r }); }
    etiketter = nye; navnelag.replaceChildren(...[...nye.values()].map(q => q.e)); if (fokus && nye.has(fokus)) nye.get(fokus).e.focus({ preventScroll: true });
  }
  /* Står huset i veien for et navn ute? */
  function skjult(q, p) {
    const m = new Vector3(q.x + p.x, q.y + p.y + 0.3, q.z + p.z), d = m.clone().sub(kamera.position), L = d.length(); stråle.set(kamera.position, d.divideScalar(L)); stråle.far = L; const l = [];
    for (const g of [...B.etasjer, B.tak]) if (g && g.gruppe.visible) for (const x of g.gruppe.children) if (x.visible && ['vegg', 'tak'].includes(x.userData.navn)) l.push(x);
    const t = stråle.intersectObjects(l, false).length > 0; stråle.far = Infinity; return t;
  }
  /* Bredden og dybden av gulvet slik det ser ut fra kameraet, i meter. Dybden er uten det veggen foran skjuler. */
  const bredden = q => { const c = Math.abs(Math.cos(kam.az)), s = Math.abs(Math.sin(kam.az)), { b, d } = q.r.plan; return Math.min(b / Math.max(c, 0.01), d / Math.max(s, 0.01)); };
  function synligDybde(q) {
    const c = Math.abs(Math.cos(kam.az)), s = Math.abs(Math.sin(kam.az)), { b, d } = q.r.plan, dyp = Math.min(d / Math.max(c, 0.01), b / Math.max(s, 0.01)), p = husrot.position;
    const skraa = Math.min(1.25, Math.atan2(Math.hypot(kamera.position.x - q.x - p.x, kamera.position.z - q.z - p.z), kamera.position.y - q.y - loft(q.r) - p.y));
    return (dyp - q.r.h * Math.tan(skraa)) * Math.cos(skraa);
  }
  /* I sprengt visning på smal skjerm er det plass til navnene i én etasje: den som er valgt, ellers den nederste. */
  let fokusEtasje = null;
  const visNavnI = r => { if (!sprengt()) return true; const i = etasjeTil(r); if (fokusEtasje != null) return i === fokusEtasje; return bredde >= 640 || i === H.etasjer.findIndex(e => e.omriss.length); };
  function plasserNavn(px) {
    const aapen = aapenEtasje(), p = husrot.position, ruter = [], skjul = bev && bev.flyttes.length; navnelag.classList.toggle('borte', !!skjul);
    const l = [...etiketter.values()].sort((a, b) => (b.kort ? 1 : 0) - (a.kort ? 1 : 0) || (b.r && erValgt('rom', b.r.id) ? 1 : 0) - (a.r && erValgt('rom', a.r.id) ? 1 : 0) || (b.plass || 0) - (a.plass || 0));
    for (const q of l) {
      if (!q.b || q.liten !== liten) { if (q.r) { q.e.classList.add('trang'); q.tb = q.e.offsetWidth; q.th = q.e.offsetHeight; q.e.classList.remove('trang'); } q.b = q.e.offsetWidth; q.h = q.e.offsetHeight; q.liten = liten; q.trang = false; }
      /* Er det synlige gulvet for lite til navn og areal, vises bare navnet, på en lapp over veggene. */
      const synlig0 = q.r ? synligDybde(q) * px : 0, dl = q.r ? loft(q.r) : q.navn ? B.etasjer[q.i].y : q.m ? loft(q.m.rom) : 0, et = q.r ? H.etasjer[etasjeTil(q.r)] : null, trang = !!q.r && q.r.etasje !== UTE && !!aapen && !!et && (q.b > bredden(q) * px * 1.02 || synlig0 < q.h * 1.35); if (q.r && trang !== q.trang) { q.trang = trang; q.e.classList.toggle('trang', trang); }
      const qb = trang ? q.tb : q.b, qh = trang ? q.th : q.h;
      v3.set(q.x + (q.fri ? 0 : p.x), (trang ? et.gulv + et.H : q.y) + dl + (q.fri ? 0 : p.y), q.z + (q.fri ? 0 : p.z)).project(kamera);
      let x = (v3.x + 1) / 2 * bredde, y = (1 - v3.y) / 2 * hoyde, k = 1;
      if (q.kort) { x += (q.m.rad || 0) * storrelse; y += q.m.dy || 0; x = Math.max(q.b / 2 + 8, Math.min(bredde - q.b / 2 - 8, x)); y -= q.h / 2 + 26; if (y < q.h / 2 + 8) y += q.h + 52; }
      else if (q.navn) x = Math.max(q.b / 2 + 8, x - q.b / 2 - 8);
      else if (q.r && !trang) k = Math.max(0.74, Math.min(1, q.r.plan.b * px * 1.05 / q.b));
      const ned = q.ned && !trang && (!aapen || q.r.etasje === UTE || synlig0 > q.h + 60) ? Math.min(20, px * 0.3) : 0; y += ned;
      /* på lappen i et trangt rom står antallet i selve lappen */
      if (q.samling) { q.samling.alfa = trang ? 0 : 1; q.samling.treff = !trang; if (!trang) q.samling.dy += ned; }
      const b = qb * k / 2, h = qh * k / 2, r = [x - b, y - h, x + b, y + h]; let vis = v3.z < 1 && x > -b && x < bredde + b && y > -h && y < hoyde + h;
      if (vis && q.r && q.r.etasje === UTE) vis = !skjult(q, p); if (vis && q.r && !erValgt('rom', q.r.id)) vis = visNavnI(q.r);
      const fritt = f => !ruter.some(o => r[0] < o[2] - 2 && r[2] > o[0] + 2 && r[1] + f < o[3] - 2 && r[3] + f > o[1] + 2);
      if (vis && !q.kort) { const f = (trang ? [0, -qh * 0.6, qh * 0.6, -qh, qh] : [0]).find(fritt); vis = f != null; if (f) { y += f; r[1] += f; r[3] += f; } }
      if (vis) ruter.push(r); q.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${k.toFixed(3)})`; q.e.classList.toggle('skjult', !vis);
    }
  }
  function visMelding() {
    const l = [], i = aktiv();
    if (H.ramme && etasje != null && etasje !== UTE && (i < 0 || !H.etasjer[i].rom.length)) l.push(`Ingen rom i ${etasje.toLowerCase()} har mål ennå.`);
    if (kursId) {
      const k = (D.kurser || {})[kursId], alle = liste(D.punkter).filter(p => p.kursId === kursId), info = p => punktInfo.get('punkt:' + p.id), vist = alle.filter(info), her = vist.filter(p => etasjeVises(info(p).rom));
      const navn = k ? `${k.nr != null && String(k.nr).trim() ? 'Kurs ' + String(k.nr).trim() + ' ' : ''}${k.navn || ''}`.trim() || 'Kursen' : 'Kursen finnes ikke lenger';
      const d = !alle.length ? ['ingen punkter lagt inn'] : [antall(her.length, 'punkt', 'punkter') + (i >= 0 ? ' her' : ''), vist.length > her.length ? `${vist.length - her.length} i andre etasjer` : '', alle.length > vist.length ? `${alle.length - vist.length} uten plass i modellen` : ''].filter(Boolean);
      l.push(`${navn}: ${d.join(', ')}.`);
    }
    if (lag.sol && solInfo && H.ramme) {
      const { p, oppe, kjent, ms, inn } = solInfo;
      if (p.alt < -0.833) { const n = nesteOpp(ms, inn.lat, inn.lon); l.push(`Sola er nede kl. ${kl(ms)}.` + (n ? ` Den står opp ca. ${kl(n)}.` : '')); }
      else l.push(oppe ? `Kl. ${kl(ms)} står sola i ${himmelnavn(p.az)}, ${Math.max(0, Math.round(p.alt))}° opp.` : `Sola er bak en hindring i ${himmelnavn(p.az)}.`);
      if (!kjent) l.push('Retningen på huset mangler, så lyset er ikke riktig.');
    }
    const t = l.join(' '); if (melding.textContent !== t) melding.textContent = t; melding.hidden = !t;
  }
  function omModellen() {
    const uten = H.uplassert, borte = liste(D.punkter).filter(p => !punktInfo.has('punkt:' + p.id)), utenPos = merkeliste.filter(m => m.slag === 'punkt' && m.uplassert);
    tomt.hidden = !!H.ramme;
    if (!H.ramme) {
      const punkt = [], sol = innst((D.meta || {}).sol); punkt.push(H.antallRom ? 'bredde og dybde på rommene' : 'rom med bredde og dybde'); if (sol.forside == null) punkt.push('hvilken vei huset vender'); if (!((D.meta || {}).bygg || {}).tak) punkt.push('formen på taket');
      tomt.replaceChildren(lagEl('h2', '', 'Tomta er klar'), lagEl('p', '', (H.antallRom ? `${antall(H.antallRom, 'rom er lagt inn, men det', 'rom er lagt inn, men ingen')} har ikke mål ennå.`.replace('ingen har ikke', 'ingen har') : 'Ingen rom er lagt inn ennå.') + ' Huset bygger seg opp her, rom for rom, etter hvert som målene kommer.'), lagEl('p', 'svak', 'Mangler: ' + punkt.join(', ').replace(/, ([^,]*)$/, ' og $1') + '.'));
    }
    const l = []; if (uten.length) l.push(antall(uten.length, 'rom uten mål', 'rom uten mål')); if (H.anslag.length) l.push('noe er anslått'); if (!l.length && (borte.length || utenPos.length || H.utenVegg.length)) l.push('noe mangler plassering');
    om.hidden = !H.ramme || !l.length; if (om.hidden) return;
    const s = lagEl('summary', '', l.join(' · ').replace(/^./, c => c.toUpperCase())), inn = lagEl('div', 'h3d-om-inn');
    if (uten.length) { const u = lagEl('ul'); for (const r of uten) { const li = lagEl('li'), b = lagEl('button', '', r.navn); b.type = 'button'; b.addEventListener('click', () => { if (typeof onVelg === 'function') onVelg({ type: 'rom', id: r.id }); }); li.append(b, r.etasje && r.etasje !== 'Ikke plassert' ? ` ${r.etasje}` : ''); u.append(li); } inn.append(lagEl('h3', '', 'Vises ikke, mangler mål'), u); }
    const m = [...H.anslag]; if (utenPos.length) m.push(`${antall(utenPos.length, 'punkt', 'punkter')} står i riktig rom, men mangler nøyaktig plassering. De er samlet i ett merke med antallet i når du ser ned i etasjen.`); if (borte.length) m.push(`${antall(borte.length, 'punkt', 'punkter')} vises ikke, fordi rommet mangler mål eller ikke er satt.`); if (H.utenVegg.length) m.push(`${antall(H.utenVegg.length, 'dør eller vindu', 'dører eller vinduer')} passer ikke til noen vegg.`);
    if (m.length) { const u = lagEl('ul'); for (const t of m) u.append(lagEl('li', '', t)); inn.append(lagEl('h3', '', 'Om modellen'), u); } om.replaceChildren(s, inn);
  }

  /* ---------- valg ---------- */
  function brukervalg(v) { const lik = v && valgt && v.type === valgt.type && v.id === valgt.id; valgt = v && !lik ? v : null; if (valgt) flyTil(valgt); fargelegg(); if (typeof onVelg === 'function') onVelg(valgt ? { ...valgt } : null); }
  /* En klynge åpnes ved å gå nærmere. Ligger punktene så tett at det ikke hjelper, legges de i ring. */
  function aapneKlynge(k) {
    const p = husrot.position, l = k.medlemmer, vid = f => Math.max(...l.map(f)) - Math.min(...l.map(f)), v = Math.hypot(vid(m => m.x), vid(m => m.y + m.loft), vid(m => m.z)), dist = Math.min(kam.dist * 0.62, Math.max(9, v * 3.4 / Math.min(1, bredde / hoyde)));
    let tett = Infinity; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) tett = Math.min(tett, Math.hypot(l[i].x - l[j].x, (l[i].y - l[j].y) * 0.6, l[i].z - l[j].z));
    if (tett * piksler() * kam.dist / Math.max(dist, 9) < 26 && l.length <= 12) vifte = { l: new Map(l.map((m, i) => [m, i])), dist: Math.max(dist, 9) };
    rort = true; tilbake.hidden = false; gaTil({ ...kam, x: k.x + p.x, y: k.y + p.y, z: k.z + p.z, dist: Math.min(kam.dist, Math.max(dist, 9)) }, true);
  }
  let traff = null;
  /* Stedet i modellen under et punkt på skjermen: flata man ser, ellers bakken. */
  function punktUnder(x, y) {
    stråle.setFromCamera(new Vector2(x / bredde * 2 - 1, 1 - y / hoyde * 2), kamera); const q = stråle.intersectObjects([...B.etasjer, B.tak].filter(e => e && e.gruppe.visible).map(e => e.gruppe), true).find(h => h.object.material.colorWrite !== false), o = stråle.ray.origin, d = stråle.ray.direction, t = q ? q.distance : d.y < -0.02 ? -o.y / d.y : 0;
    if (!(t > 0)) return null; const g = T.ramme, p = husrot.position, k = (v, a, b) => Math.max(a, Math.min(b, v)); return { x: k(o.x + d.x * t, g.x0 + p.x, g.x1 + p.x), y: Math.max(0, o.y + d.y * t), z: k(o.z + d.z * t, g.y0 + p.z, g.y1 + p.z), dist: kam.dist };
  }
  /* Andre trykk av to går nærmere stedet det første traff. Valget fra det første trykket står. */
  function dobbel() { if (!traff) return; styring.stans(); rort = true; tilbake.hidden = false; gaTil({ ...kam, ...traff, dist: Math.max(6, Math.min(kam.dist, traff.dist) * 0.55) }, true); }
  function trykk(x, y, slag) {
    traff = null; if (!H.ramme) return; const r = slag === 'touch' ? 26 : 18; let best = null, bd = r;
    for (const m of [...merker.liste, ...merker.klynger]) if (m.treff && !m.iKlynge) {
      v3.set(m.x, m.y + (m.loft || 0), m.z).add(husrot.position).project(kamera); if (v3.z > 1) continue; const d = Math.hypot((v3.x + 1) / 2 * bredde + (m.rad || 0) * storrelse - x, (1 - v3.y) / 2 * hoyde + (m.dy || 0) - y);
      /* det som er tonet ned bak en vegg, må treffes midt på, ellers velges rommet */
      if (d < bd && (d < r * 0.45 || kursId || aapenEtasje() || !skjult({ x: m.x, y: m.y - 0.3 + (m.loft || 0), z: m.z }, husrot.position))) { bd = d; best = m; }
    }
    traff = punktUnder(x, y);
    if (best && best.slag === 'klynge') { aapneKlynge(best); return; }
    if (best) { const m = best.eneste || best; brukervalg(['sak', 'samling'].includes(m.slag) ? { type: 'rom', id: m.id } : { type: m.slag, id: m.id }); return; }
    if (vifte) { vifte = null; be(); }
    stråle.setFromCamera(new Vector2(x / bredde * 2 - 1, 1 - y / hoyde * 2), kamera);
    const o = stråle.ray.origin, d = stråle.ray.direction, p = husrot.position, aapen = aapenEtasje(), paaPlan = (rom, h) => { const t = (h + p.y - o.y) / d.y; if (t < 0) return null; const a = o.x + d.x * t - p.x, b = o.z + d.z * t - p.z; return rom.find(q => inni(q.form, a, b)); };
    let rom = null;
    if (sprengt()) for (let i = H.etasjer.length - 1; i >= 0 && !rom; i--) rom = paaPlan(H.etasjer[i].rom, H.etasjer[i].gulv + B.etasjer[i].y);
    else rom = aapen && paaPlan(aapen.rom, aapen.gulv);
    if (!rom && !sprengt()) {
      /* utenfra: finn flata som ble truffet, og rommet like innenfor */
      const synl = B.etasjer.filter(e => e.gruppe.visible).map(e => e.gruppe), tr = stråle.intersectObjects([...synl, ...(B.tak && B.tak.gruppe.visible ? [B.tak.gruppe] : [])], true).filter(q => q.object.material.colorWrite !== false)[0];
      const uteTreff = r0 => { const h = B.romflater.get(r0.id).y; return paaPlan([r0], h) && { r: r0, t: (h + p.y - o.y) / d.y }; }, uteTr = H.ute.filter(etasjeVises).map(uteTreff).filter(Boolean).sort((a, b) => a.t - b.t)[0], uteRom = uteTr && uteTr.r;
      if (tr && !(uteRom && uteTr.t < tr.distance + 0.05)) { const q = tr.point.clone().sub(p); if (tr.object.userData.navn !== 'tak') { const e = [...H.etasjer].reverse().find(q2 => q2.gulv - 0.3 <= q.y && q2.rom.length); if (e) { let n = null, nd = 1.2; for (const q3 of e.rom) { const a = inni(q3.form, q.x, q.z) ? 0 : naermest(q3.form, q.x, q.z).d; if (a < nd) { nd = a; n = q3; } } rom = n; } } }
      else rom = uteRom;
    }
    if (rom) brukervalg({ type: 'rom', id: rom.id }); else if (valgt) brukervalg(null);
  }

  /* ---------- styring og hendelser ---------- */
  const rorNaa = () => { if (bev && bev.til) bev.til = null; rort = true; tilbake.hidden = false; };
  const nullstill = () => { rort = false; tilbake.hidden = true; styring.stans(); gaTil(utsyn(), true); };
  const styring = lagStyring(flate, kam, { grense: () => { const r = T.ramme, p = husrot.position; return { min: 3, maks: sfaere * 9, x0: r.x0 + p.x, x1: r.x1 + p.x, z0: r.y0 + p.z, z1: r.y1 + p.z, y0: 0, y1: Math.max(1, H.topp + p.y) }; }, start: rorNaa, endret: be, trykk, dobbel, punkt: punktUnder, nullstill, avbryt: () => { if (valgt) brukervalg(null); }, rolig });
  const av = new AbortController(), sig = { signal: av.signal };
  tilbake.addEventListener('click', nullstill, sig);
  const merkUt = () => { rot.dataset.tema = erMork() ? 'mork' : 'lys'; rot.dataset.natt = U.natt ? '1' : ''; };
  const nyttTema = () => { const f = rot.dataset.tema; merkUt(); if (f === undefined || f === rot.dataset.tema) return; F = farger(); altNytt(false); };
  morkMq.addEventListener('change', nyttTema, sig);
  const temaVakt = new MutationObserver(nyttTema); temaVakt.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const vakt = new ResizeObserver(() => { const b = rot.clientWidth, h = rot.clientHeight; if (b === bredde && h === hoyde) return; bredde = b; hoyde = h; if (!b || !h) return; opplosning(); for (const q of etiketter.values()) q.b = 0; if (!rort) gaTil(utsyn(), false); be(); }); vakt.observe(rot);
  /* Telefonen kan ta tilbake skjermkortet når appen ligger i bakgrunnen. Vanligvis kommer det igjen av seg selv. Gjør det ikke det, sier vi fra. */
  let taptTid = 0;
  const sjekkTapt = () => { clearTimeout(taptTid); if (tapt && !stoppet && !document.hidden) taptTid = setTimeout(() => { if (tapt && !stoppet && !document.hidden && typeof onTapt === 'function') onTapt(); }, 2500); };
  flate.addEventListener('webglcontextlost', e => { e.preventDefault(); tapt = true; cancelAnimationFrame(raf); raf = 0; navnelag.classList.add('borte'); sjekkTapt(); }, sig);
  flate.addEventListener('webglcontextrestored', () => { tapt = false; clearTimeout(taptTid); forrigeTid = 0; R.shadowMap.needsUpdate = true; opplosning(); be(); }, sig);
  document.addEventListener('visibilitychange', sjekkTapt, sig);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && lag.sol) { lyssett(); visMelding(); } be(); }, sig);

  function altNytt(animer) { bygg(); if (etasje != null && etasje !== UTE && aktiv() < 0 && H.ramme && !H.etasjer.length) etasje = null; innhold(); lyssett(); gaTil(rort ? null : utsyn(), animer); fargelegg(); }
  function oppdater(ny) {
    if (stoppet) return; D = ny && typeof ny === 'object' ? ny : {};
    const m = D.meta || {}, n = JSON.stringify([liste(D.rom).map(r => [r.id, r.navn, r.etasje, r.del, r.plan]), m.bygg, D.apninger, D.uteplasser, m.sol && m.sol.forside, U.navn, U.lamper && liste(D.punkter).filter(p => p.type === 'Lys').map(p => p.romId)]);
    H = n === geoNokkel ? H : lesHus(D);
    if (n !== geoNokkel) { geoNokkel = n; if (valgt && valgt.type === 'rom' && !H.rom.some(r => r.id === valgt.id)) valgt = null; altNytt(false); }
    else { innhold(); lyssett(); fargelegg(); }
  }

  const api = {
    oppdater,
    settEtasje(navn) { if (stoppet) return; const ny = navn || null; if (ny === etasje) return; const f = aktiv(); etasje = ny; const i = aktiv(); lyssett();
      if (rort && f >= 0 && i >= 0) { const b = boks(); gaTil({ ...kam, y: (b.y0 + b.y1) / 2 }, true); } else { const u = utsyn(); if (rort) u.az = kam.az; gaTil(u, true); } fargelegg(); },
    settLag(l) { if (stoppet || !l) return; const f = { ...lag }; for (const k in lag) if (typeof l[k] === 'boolean') lag[k] = l[k]; lyssett(); if (f.spreng !== lag.spreng) { rort = false; fokusEtasje = null; tilbake.hidden = true; gaTil(utsyn(), true); } else if (f.tak !== lag.tak) gaTil(rort ? null : utsyn(), true); fargelegg(); },
    settKurs(id) { if (stoppet) return; const f = !!kursId; kursId = id || null; if (f !== !!kursId) lyssett(); fargelegg(); },
    /* fargen kursen har på punktene, eller null */
    kursfarge: id => kursfarger.get(id) || null,
    /* et av navnene i UTSEENDER */
    settUtseende(navn) { const u = UTSEENDER[navn] || UTSEENDER.naturtro; if (stoppet || u === U) return; U = u; F = farger(); merkUt(); oppdater(D); },
    /* { topp, bunn, kort }: skjermpunkter appen dekker med knapper over modellen, og med et kort nederst når noe er valgt */
    settKant(k) {
      if (stoppet || !k) return; const f = kant.topp + '|' + kant.bunn; for (const n in kant) if (tall(k[n])) kant[n] = Math.max(0, k[n]);
      rot.style.setProperty('--topp', kant.topp + 'px'); rot.style.setProperty('--bunn', kant.bunn + kant.kort + 'px'); if (f !== kant.topp + '|' + kant.bunn && !rort && !bev) gaTil(utsyn(), false);
    },
    velg(v) { if (stoppet) return; valgt = v && v.id && ['rom', 'punkt', 'nett'].includes(v.type) ? { type: v.type, id: v.id } : null;
      const r = valgt && (valgt.type === 'rom' ? H.rom.find(q => q.id === valgt.id) : (punktInfo.get(valgt.type + ':' + valgt.id) || {}).rom);
      if (r && !etasjeVises(r)) api.settEtasje(r.etasje === UTE ? null : r.etasje); else fargelegg(); if (r) flyTil(valgt); },
    stopp() {
      if (stoppet) return; stoppet = true; cancelAnimationFrame(raf); clearInterval(solTid); clearTimeout(finTid); clearTimeout(taptTid); styring.stopp(); av.abort(); temaVakt.disconnect(); vakt.disconnect();
      B.rydd.forEach(x => x.dispose()); T.rydd.forEach(x => x.dispose()); lamper.forEach(x => x.rydd.forEach(r => r.dispose())); tomListe(pyntRydd); tomListe(solRydd); merker.rydd(); sol.dispose(); himmel.dispose(); scene.clear(); R.dispose(); R.forceContextLoss(); rot.remove(); etiketter.clear(); D = {}; H = B = T = null;
    }
  };
  nyttTema(); oppdater(data);
  return api;
}
