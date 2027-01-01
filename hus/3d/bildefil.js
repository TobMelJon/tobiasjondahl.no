/* Lagrer visningen som et bilde: himmelen, tegningen og navnene som synes, men ingen knapper. */
import { tallBredde, tallTekst } from './tall.js';

/* Bakgrunnen er CSS. Her tolkes den og males på lerretet: én farge, linear-gradient ovenfra eller radial-gradient. */
const deler = s => { const ut = []; let n = 0, d = ''; for (const c of s) { if (c === '(') n++; if (c === ')') n--; if (c === ',' && !n) { ut.push(d.trim()); d = ''; } else d += c; } ut.push(d.trim()); return ut; };
function bakgrunn(c, stil, W, H) {
  const bilde = stil.backgroundImage, m = /^(linear|radial)-gradient\((.*)\)$/.exec(bilde || ''); c.fillStyle = stil.backgroundColor; c.fillRect(0, 0, W, H); if (!m) return;
  const l = deler(m[2]), stopp = l.filter(s => /^(rgb|#|color)/.test(s)), form = /([\d.]+)%\s+([\d.]+)%\s+at\s+([\d.]+)%\s+([\d.]+)%/.exec(l[0]); let g;
  c.save(); if (m[1] === 'radial' && form) { const [rx, ry, x, y] = form.slice(1).map(v => v / 100); c.translate(x * W, y * H); c.scale(rx * W, ry * H); g = c.createRadialGradient(0, 0, 0, 0, 0, 1); } else g = c.createLinearGradient(0, 0, 0, H);
  stopp.forEach((s, i) => { const p = /\)\s*([\d.]+)(%|px)?\s*$/.exec(s); g.addColorStop(p ? Math.min(1, p[1] / 100) : i / Math.max(1, stopp.length - 1), s.slice(0, s.lastIndexOf(')') + 1)); });
  c.fillStyle = g; if (m[1] === 'radial' && form) c.fillRect(-9, -9, 18, 18); else c.fillRect(0, 0, W, H); c.restore();
}
function rund(c, x, y, b, h, r) { r = Math.min(r, b / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + b, y, x + b, y + h, r); c.arcTo(x + b, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + b, y, r); c.closePath(); }
const tom = f => !f || f === 'transparent' || /, 0\)$/.test(f);

/* Navnene tegnes der de står på skjermen, med samme skrift og farge */
function navnene(c, lag, rot) {
  const o = rot.getBoundingClientRect(), natt = rot.dataset.natt === '1';
  for (const e of lag.children) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), a = Number(s.opacity); if (s.display === 'none' || s.visibility === 'hidden' || a < 0.1 || !r.width) continue;
    c.globalAlpha = a; if (!tom(s.backgroundColor)) { c.fillStyle = s.backgroundColor; rund(c, r.left - o.left, r.top - o.top, r.width, r.height, parseFloat(s.borderTopLeftRadius) || 0); c.fill(); if (parseFloat(s.borderLeftWidth) > 2) { c.fillStyle = s.borderLeftColor; c.fillRect(r.left - o.left, r.top - o.top + 3, parseFloat(s.borderLeftWidth), r.height - 6); } }
    const gang = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let t; (t = gang.nextNode());) {
      const p = getComputedStyle(t.parentElement); if (!t.data.trim() || p.display === 'none' || !parseFloat(p.fontSize)) continue;
      const u = document.createRange(); u.selectNodeContents(t); const q = u.getBoundingClientRect(); if (!q.width) continue;
      c.font = `${p.fontWeight} ${p.fontSize} ${p.fontFamily}`; c.textAlign = 'center'; c.textBaseline = 'middle'; const x = q.left + q.width / 2 - o.left, y = q.top + q.height / 2 - o.top, tekst = t.data.trim();
      const skygge = s.textShadow !== 'none'; if (skygge) { c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = natt ? 'rgba(10,16,32,.6)' : 'rgba(255,250,240,.7)'; }
      c.fillStyle = p.color; tallTekst(c, tekst, x, y, { strek: skygge, maks: q.width + 4 });
    }
  }
  c.globalAlpha = 1;
}
/* tegning: lerretet fra skjermkortet, tatt i samme øyeblikk som det ble tegnet. fot: en linje nederst, for eksempel at tallene er oppdiktet. */
export function settSammen(tegning, rot, lag, bredde, hoyde, fot) {
  const l = document.createElement('canvas'); l.width = tegning.width; l.height = tegning.height; const c = l.getContext('2d'); if (!c) return null;
  bakgrunn(c, getComputedStyle(rot), l.width, l.height); c.drawImage(tegning, 0, 0); c.scale(l.width / bredde, l.height / hoyde); navnene(c, lag, rot);
  if (fot) {
    c.font = `500 12.5px ${getComputedStyle(rot).fontFamily}`; c.textAlign = 'left'; c.textBaseline = 'middle'; const linjer = ['']; for (const o of fot.split(' ')) { const p = linjer[linjer.length - 1], n = p ? p + ' ' + o : o; if (p && tallBredde(c, n) > bredde - 44) linjer.push(o); else linjer[linjer.length - 1] = n; }
    const b = Math.max(...linjer.map(s => tallBredde(c, s))) + 20, h = linjer.length * 17 + 10; c.fillStyle = 'rgba(255,255,255,.88)'; rund(c, 12, hoyde - 12 - h, b, h, 6); c.fill(); c.fillStyle = '#1c2024'; linjer.forEach((s, i) => tallTekst(c, s, 22, hoyde - 12 - h + 14 + i * 17));
  }
  return l;
}
