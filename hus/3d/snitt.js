/* Snittet: huset skåret opp, så alle etasjene synes samtidig. Snittflata kan dras innover fra gavlen eller fra langsiden.
   Skjermkortet klipper bort det som er foran snittet. Baksiden av vegger og dekker males i snittfargen, så de ser massive ut.
   Det gir like mange tegnekall som huset ellers. */
import { Color, Vector3 } from './vendor/three.js';
/* Bare baksider man ser gjennom selve snittflata males. Ellers ville de lyst gjennom små gliper langs kantene. */
const HODE = 'uniform vec3 snittN;uniform float snittK;uniform float snittR[4];varying vec3 vSnitt;\n';
const TETT = 'if(!gl_FrontFacing){vec3 sr=vSnitt-cameraPosition;vec3 sq=cameraPosition-sr*((dot(snittN,cameraPosition)+snittK)/dot(snittN,sr));if(sq.x<snittR[0]||sq.x>snittR[1]||sq.z<snittR[2]||sq.z>snittR[3])discard;gl_FragColor=vec4(SNITTFARGE,1.);}';

/* Aksen som gir snitt fra gavlen: langs mønet, ellers langs den lengste veggen */
export const gavlakse = H => (H.tak && ['x', 'y'].includes(H.tak.mone) ? H.tak.mone : H.husramme && H.husramme.y1 - H.husramme.y0 > H.husramme.x1 - H.husramme.x0 ? 'y' : 'x');

/* Hvor linja gjennom planen går inne i et rom: det lengste stykket, eller null. akse 'x' er x = c, 'y' er y = c. */
export function stykke(form, akse, c) {
  const i = akse === 'x' ? 0 : 1, l = []; form.forEach((a, k) => { const b = form[(k + 1) % form.length]; if ((a[i] <= c) !== (b[i] <= c)) l.push(a[1 - i] + (b[1 - i] - a[1 - i]) * (c - a[i]) / (b[i] - a[i])); });
  l.sort((a, b) => a - b); let best = null; for (let k = 0; k + 1 < l.length; k += 2) if (!best || l[k + 1] - l[k] > best[1] - best[0]) best = [l[k], l[k + 1]]; return best;
}

/* Står snittet midt i en vegg på langs, dekker veggen hele rommet bak. Da flyttes det til like bak veggen. */
export function utenforVegg(etasjer, akse, c) {
  const i = akse === 'x' ? 0 : 1, l = []; for (const e of etasjer) for (const v of e.vegger || []) { const p = [v.a, v.b, v.ya, v.yb].map(q => q[i]); if (Math.abs(v.b[i] - v.a[i]) < 0.02 && Math.abs(v.b[1 - i] - v.a[1 - i]) > 0.4) l.push([Math.min(...p) - 0.02, Math.max(...p) + 0.02]); }
  for (let n = 0; n < 6; n++) { const h = l.find(q => c > q[0] && c < q[1]); if (!h) break; c = h[0]; } return c;
}

/* Klipper alt i husgruppa med planet. Materialene tas ikke med på nytt når de alt er klare. */
export function klipp(rot, plan, farge) {
  const c = new Color(farge).convertLinearToSRGB(), glsl = `vec3(${[c.r, c.g, c.b].map(v => v.toFixed(4)).join()})`, sett = new Set();
  rot.traverse(x => {
    for (const m of [].concat(x.material || [])) {
      if (sett.has(m)) continue; sett.add(m); if (m.clippingPlanes && m.clippingPlanes[0] === plan) continue; m.clippingPlanes = [plan]; m.clipShadows = true; m.needsUpdate = true;
      /* bare lukkede former i vanlige farger: ikke glass, streker, lys på gulvet eller tynne flater som alt er tosidige */
      if (!m.isMeshLambertMaterial || m.side === 2 || m.colorWrite === false || (m.transparent && m.opacity < 0.9) || m.alphaTest) continue;
      if (x.userData.tynn) { m.side = 2; continue; }
      m.side = 2; m.shadowSide = 1; const for_ = m.onBeforeCompile; m.onBeforeCompile = function (s, r) { for_.call(this, s, r); Object.assign(s.uniforms, plan.u); s.vertexShader = 'varying vec3 vSnitt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSnitt=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = HODE + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + TETT.replace('SNITTFARGE', glsl)); }; m.customProgramCacheKey = () => 'snitt' + glsl;
    }
  });
}
export function nyttPlan() { const normal = new Vector3(-1, 0, 0); return { normal, constant: 0, u: { snittN: { value: normal }, snittK: { value: 0 }, snittR: { value: [0, 0, 0, 0] } } }; }

/* Skyveren, og valget mellom gavl og langside */
export function snittbryter(endret) {
  const el = (navn, klasse, tekst) => { const e = document.createElement(navn); if (klasse) e.className = klasse; if (tekst) e.textContent = tekst; return e; };
  const felt = el('div', 'h3d-snitt'), skyver = el('input'), valg = [['gavl', 'Gavl'], ['side', 'Langside']].map(([v, t]) => { const b = el('button', '', t); b.type = 'button'; b.dataset.v = v; b.addEventListener('click', () => { tilstand.fra = v; tilstand.del = tilstand.deler[v]; vis(); endret(true); }); return b; });
  const tilstand = { fra: 'gavl', del: 0.3, deler: { gavl: 0.3, side: 0.35 } };
  Object.assign(skyver, { type: 'range', min: '0', max: '0.97', step: '0.005' }); skyver.setAttribute('aria-label', 'Hvor langt inn i huset snittet går');
  skyver.addEventListener('input', () => { tilstand.del = tilstand.deler[tilstand.fra] = Number(skyver.value); vis(); endret(false); });
  function vis() { skyver.value = tilstand.del; skyver.setAttribute('aria-valuetext', `${Math.round(tilstand.del * 100)} prosent inn`); for (const b of valg) b.setAttribute('aria-pressed', String(b.dataset.v === tilstand.fra)); }
  felt.setAttribute('role', 'group'); felt.setAttribute('aria-label', 'Snitt gjennom huset'); felt.append(...valg, skyver); felt.hidden = true; vis(); return { felt, tilstand, sett(d) { tilstand.del = tilstand.deler[tilstand.fra] = Math.max(0, Math.min(0.97, d)); vis(); endret(false); } };
}
