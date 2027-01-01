// Bokstaver som kan ha hver sin vekt og bredde. Omrissene kommer fra bokstaver.js.
const Skrift = (() => {
    const { em, vekt, bredde, stor, tegn } = BOKSTAVER;
    /* Omrissene er pakket av utkast/g/verktoy/pakk.mjs: hver verdi er avstanden fra det punktet før og de andre vektene og breddene tilsier */
    const pakkUt = ({ tegn, pakket: t }) => {
        let lengde = 0, i = 0;
        for (const c in tegn) lengde = Math.max(lengde, tegn[c][0] + 9 * (1 + 2 * tegn[c][2].length));
        const T = new Int16Array(lengde), neste = () => { const x = t.charCodeAt(i++) - 35; return x > 57 ? x - 1 : x; };
        for (const c in tegn) {
            const n = 1 + 2 * tegn[c][2].length;
            for (let m = 0, p = tegn[c][0]; m < 9; m++) for (let k = 0; k < n; k++, p++) {
                let v = neste(); if (v >= 84) { v = (v - 84) * 91 + neste(); v = v * 91 + neste() + 84; }
                const opp = m >= 3, ved = m % 3 > 0, q = p - 3 * n, r = p - n, s = p - 4 * n;
                let g = (opp ? T[q] : 0) + (ved ? T[r] : 0) - (opp && ved ? T[s] : 0);
                if (k > 2) g += T[p - 2] - (opp ? T[q - 2] : 0) - (ved ? T[r - 2] : 0) + (opp && ved ? T[s - 2] : 0);
                T[p] = g + (v & 1 ? -(v + 1) / 2 : v / 2);
            }
        }
        return T;
    };
    let T = pakkUt(BOKSTAVER);
    /** Legger til flere tegn, i samme format som bokstaver.js */
    const utvid = flere => {
        const nye = pakkUt(flere), n = T.length, alle = new Int16Array(n + nye.length);
        alle.set(T); alle.set(nye, n); T = alle;
        for (const c in flere.tegn) tegn[c] = [flere.tegn[c][0] + n, flere.tegn[c][1], flere.tegn[c][2]];
    };
    const B = bredde.length;
    const KL = (x, a, b) => x < a ? a : x > b ? b : x;

    // Hvilke fire mastere en vekt og bredde ligger mellom, og hvor mye av hver
    const v = { a: 0, b: 0, c: 0, d: 0, A: 0, B: 0, C: 0, D: 0 };
    const finn = (akse, x) => { let i = 0; while (i < akse.length - 2 && akse[i + 1] <= x) i++; return i; };
    const still = (info, w, b) => {
        w = KL(w, vekt[0], vekt[vekt.length - 1]); b = KL(b, bredde[0], bredde[B - 1]);
        const i = finn(vekt, w), j = finn(bredde, b), n = 1 + 2 * info[2].length;
        const p = (w - vekt[i]) / (vekt[i + 1] - vekt[i]), q = (b - bredde[j]) / (bredde[j + 1] - bredde[j]);
        v.a = info[0] + n * (i * B + j); v.b = v.a + n; v.c = v.a + n * B; v.d = v.c + n;
        v.A = (1 - p) * (1 - q); v.B = (1 - p) * q; v.C = p * (1 - q); v.D = p * q;
    };
    const les = k => T[v.a + k] * v.A + T[v.b + k] * v.B + T[v.c + k] * v.C + T[v.d + k] * v.D;

    // Knipningen er skriftens egen, i tusendels av skriftstørrelsen ved bredde 100
    const { knip, tett } = BOKSTAVER;

    const info = c => tegn[c] || tegn['-'];
    /* Sifre får like bred plass uansett hvilket siffer det er: plassen til det bredeste sifferet ved samme vekt og bredde.
       inn() gjør klart til å lese tegnet c, og sier hvor langt tegningen er flyttet inn for å stå midt i plassen sin. */
    const siffer = c => c.length === 1 && c >= '0' && c <= '9';
    const inn = (c, w, b) => {
        let m = 0;
        if (siffer(c)) for (let s = 0; s < 10; s++) { still(tegn[s], w, b); m = Math.max(m, les(0)); }
        still(info(c), w, b);
        return m ? (m - les(0)) / 2 : 0;
    };
    /** Hvor mye plass en bokstav tar, i em */
    const plass = (c, neste, w, b) => { const d = inn(c, w, b); return (les(0) + 2 * d) / em + (neste ? ((knip[c + neste] || 0) + tett) / 1000 * b / 100 : 0); };
    /** Ytterkantene av selve svarten, i em */
    const kanter = (c, w, b) => {
        const f = info(c), d = inn(c, w, b);
        let min = 1e9, maks = -1e9;
        for (let k = 0; k < f[2].length; k++) { const x = les(1 + 2 * k); if (x < min) min = x; if (x > maks) maks = x; }
        return [(min + d) / em, (maks + d) / em, (les(0) + 2 * d) / em];
    };

    /** Skriver omrisset som trekantvifter til ut (x, y), og gir tilbake ny lengde */
    const px = new Float32Array(400), py = new Float32Array(400);
    const tegnTil = (ut, n, c, w, b, x0, y0, str) => {
        const f = info(c), flagg = f[2], s = str / em;
        x0 += inn(c, w, b) * s;
        for (let k = 0; k < flagg.length; k++) { px[k] = x0 + les(1 + 2 * k) * s; py[k] = y0 - les(2 + 2 * k) * s; }
        const deler = str > 200 ? 9 : str > 90 ? 6 : 4;
        let start = 0;
        for (const slutt of f[1]) {
            const m = slutt - start + 1, paa = k => flagg[start + k % m] === '1';
            const X = k => px[start + k % m], Y = k => py[start + k % m];
            let s0 = 0; while (s0 < m && !paa(s0)) s0++;
            let ax, ay;
            if (s0 === m) { s0 = 0; ax = (X(0) + X(m - 1)) / 2; ay = (Y(0) + Y(m - 1)) / 2; s0 = -1; } else { ax = X(s0); ay = Y(s0); }
            const ox = ax, oy = ay;
            const linje = (bx, by) => { ut[n++] = ox; ut[n++] = oy; ut[n++] = ax; ut[n++] = ay; ut[n++] = bx; ut[n++] = by; ax = bx; ay = by; };
            for (let k = 1; k <= m; k++) {
                const i = s0 + k;
                if (paa(i)) { linje(X(i), Y(i)); continue; }
                const cx = X(i), cy = Y(i), til = paa(i + 1);
                const ex = til ? X(i + 1) : (cx + X(i + 1)) / 2, ey = til ? Y(i + 1) : (cy + Y(i + 1)) / 2;
                const fx = ax, fy = ay;
                for (let d = 1; d <= deler; d++) { const t = d / deler, r = 1 - t; linje(r * r * fx + 2 * r * t * cx + t * t * ex, r * r * fy + 2 * r * t * cy + t * t * ey); }
                if (til) k++;
            }
            start = slutt + 1;
        }
        return n;
    };

    /** Et ord på én linje. Når en bokstav brer seg, gir de andre plass, så linja alltid er like lang. */
    class Ord {
        constructor(tekst) {
            this.tegn = [...tekst];
            const n = this.n = this.tegn.length;
            this.g = new Float32Array(n);   // hvor sterkt hver bokstav kjenner pekeren
            this.f = new Float32Array(n);   // farten i den endringen
            this.w = new Float32Array(n);
            this.b = new Float32Array(n);
            this.x = new Float32Array(n);
            this.midt = new Float32Array(n);
            this.venstre = 0; this.lengde = 0;
        }
        maal(d) {
            let sum = 0;
            for (let i = 0; i < this.n; i++) sum += plass(this.tegn[i], this.tegn[i + 1], this.w[i], this.b[i] + d * this.gir[i]);
            const forst = kanter(this.tegn[0], this.w[0], this.b[0] + d * this.gir[0]);
            const sist = kanter(this.tegn[this.n - 1], this.w[this.n - 1], this.b[this.n - 1] + d * this.gir[this.n - 1]);
            this.venstre = forst[0];
            return sum - forst[0] - (sist[2] - sist[1]);
        }
        /** Finner bredden som får svarten til å fylle nøyaktig L em */
        fyll(L) {
            this.gir = this.gir || new Float32Array(this.n);
            for (let i = 0; i < this.n; i++) this.gir[i] = Math.max(.12, 1 - this.g[i]);
            // Regula falsi mellom to yttergrenser: finner alltid fram, også når noen bokstaver er strukket helt ut
            let a = -140, fa = this.maal(a) - L, b = 140, fb = this.maal(b) - L;
            if (fa >= 0) { // naboene er så smale de kan bli, så da må den brede gi seg også
                for (let i = 0; i < this.n; i++) { this.b[i] = KL(this.b[i] + a * this.gir[i], 25, 151); this.gir[i] = 1; }
                fa = this.maal(a) - L; b = 0; fb = this.maal(0) - L;
            }
            if (fa >= 0) b = a;
            else if (fb > 0) for (let k = 0; k < 12; k++) {
                const c = (a * fb - b * fa) / (fb - fa), fc = this.maal(c) - L;
                if (Math.abs(fc) < 2e-4) { b = c; break; }
                if (fc > 0) { b = c; fb = fc; fa /= 2; } else { a = c; fa = fc; fb /= 2; }
                if (k === 11) b = c;
            }
            this.lengde = this.maal(b);
            let x = -this.venstre;
            for (let i = 0; i < this.n; i++) {
                this.b[i] = KL(this.b[i] + b * this.gir[i], 25, 151);
                this.x[i] = x;
                const p = plass(this.tegn[i], this.tegn[i + 1], this.w[i], this.b[i]);
                this.midt[i] = x + p / 2;
                x += p;
            }
        }
        /** Bredden på ordet i em når alle bokstavene er like */
        naturlig(w, b) { this.gir = this.gir || new Float32Array(this.n); this.w.fill(w); this.b.fill(b); return this.maal(0); }
    }
    /** Hvor høyt over grunnlinja en bokstav går, og hvor langt under, i em */
    const rekker = c => { const f = info(c); still(f, BOKSTAVER.navn, 100); let a = 0, b = 0; for (let k = 0; k < f[2].length; k++) { const y = les(2 + 2 * k) / em; if (y > a) a = y; if (-y > b) b = -y; } return [a, b]; };
    const hoyde = c => { const f = info(c); still(f, BOKSTAVER.navn, 100); let m = 0; for (let k = 0; k < f[2].length; k++) m = Math.max(m, les(2 + 2 * k)); return m / em; };
    // Den tynneste vekten der stammen fortsatt er minst t em tykk
    const { stamme } = BOKSTAVER;
    const tynnest = t => {
        let i = 0; while (i < stamme.length - 2 && stamme[i + 1] < t) i++;
        return KL(vekt[i] + (t - stamme[i]) / (stamme[i + 1] - stamme[i]) * (vekt[i + 1] - vekt[i]), vekt[0], BOKSTAVER.navn);
    };
    return { Ord, tegnTil, utvid, rekker, har: c => c in tegn, tynnest, storHoyde: stor / em, over: hoyde('l') - stor / em, navn: BOKSTAVER.navn, tittel: BOKSTAVER.tittel, minst: vekt[0], mest: vekt[vekt.length - 1] };
})();
