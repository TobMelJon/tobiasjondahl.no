(() => {
    const rot = document.documentElement, lerret = document.getElementById('felt');
    const rolig = matchMedia('(prefers-reduced-motion: reduce)');
    const klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

    /* ---------- Innholdet, fra prosjekter.js ---------- */
    const meny = document.querySelector('#meny nav'), hjem = document.querySelector('.hjem'), merke = document.getElementById('merke');
    const el = (tag, klasse, tekst, href) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (tekst) e.textContent = tekst; if (href) e.href = href; return e; };
    const vises = PROSJEKTER.filter(p => !p.form || FORMER[p.form]);
    meny.replaceChildren(...PROSJEKTER.map(p => { const a = el('a', '', p.navn, p.lenke); a.dataset.navn = p.navn; return a; }));

    const gl = lerret.getContext('webgl2', { alpha: false, antialias: true, stencil: true, powerPreference: 'high-performance' });
    if (!gl) return; // da står siden som ren tekst

    document.getElementById('prosjekter').replaceChildren(...vises.map(p => {
        const del = el('section', 'prosjekt'), flate = el('div', 'flate'), tekst = el('div', 'tekst');
        const tittel = el('a', 'tittel', '', p.lenke); // selve ordet i lerretet kan også trykkes på
        tittel.tabIndex = -1; tittel.setAttribute('aria-hidden', 'true');
        tekst.append(el('p', '', p.setning), el('a', '', p.tekst || `Åpne ${p.navn}`, p.lenke));
        flate.append(el('h2', '', p.navn), tittel, tekst);
        del.append(flate);
        return del;
    }));
    rot.classList.add('levende');
    const deler = [...document.querySelectorAll('.prosjekt')].map((del, i) => ({ del, tekst: del.querySelector('.tekst'), tittel: del.querySelector('.tittel'), lenke: del.querySelector('.tekst a'), ord: new Skrift.Ord(vises[i].navn) }));
    const navn = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));

    /* ---------- WebGL ---------- */
    const program = (vs, fs) => {
        const p = gl.createProgram();
        for (const [t, k] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const s = gl.createShader(t);
            gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + k); gl.compileShader(s); gl.attachShader(p, s);
        }
        gl.linkProgram(p);
        return p;
    };
    const PAPIR = [247 / 255, 239 / 255, 216 / 255], BLEKK = [21 / 255, 18 / 255, 12 / 255];
    let traadP, fyllP, flateP, traadB, fyllB, traadV, fyllV, kantB, flate, bilde;
    const N = 128, M = innerWidth < 700 ? 72 : 104;
    const PER = 6; // tall per hjørne: x, y, avstand fra midten, halv tykkelse, styrke, foran
    const hjorner = new Float32Array(N * M * 2 * PER);
    const flater = new Float32Array(120000);

    const settOpp = () => {
        traadP = program(`
            layout(location=0) in vec4 a; layout(location=1) in vec2 b; uniform vec2 str; out vec4 f; out float x;
            void main(){ f=vec4(a.zw,b); x=a.x; gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,0,1); }`, `
            in vec4 f; in float x; uniform float front; out vec4 ut; // rødt: streken. grønt: den delen som ligger foran bokstavene
            void main(){ float d=clamp(f.y+.5-abs(f.x),0.,1.)*f.z*smoothstep(0.,60.,front-x); ut=vec4(d,d*f.w,0,0); }`);
        fyllP = program(`
            layout(location=0) in vec2 a; uniform vec2 str; out float x;
            void main(){ x=a.x; gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,0,1); }`, `
            in float x; uniform float front; out vec4 ut;
            void main(){ if(x>front) discard; ut=vec4(1); }`);
        flateP = program(`
            out vec2 u; void main(){ u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(u*2.-1.,0,1); }`, `
            in vec2 u; uniform sampler2D felt; uniform vec3 bunn, strek; uniform vec2 kanal; out vec4 ut;
            void main(){ ut=vec4(mix(bunn,strek,dot(texture(felt,u).rg,kanal)),1); }`);
        for (const p of [traadP, fyllP, flateP]) p.u = n => p['_' + n] === undefined ? p['_' + n] = gl.getUniformLocation(p, n) : p['_' + n];
        traadV = gl.createVertexArray(); gl.bindVertexArray(traadV);
        traadB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, traadB); gl.bufferData(gl.ARRAY_BUFFER, hjorner.byteLength, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, PER * 4, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, PER * 4, 16);
        const kant = new Uint16Array(N * (M - 1) * 6);
        for (let i = 0, n = 0; i < N; i++) for (let k = 0; k < M - 1; k++) { const a = (i * M + k) * 2; kant.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], n); n += 6; }
        kantB = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kantB); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, kant, gl.STATIC_DRAW);
        fyllV = gl.createVertexArray(); gl.bindVertexArray(fyllV);
        fyllB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fyllB); gl.bufferData(gl.ARRAY_BUFFER, flater.byteLength, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
        bilde = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, bilde);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        flate = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, flate);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bilde, 0);
        feltB = feltH = 0;
    };
    let feltB = 0, feltH = 0;
    settOpp();
    lerret.addEventListener('webglcontextlost', e => { e.preventDefault(); tapt = true; });
    lerret.addEventListener('webglcontextrestored', () => { settOpp(); tapt = false; vekk(); });
    let tapt = false;

    /* ---------- Mål ---------- */
    let W, H, tett, feltTett, smal, former, sted = {}, slutt = [], kvalitet = 1, menyPunkter;
    const VEKT = 520;
    // Den tynneste vekten som fortsatt gir en hel strek på denne skjermen
    const tynnest = str => 1 + Math.max(0, 1.35 / (str * tett) - .004) / .0002;
    const maal = () => {
        const nyW = rot.clientWidth, nyH = document.querySelector('.navn').offsetHeight;
        W = nyW; H = nyH; smal = W < H * .85;
        const hoyde = lerret.offsetHeight;
        tett = Math.min(devicePixelRatio || 1, 2);
        lerret.width = Math.round(W * tett); lerret.height = Math.round(hoyde * tett);
        maal.hoyde = hoyde;

        // Navnet: tre linjer som fyller bredden, så høye som skjermen tåler
        const marg = parseFloat(getComputedStyle(document.getElementById('meny')).paddingLeft);
        const topp = 66, luft = smal ? .115 : .1; // luft mellom linjene, i em
        const cap = Skrift.storHoyde;
        const plass = H - topp - marg * (smal ? 1.4 : 1);
        let str = plass / (3 * cap + 2 * luft + .02);
        const trangest = Math.max(...navn.map(o => o.naturlig(VEKT, smal ? 30 : 62)));
        str = Math.min(str, (W - 2 * marg) / trangest);
        // På svært brede skjermer strekker ikke bokstavene til. Da er linjene fortsatt like lange, men kortere enn skjermen.
        const L = Math.min((W - 2 * marg) / str, ...navn.map(o => o.naturlig(VEKT, 138)));
        sted.navn = { x: marg, str, L, y: [0, 1, 2].map(i => topp + str * (cap + i * (cap + luft)) + (smal ? 0 : 0)) };

        former = [FORMER.baand(N, M, W, H, smal), ...vises.map(p => (FORMER[p.form] || FORMER.baand)(N, M, W, H, smal))];

        // Titlene: på strekene når det er plass, under dem på mobil
        sted.titler = deler.map((d, i) => {
            const f = former[i + 1].rot || { x: W * .6, y: H * .8 };
            let t;
            if (smal) {
                const bredde = W - 2 * marg, h = Math.min(H * .115, 120);
                t = { x: marg, str: h / cap, bredde, y: f.y + 34 + h };
            } else {
                const bredde = Math.min(f.x - marg - H * .2, W * .47), h = Math.min(H * .15, bredde * .165);
                t = { x: marg, str: h / cap, bredde, y: f.y - (former[i + 1].rot ? 40 : 0) };
            }
            t.L = t.bredde / t.str;
            Object.assign(d.tittel.style, { left: t.x + 'px', top: t.y - t.str * .76 + 'px', width: t.bredde + 'px', height: t.str * .78 + 'px' });
            Object.assign(d.tekst.style, { left: t.x + 'px', top: (smal ? t.y + 26 : f.y + 40) + 'px', right: smal ? marg + 'px' : 'auto' });
            return t;
        });

        // Hvor i rullingen hver form står ferdig
        slutt = [0, ...deler.map(d => d.del.offsetTop + d.del.offsetHeight - H * 1.35)];
        const boks = meny.parentElement.getBoundingClientRect();
        menyPunkter = [[marg, 0], ...vises.map(p => { const r = [...meny.children][PROSJEKTER.indexOf(p)].getBoundingClientRect(); return [r.left - boks.left, r.width]; })];
    };

    /* ---------- Peker ---------- */
    const pek = { x: -1e4, y: -1e4, paa: 0, maal: 0, tx: 0, ty: 0, sist: -1e9 };
    const flytt = e => { if (pek.paa < .02 && !pek.maal) { pek.x = e.clientX; pek.y = e.clientY; } pek.tx = e.clientX; pek.ty = e.clientY; pek.maal = 1; pek.sist = performance.now(); vekk(); };
    addEventListener('pointermove', flytt, { passive: true });
    addEventListener('pointerdown', flytt, { passive: true });
    addEventListener('touchmove', e => flytt(e.touches[0]), { passive: true }); // pointermove stopper når siden ruller
    const slipp = () => { pek.maal = 0; };
    addEventListener('pointerup', e => e.pointerType !== 'mouse' && slipp()); addEventListener('touchend', slipp);
    rot.addEventListener('pointerleave', slipp);

    /* ---------- Tegning ---------- */
    const A = new Float32Array(N * M * FELT), Bf = new Float32Array(N * M * FELT);
    const av = new Float32Array(N * M * 4); // hvor langt pekeren har dyttet hvert punkt, og farten
    const X = new Float32Array(N * M), Y = new Float32Array(N * M);
    const tilfeldig = Float32Array.from({ length: N }, (_, i) => .5 + .3 * Math.sin(i * .11) + .2 * Math.sin(i * .043 + 2));
    const rekke = Float32Array.from({ length: M }, (_, k) => k / (M - 1));

    const jamn = x => x * x * x * (x * (x * 6 - 15) + 10);
    const punkter = (p, tid, dt, inn) => {
        const i0 = Math.min(former.length - 1, Math.floor(p)), t = p - i0;
        former[i0].gjor(A, tid, sidelengs);
        const to = t > 0 && i0 + 1 < former.length;
        if (to) former[i0 + 1].gjor(Bf, tid, sidelengs);
        const ETTER = .52, R = smal ? 95 : 165, R2 = 1 / (R * R), DYTT = (smal ? 34 : 62) * pek.paa;
        const k1 = 70, c1 = 10.5, midt = H * .52;
        for (let i = 0, n = 0, o = 0; i < N; i++) {
            const nole = tilfeldig[i] * .1;
            for (let k = 0; k < M; k++, n++, o += FELT) {
                let x = A[o], y = A[o + 1];
                if (to) {
                    // Roten går først, resten av tråden følger etter
                    const e = jamn(klem((t - (rekke[k] * .88 + nole) * ETTER) / (1 - ETTER)));
                    const buk = e * (1 - e) * 4;
                    x = bland(x, Bf[o], e) + buk * H * .05 * Math.sin(rekke[k] * 5 + i * .02 + 1);
                    y = bland(y, Bf[o + 1], e) - buk * H * .07 * Math.sin(rekke[k] * 6.3 + i * .013);
                    A[o + 2] = bland(A[o + 2], Bf[o + 2], e); A[o + 3] = bland(A[o + 3], Bf[o + 3], e); A[o + 4] = bland(A[o + 4], Bf[o + 4], e);
                }
                if (inn < 1) { // åpningen: én strek som åpner seg
                    const a = jamn(klem((inn * 1.75 - .5 - rekke[k] * .28)));
                    y = bland(midt, y, a); A[o + 4] = bland(.1, A[o + 4], a); A[o + 2] *= a;
                }
                // Pekeren
                const q = n * 4, dx = x - pek.x, dy = y - pek.y, d2 = (dx * dx + dy * dy) * R2;
                let mx = 0, my = 0;
                if (d2 < 5 && DYTT > .1) { const g = Math.exp(-d2) * DYTT / Math.sqrt(d2 * R * R + 900); mx = dx * g; my = dy * g; }
                if (dt) {
                    av[q + 2] += ((mx - av[q]) * k1 - av[q + 2] * c1) * dt; av[q + 3] += ((my - av[q + 1]) * k1 - av[q + 3] * c1) * dt;
                    av[q] += av[q + 2] * dt; av[q + 1] += av[q + 3] * dt;
                }
                X[n] = (x + av[q]) * feltTett; Y[n] = (y + av[q + 1]) * feltTett;
            }
        }
        // Fra punkter til streker med tykkelse
        for (let i = 0, n = 0, o = 0, h = 0; i < N; i++) for (let k = 0; k < M; k++, n++, o += FELT, h += 2 * PER) {
            const f = k ? n - 1 : n, e = k < M - 1 ? n + 1 : n;
            let nx = Y[f] - Y[e], ny = X[e] - X[f];
            const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
            let tyk = A[o + 3] * feltTett, st = A[o + 4];
            if (tyk < 1) { st *= tyk; tyk = 1; }
            const halv = tyk / 2, b = halv + 1, z = A[o + 2], fo = klem(z * 2.6) * .85;
            hjorner[h] = X[n] + nx * b; hjorner[h + 1] = Y[n] + ny * b; hjorner[h + 2] = b; hjorner[h + 3] = halv; hjorner[h + 4] = st; hjorner[h + 5] = fo;
            hjorner[h + 6] = X[n] - nx * b; hjorner[h + 7] = Y[n] - ny * b; hjorner[h + 8] = -b; hjorner[h + 9] = halv; hjorner[h + 10] = st; hjorner[h + 11] = fo;
        }
    };

    /** Et ord som kjenner pekeren. vekt(i) er vekten hver bokstav har fra før. */
    const settOrd = (ord, x, y, str, L, vekt, bredde, dt, tid, linje, kraft) => {
        const cap = Skrift.storHoyde * str, cy = y - cap / 2, R = Math.max(str * .62, 60);
        for (let i = 0; i < ord.n; i++) {
            const dx = (x + ord.midt[i] * str - pek.x) / R, dy = (cy - pek.y) / (R * .8);
            const bolge = .5 + .5 * Math.sin(tid * .8 - i * .75 - linje * 1.1);
            const m = Math.max(Math.exp(-(dx * dx + dy * dy)) * pek.paa, bolge * bolge * .2 * (1 - .6 * pek.paa)) * kraft;
            if (dt) { ord.f[i] += ((m - ord.g[i]) * 42 - ord.f[i] * 9.5) * dt; ord.g[i] += ord.f[i] * dt; }
            const g = ord.g[i];
            ord.w[i] = klem(vekt(i) + g * 280 * kraft, 1, 1000);
            ord.b[i] = bredde + g * 46;
        }
        ord.fyll(L);
    };

    const ramme = (tid, dt, p, rull, inn) => {
        feltTett = tett * kvalitet;
        punkter(p, tid, dt, inn);
        let nf = 0;
        const s = tett, sett = sted.navn, tynt = tynnest(sett.str);
        // Navnet følger rullingen ut og blir tynt som strekene på veien
        const ut = klem(rull / (H * .8));
        if (rull < H * 1.05) navn.forEach((ord, l) => {
            settOrd(ord, sett.x, sett.y[l] - rull, sett.str, sett.L, i => {
                const kom = jamn(klem(inn * 2.1 - .75 - i * .055 - l * .09));
                return tynt + (VEKT - tynt) * kom * (1 - jamn(klem(ut * 1.5 - (ord.n - i) * .045 - (2 - l) * .06)));
            }, 100, dt, tid, l, (1 - ut) * inn);
            for (let i = 0; i < ord.n; i++) nf = Skrift.tegnTil(flater, nf, ord.tegn[i], ord.w[i], ord.b[i], (sett.x + ord.x[i] * sett.str) * s, (sett.y[l] - rull) * s, sett.str * s);
        });
        // Titlene kommer langs streken fra venstre, tynne først
        deler.forEach((d, j) => {
            const t = sted.titler[j], inn2 = p - j;
            const vis = klem((inn2 - .5) / .45), av2 = klem((p - j - 1) / .4);
            d.tekst.style.setProperty('--vis', (klem((inn2 - .8) / .2) * (1 - av2)).toFixed(3));
            d.tittel.style.visibility = inn2 > .9 && av2 < .2 ? 'visible' : 'hidden';
            d.tekst.style.pointerEvents = inn2 > .85 && av2 < .4 ? '' : 'none';
            if (vis <= 0 || av2 >= 1) return;
            const n = d.ord.n, kom = i => 1 - Math.pow(1 - klem(vis * 1.6 - (n - 1 - i) / n * .6), 3);
            settOrd(d.ord, t.x, t.y, t.str, t.L, i => tynnest(t.str) + (640 - tynnest(t.str)) * jamn(klem(kom(i) * 1.5 - .5)), 90, dt, tid, 0, vis);
            for (let i = 0; i < n; i++) {
                const x = t.x + d.ord.x[i] * t.str - (1 - kom(i)) * (t.x + t.bredde + t.str);
                nf = Skrift.tegnTil(flater, nf, d.ord.tegn[i], d.ord.w[i], d.ord.b[i], x * s, t.y * s, t.str * s);
            }
        });

        const B2 = lerret.width, H2 = lerret.height, front = inn < 1 ? klem(inn * 2.4) * 1.1 : 1e4;
        // Trådene tegnes for seg, og kan ha lavere oppløsning enn skjermen når det går tregt
        const b = Math.round(B2 * kvalitet), h = Math.round(H2 * kvalitet);
        gl.bindTexture(gl.TEXTURE_2D, bilde);
        if (b !== feltB || h !== feltH) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, b, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); feltB = b; feltH = h; }
        gl.bindFramebuffer(gl.FRAMEBUFFER, flate); gl.viewport(0, 0, b, h);
        gl.disable(gl.STENCIL_TEST); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(traadP); gl.bindVertexArray(traadV); gl.bindBuffer(gl.ARRAY_BUFFER, traadB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hjorner);
        gl.uniform2f(traadP.u('str'), b, h); gl.uniform1f(traadP.u('front'), front * b + 60);
        gl.drawElements(gl.TRIANGLES, N * (M - 1) * 6, gl.UNSIGNED_SHORT, 0);

        // Så til skjermen, alltid i full oppløsning: papir med streker, og bokstavene oppå
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, B2, H2); gl.disable(gl.BLEND);
        gl.clearStencil(0); gl.stencilMask(255); gl.clear(gl.STENCIL_BUFFER_BIT);
        const dekk = (bunn, strek, r, g) => {
            gl.useProgram(flateP); gl.uniform3fv(flateP.u('bunn'), bunn); gl.uniform3fv(flateP.u('strek'), strek); gl.uniform2f(flateP.u('kanal'), r, g);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        dekk(PAPIR, BLEKK, 1, 0);
        if (!nf) return;
        gl.enable(gl.STENCIL_TEST);
        gl.useProgram(fyllP); gl.bindVertexArray(fyllV); gl.bindBuffer(gl.ARRAY_BUFFER, fyllB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, flater, 0, nf);
        gl.uniform2f(fyllP.u('str'), B2, H2); gl.uniform1f(fyllP.u('front'), front * B2 + 60);
        gl.colorMask(false, false, false, false); gl.stencilFunc(gl.ALWAYS, 0, 255);
        gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
        gl.drawArrays(gl.TRIANGLES, 0, nf / 2);
        gl.colorMask(true, true, true, true); gl.stencilFunc(gl.NOTEQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
        dekk(BLEKK, PAPIR, 0, 1); // trådene som ligger foran, står som lyse snitt i svarten
    };

    /* ---------- Menyen ---------- */
    const settMeny = p => {
        const i = Math.min(menyPunkter.length - 1, Math.floor(p)), e = jamn(klem((p - i - .35) / .6));
        const a = menyPunkter[i], b = menyPunkter[Math.min(menyPunkter.length - 1, i + 1)];
        // Streken strekker seg mot neste punkt før den slipper det forrige
        const v = bland(a[0], b[0], e * e), h = bland(a[0] + a[1], b[0] + b[1], 1 - (1 - e) * (1 - e));
        merke.style.transform = `translateX(${v.toFixed(1)}px) scaleX(${Math.max(0, h - v).toFixed(1)})`;
        vises.forEach((q, j) => { meny.children[PROSJEKTER.indexOf(q)].style.fontWeight = Math.round(400 + 300 * jamn(klem(1 - Math.abs(p - j - 1) * 2.2))); });
        const n = klem((p - .3) / .3);
        hjem.style.clipPath = `inset(0 ${((1 - jamn(n)) * 100).toFixed(1)}% 0 0)`;
        hjem.style.visibility = n > 0 ? '' : 'hidden';
    };

    /* ---------- Gangen ---------- */
    let mykt = scrollY, sidelengs = 0, forrige = 0, tid = 40, start = 0, gaar = false;
    const fremdrift = y => { let i = 0; while (i < slutt.length - 1 && y >= slutt[i + 1]) i++; return i >= slutt.length - 1 ? i : i + klem((y - slutt[i]) / (slutt[i + 1] - slutt[i])); };
    let foerste = scrollY < 40 && !rolig.matches;
    try { if (sessionStorage.sett) foerste = false; sessionStorage.sett = 1; } catch { /* privat modus */ }
    const APNING = 1900;

    /* Når det går tregt, tegnes trådene grovere mens noe rører seg. Når alt er i ro, tegnes ett skarpt bilde, og så hviler siden. */
    let nivaa = 1, foer = 0, tregt = 0, rammer = 0, laast = location.search.includes('skarp'), forsok = 0, iRo = false, sistLiv = 0;
    const paser = ms => {
        if (laast || ms > 250 || ++rammer < 12) return;
        tregt = tregt ? bland(tregt, ms, .08) : ms;
        if (rammer < 40) return;
        rammer = 0;
        if (foer && tregt > foer * .9) { nivaa = Math.min(1, nivaa / .7); laast = true; } // hjalp ikke, så da er det noe annet som bremser
        else if (tregt > 24 && nivaa > .4) { foer = tregt; nivaa *= .7; } else foer = 0;
        tregt = 0;
    };

    const slag = naa => {
        gaar = false;
        if (tapt || document.hidden) return;
        if (rolig.matches) { // stille bilder: hver form står ferdig, og bytter når man ruller forbi
            const p = Math.round(fremdrift(scrollY));
            pek.paa = 0; kvalitet = 1; ramme(40, 0, p, p ? H * 2 : 0, 1); settMeny(p);
            return;
        }
        const dt = Math.min(.034, (naa - forrige) / 1000 || .016);
        if (forrige) paser(naa - forrige);
        forrige = naa; tid += dt;
        if (!start) start = naa;
        const inn = foerste ? klem((naa - start) / APNING) : 1;
        if (inn >= 1) foerste = false;
        mykt += (scrollY - mykt) * (1 - Math.exp(-dt * 8.5));
        if (Math.abs(scrollY - mykt) < .05) mykt = scrollY;
        if (mykt !== scrollY || inn < 1) sistLiv = naa;
        if (nivaa < 1 && naa - Math.max(sistLiv, pek.sist) > 1100) {
            const p = fremdrift(mykt);
            kvalitet = 1; ramme(tid, dt, p, mykt, inn); settMeny(p);
            iRo = true; return;
        }
        kvalitet = nivaa;
        // Uten peker går det en svak bølge gjennom av seg selv
        if (!pek.maal && naa - pek.sist > 1400) { const a = tid * .33; pek.tx = W * (.5 + .42 * Math.sin(a)); pek.ty = H * (.5 + .3 * Math.sin(a * 1.62 + 1)); if (pek.paa < .02) { pek.x = pek.tx; pek.y = pek.ty; } }
        const styrke = pek.maal ? 1 : naa - pek.sist > 1400 ? .22 : 0, f = 1 - Math.exp(-dt * 9);
        pek.x += (pek.tx - pek.x) * f; pek.y += (pek.ty - pek.y) * f;
        pek.paa += (styrke * (inn >= 1 ? 1 : 0) - pek.paa) * (1 - Math.exp(-dt * (styrke > pek.paa ? 5 : 2.5)));
        sidelengs += ((pek.maal ? pek.x / W * 2 - 1 : 0) - sidelengs) * (1 - Math.exp(-dt * 2));
        const p = fremdrift(mykt);
        ramme(tid, dt, p, mykt, inn); settMeny(p);
        vekk();
    };
    const vekk = () => {
        if (gaar) return;
        if (iRo) { // etter en hvil prøves et trinn skarpere, i tilfelle det bare var noe forbigående
            iRo = false; forrige = 0; rammer = 0; tregt = 0; foer = 0; sistLiv = performance.now();
            if (!laast && forsok++ < 3) nivaa = nivaa / .7 > .95 ? 1 : nivaa / .7;
        }
        gaar = true;
        requestAnimationFrame(slag);
    };

    let bredde = 0;
    addEventListener('resize', () => { if (innerWidth === bredde && 'ontouchstart' in window && Math.abs(document.querySelector('.navn').offsetHeight - H) < 2) return; bredde = innerWidth; maal(); vekk(); });
    document.addEventListener('visibilitychange', () => { forrige = 0; vekk(); });
    addEventListener('scroll', vekk, { passive: true });
    rolig.addEventListener('change', vekk);
    // Med tastatur: rull til formen som hører til lenken
    deler.forEach((d, i) => d.lenke.addEventListener('focus', () => { if (d.lenke.matches(':focus-visible')) scrollTo({ top: slutt[i + 1] + 2, behavior: 'instant' }); }));
    hjem.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: rolig.matches ? 'auto' : 'smooth' }); });

    maal(); bredde = innerWidth;
    document.fonts.ready.then(() => { maal(); vekk(); });
    vekk();
})();
