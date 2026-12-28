(() => {
    const rot = document.documentElement, lerret = document.getElementById('felt');
    const rolig = matchMedia('(prefers-reduced-motion: reduce)');
    const klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

    /* ---------- Innholdet, fra prosjekter.js ---------- */
    const meny = document.querySelector('#meny nav'), hjem = document.querySelector('.hjem'), merke = document.getElementById('merke');
    const el = (tag, klasse, tekst, href) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (tekst) e.textContent = tekst; if (href) e.href = href; return e; };
    const vises = [...PROSJEKTER, SLUTT];
    meny.replaceChildren(...PROSJEKTER.map(p => { const a = el('a', '', p.navn, p.lenke); a.dataset.navn = p.navn; return a; }));

    const gl = lerret.getContext('webgl2', { alpha: false, antialias: true, stencil: true, powerPreference: 'high-performance' });
    if (!gl) return; // da står siden som ren tekst

    document.getElementById('prosjekter').replaceChildren(...vises.map(p => {
        const del = el('section', 'prosjekt'), flate = el('div', 'flate'), tekst = el('div', 'tekst');
        const tittel = el('a', 'tittel', '', p.lenke); // selve ordet i lerretet kan også trykkes på
        if (p === SLUTT) { tittel.setAttribute('aria-label', p.navn); tekst.classList.add('liten'); } else { tittel.tabIndex = -1; tittel.setAttribute('aria-hidden', 'true'); tekst.append(el('p', '', p.setning)); }
        tekst.append(el('a', '', p.tekst || `Åpne ${p.navn}`, p.gammel || p.lenke));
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
    let hinneP, hinneV, hinneB, hinneF, hinneT, forT, skumP, skumF, skumT, hinneAntall = 0, hinneStr = 0, delInn, inndeling;
    let traadP, fyllP, flateP, dybdeP, dybdeV, dybdeB, dybdeF, dybdeT, traadB, fyllB, traadV, fyllV, kantB, flate, bilde;
    const N = 128, M = innerWidth < 700 ? 72 : 104;
    const SKUM = 64; // skumringen er så myk at 64 x 64 punkter holder
    const PER = 8; // tall per hjørne: x, y, avstand fra midten, halv tykkelse, styrke, foran, dybde, hvor mye den kan skjules
    const hjorner = new Float32Array(N * M * 2 * PER);
    const flater = new Float32Array(120000);

    /* Perlemor. Fargen er et tall t som går rundt i skalaen til en tynn hinne: is, mint, lys gul, gul, oransje, rosa, lilla og is igjen.
       I skyen ligger den i flak på tvers av trådene, varm i kjernen og kald i kantene og mot høyre. I de andre formene er trådene mørke, og lyset treffer dem i flak som glir sakte over, kalde i kanten og varme i midten.
       Den skifter langsomt med tiden, og pekeren virker som en ny vinkel mot lyset der den går. */
    const FARGE = `
        uniform float tid, sky; uniform vec2 str; uniform vec4 lys; // lys: pekeren x, y, hvor sterk den er, og skjermens høyde/bredde
        float trinn(float x){ float f=fract(x); return floor(x)+smoothstep(.2,.8,f); }
        vec2 tone(vec2 p, vec3 s){ // fargen, og hvor mye av den som synes
            vec2 q=p/str; float k=1.-abs(s.y*2.-1.);
            float flak=sin(s.x*9.+s.z*2.1+s.y*2.2-tid*.11)*.5+sin(s.x*21.-s.z*3.7-s.y*3.4+tid*.17)*.32+sin(s.x*4.3+s.z+tid*.07)*.5;
            float a=.3+.36*sqrt(k)+.15*trinn(flak*1.6)-.34*smoothstep(.55,1.,s.x+.12*sin(s.y*5.+s.z+tid*.13));
            vec2 d=(q-lys.xy)*vec2(1.,lys.w)*4.2;
            float l=lys.z*exp(-dot(d,d)), g=.5+.34*sin(q.x*8.+q.y*5.-tid*.16)+.26*sin(q.x*5.-q.y*11.+tid*.11+1.)+l*.7;
            return vec2(mix(1.02-.5*smoothstep(.3,1.05,g),a+l*.3,sky),mix(smoothstep(.3,.8,g),1.,sky));
        }`, SKALA = `
        vec3 perle(float t){
            const vec3 F[7]=vec3[7](vec3(.56,.82,.97),vec3(.58,.95,.82),vec3(1.,.97,.66),vec3(1.,.83,.34),vec3(1.,.66,.40),vec3(1.,.54,.64),vec3(.82,.64,.95));
            t=fract(t)*7.; int i=int(t); return mix(F[i],F[(i+1)%7],smoothstep(0.,1.,t-float(i)));
        }`;
    const settOpp = () => {
        traadP = program(FARGE + `
            layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec3 s; out vec4 f; out vec3 g; out vec2 t;
            void main(){ f=vec4(a.zw,b.xy); g=vec3(a.x,b.zw); t=tone(a.xy,s); gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,0,1); }`, SKALA + `
            in vec4 f; in vec3 g; in vec2 t; uniform float front, glod, sky; uniform vec2 str; uniform vec3 blekk; uniform sampler2D dybde;
            layout(location=0) out vec4 ut; layout(location=1) out vec4 fore; // streken på papiret, og den delen som ligger foran bokstavene
            void main(){ float d=clamp(f.y+.5-abs(f.x),0.,1.)*f.z*smoothstep(0.,60.,front-g.x);
                if(g.z>0.) d*=1.-g.z*smoothstep(.004,.011,g.y-texture(dybde,gl_FragCoord.xy/str).r); // bak en flate
                vec3 c=perle(t.x); ut=vec4(mix(blekk,mix(c*c*vec3(.86,.8,.84),c*vec3(.58,.42,.5)+vec3(.2,.06,.2),sky),glod*t.y)*d,d); d*=f.w; fore=vec4(c*d,d); }`);
        // Hinnen mellom trådene: tett og skarp nederst i hvert slør, og tynnere oppover
        hinneP = program(FARGE + `
            layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec3 s; out float t, d;
            void main(){ t=tone(a.xy,s).x; d=smoothstep(0.,.45,b.x)*mix(.3,1.,s.y*s.y); gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,0,1); }`, SKALA + `
            in float t, d; uniform float glod; out vec4 ut; void main(){ float a=d*glod; ut=vec4(perle(t)*a,a); }`);
        dybdeP = program(`
            layout(location=0) in vec3 a; uniform vec2 str; void main(){ gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,a.z*2.-1.,1); }`, `
            void main(){ gl_FragDepth=gl_FragCoord.z+2.*fwidth(gl_FragCoord.z); }`); // litt bakover, så flatene ikke skjuler sine egne kanter
        fyllP = program(`
            layout(location=0) in vec2 a; uniform vec2 str; out float x;
            void main(){ x=a.x; gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,0,1); }`, `
            in float x; uniform float front; out vec4 ut;
            void main(){ if(x>front) discard; ut=vec4(1); }`);
        flateP = program(`
            out vec2 u; void main(){ u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(u*2.-1.,0,1); }`, `
            in vec2 u; uniform sampler2D felt, hinne, skum; uniform vec3 bunn; uniform float sky; out vec4 ut;
            void main(){ vec3 c=bunn;
                if(sky>0.){ vec4 h=texture(hinne,u); c=mix(c,vec3(.47,.40,.46),texture(skum,u).r*.42*sky); c=h.rgb+c*(1.-h.a); } // bak skyen skumrer det litt
                vec4 f=texture(felt,u); ut=vec4(f.rgb+c*(1.-f.a),1); }`);
        skumP = program(`
            out vec2 u; void main(){ u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(u*2.-1.,0,1); }`, `
            in vec2 u; uniform sampler2D hinne; uniform float hoyde; out vec4 ut; // en myk skygge av hinnen
            void main(){ float s=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++) s+=textureLod(hinne,u+vec2(x,float(y)*hoyde)*.018,4.).a*(3.-abs(float(x)))*(3.-abs(float(y)));
                ut=vec4(s/81.); }`);
        for (const p of [traadP, fyllP, flateP, dybdeP, hinneP, skumP]) p.u = n => p['_' + n] === undefined ? p['_' + n] = gl.getUniformLocation(p, n) : p['_' + n];
        traadV = gl.createVertexArray(); gl.bindVertexArray(traadV);
        traadB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, traadB); gl.bufferData(gl.ARRAY_BUFFER, hjorner.byteLength, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, PER * 4, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PER * 4, 16);
        const kant = new Uint16Array(N * (M - 1) * 6);
        for (let i = 0, n = 0; i < N; i++) for (let k = 0; k < M - 1; k++) { const a = (i * M + k) * 2; kant.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], n); n += 6; }
        kantB = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kantB); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, kant, gl.STATIC_DRAW);
        const stedB = gl.createBuffer(), knytt = () => { gl.bindBuffer(gl.ARRAY_BUFFER, stedB); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0); };
        knytt();
        hinneV = gl.createVertexArray(); gl.bindVertexArray(hinneV); gl.bindBuffer(gl.ARRAY_BUFFER, traadB);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, PER * 4, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PER * 4, 16); knytt();
        hinneB = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hinneB);
        // Hvor på skyen hvert hjørne hører til: langs tråden, på tvers av sløret, og hvilket slør. Slørene er delt inn på en annen måte på telefon.
        delInn = slor => {
            const sted = new Float32Array(N * M * 6), hinne = [];
            slor.forEach(([fra, til], j) => { for (let i = fra; i < til; i++) for (let k = 0; k < M; k++) {
                const a = i * M + k; sted.set([k / (M - 1), (i - fra) / (til - fra - 1), j, k / (M - 1), (i - fra) / (til - fra - 1), j], a * 6);
                if (i < til - 1 && k < M - 1) hinne.push(a * 2, a * 2 + 2, (a + M) * 2, a * 2 + 2, (a + M) * 2 + 2, (a + M) * 2);
            } });
            gl.bindBuffer(gl.ARRAY_BUFFER, stedB); gl.bufferData(gl.ARRAY_BUFFER, sted, gl.STATIC_DRAW);
            gl.bindVertexArray(hinneV); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(hinne), gl.STATIC_DRAW); hinneAntall = hinne.length;
        };
        inndeling = null;
        fyllV = gl.createVertexArray(); gl.bindVertexArray(fyllV);
        fyllB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fyllB); gl.bufferData(gl.ARRAY_BUFFER, flater.byteLength, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        bilde = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, bilde);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        flate = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, flate);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bilde, 0);
        const tekstur = min => {
            const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
            for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
            return t;
        };
        forT = tekstur(gl.LINEAR); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, forT, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        hinneT = tekstur(gl.LINEAR_MIPMAP_LINEAR); hinneF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, hinneF);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hinneT, 0); hinneStr = 0;
        skumT = tekstur(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, SKUM, SKUM, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        skumF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, skumF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skumT, 0);
        // Dybden til flatene som skjuler streker
        dybdeV = gl.createVertexArray(); gl.bindVertexArray(dybdeV);
        dybdeB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dybdeB); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        dybdeT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, dybdeT);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        dybdeF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, dybdeF);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dybdeT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
        gl.useProgram(traadP); gl.uniform1i(traadP.u('dybde'), 1); gl.uniform3fv(traadP.u('blekk'), BLEKK);
        gl.useProgram(flateP); gl.uniform1i(flateP.u('hinne'), 2); gl.uniform1i(flateP.u('skum'), 3); gl.useProgram(skumP); gl.uniform1i(skumP.u('hinne'), 2);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, skumT); gl.activeTexture(gl.TEXTURE0);
        feltB = feltH = 0;
    };
    let feltB = 0, feltH = 0;
    settOpp();
    lerret.addEventListener('webglcontextlost', e => { e.preventDefault(); tapt = true; });
    lerret.addEventListener('webglcontextrestored', () => { settOpp(); tapt = false; vekk(); });
    let tapt = false;

    /* ---------- Mål ---------- */
    let W, H, tett, feltTett, smal, former, sted = {}, slutt = [], kvalitet = 1, menyPunkter;
    const VEKT = Skrift.navn, TUNG = Skrift.tittel;
    // Den tynneste vekten som fortsatt gir en hel strek på denne skjermen
    const tynnest = str => Skrift.tynnest(1.35 / (str * tett));
    const maal = () => {
        const linje = meny.parentElement;
        linje.classList.remove('trang');
        linje.classList.toggle('trang', hjem.offsetWidth + 24 > meny.getBoundingClientRect().left - hjem.offsetLeft || meny.scrollWidth > meny.clientWidth + 1);
        const nyW = rot.clientWidth, nyH = document.querySelector('.navn').offsetHeight;
        W = nyW; H = nyH; smal = W < H * .85;
        const hoyde = lerret.offsetHeight;
        tett = Math.min(devicePixelRatio || 1, 2);
        lerret.width = Math.round(W * tett); lerret.height = Math.round(hoyde * tett);
        maal.hoyde = hoyde;

        // Navnet: tre linjer som fyller bredden, så høye som skjermen tåler
        const marg = parseFloat(getComputedStyle(document.getElementById('meny')).paddingLeft);
        const cap = Skrift.storHoyde, over = Skrift.over, luft = (smal ? .075 : .055) + over; // luft mellom linjene, i em. over er det l og b stikker opp over de store bokstavene
        const plass = H - 58 - marg * (smal ? 1.4 : 1);
        let str = plass / (3 * cap + 2 * luft + over + .02);
        const trangest = Math.max(...navn.map(o => o.naturlig(VEKT, smal ? 30 : 62)));
        str = Math.min(str, (W - 2 * marg) / trangest);
        // På svært brede skjermer strekker ikke bokstavene til. Da er linjene fortsatt like lange, men kortere enn skjermen.
        const L = Math.min((W - 2 * marg) / str, ...navn.map(o => o.naturlig(VEKT, 138)));
        const topp = 58 + over * str;
        sted.navn = { x: marg, str, L, y: [0, 1, 2].map(i => topp + str * (cap + i * (cap + luft))) };

        const bunn = sted.navn.y[2];
        former = [FORMER.baand(N, M, W, H, smal, smal ? bunn + (H - bunn) * .4 : H * .56), ...vises.map(p => (FORMER[p.form] || FORMER.enkel)(N, M, W, H, smal, p.navn))];

        // Titlene: på strekene når det er plass, under dem på mobil
        sted.titler = deler.map((d, i) => {
            const f = former[i + 1].rot || { x: W * .6, y: H * .8 };
            let t;
            if (f.stor) { // like bred som navnet øverst, og står på streken
                const h = Math.min((W - 2 * marg) / d.ord.naturlig(VEKT, smal ? 45 : 110) * cap, f.y - 120, H * .5), bredde = Math.min(W - 2 * marg, d.ord.naturlig(VEKT, 138) * h / cap);
                t = { x: marg, str: h / cap, bredde, y: f.y - (smal ? 24 : 40) };
            } else if (smal) {
                const h = Math.min(H * .115, 120, (W - 2 * marg) / d.ord.naturlig(TUNG, 32) * cap), bredde = Math.min(W - 2 * marg, d.ord.naturlig(TUNG, 125) * h / cap);
                t = { x: marg, str: h / cap, bredde, y: f.y + 34 + h + (f.under || 0) };
            } else {
                const plass = Math.min(f.venstre ? f.venstre - marg - 24 : f.x - marg - H * .2, W * .47), em = d.ord.naturlig(TUNG, 112);
                const h = Math.min(H * .15, plass / em * cap), bredde = em * h / cap;
                t = { x: marg, str: h / cap, bredde, y: f.y - (former[i + 1].rot ? 40 : 0) };
            }
            t.L = t.bredde / t.str;
            Object.assign(d.tittel.style, { left: t.x + 'px', top: t.y - t.str * .76 + 'px', width: t.bredde + 'px', height: t.str * .78 + 'px' });
            Object.assign(d.tekst.style, { left: t.x + 'px', top: (smal && !f.stor ? t.y + 26 : f.y + (smal ? 28 : 40)) + 'px', right: smal ? marg + 'px' : 'auto' });
            return t;
        });

        // Hvor i rullingen hver form står ferdig
        slutt = [0, ...deler.map(d => d.del.offsetTop + d.del.offsetHeight - H * 1.35)];
        const boks = meny.parentElement.getBoundingClientRect();
        menyPunkter = [[marg, 0], ...[...meny.children].map(a => { const r = a.getBoundingClientRect(); return [r.left - boks.left + meny.scrollLeft, r.width]; }), [W - marg, 0]];
        maal.meny = meny.scrollWidth - meny.clientWidth;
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
    const skjul = new Float32Array(N * M), dyp = new Float32Array(N * M);
    let romlig = null, snor = null, hvile = 0; // hvile går mot 1 når alt skal falle til ro
    const X = new Float32Array(N * M), Y = new Float32Array(N * M);
    const tilfeldig = Float32Array.from({ length: N }, (_, i) => .5 + .3 * Math.sin(i * .11) + .2 * Math.sin(i * .043 + 2));
    const rekke = Float32Array.from({ length: M }, (_, k) => k / (M - 1));

    const jamn = x => x * x * x * (x * (x * 6 - 15) + 10);
    /* Snorene: først synker den gamle formen tilbake langs seg selv, ned i streken den vokste opp av. Så løper hver tråd langs bakken
       til sin plass og tegner sin del av den nye formen.
       Veien er bakken (M punkter), svingen inn (STILK punkter) og den nye formen (M punkter), og tråden er alltid M punkter av den. */
    const Sn = new Float32Array(N * M * FELT), STILK = Math.round(M * .22), LOP = .24, tatt = new Float32Array(M * FELT);
    const synk = (t, bunn) => {
        const s0 = klem(t / .32);
        for (let i = 0; i < N; i++) {
            const a0 = i * M * FELT, s = jamn(klem(s0 * 1.35 - .35 * (1 - i / N)));
            let b = 0; // så langt ligger tråden allerede på bakken
            while (b < M - 1 && A[a0 + b * FELT + 1] > bunn - 26) b++;
            for (let c = 0; c < M * FELT; c++) tatt[c] = A[a0 + c];
            for (let k = 0, o = a0; k < M; k++, o += FELT) {
                const j = k * (1 - s * (1 - b / (M - 1))), h = Math.min(M - 2, Math.floor(j)), r = j - h, q = h * FELT;
                for (let c = 0; c < FELT; c++) A[o + c] = tatt[q + c] + (tatt[q + FELT + c] - tatt[q + c]) * r;
                const over = bunn - A[o + 1]; // grenene siger mens de trekkes ned
                if (over > 0) A[o + 1] += over * .3 * s;
            }
        }
    };
    const snorer = (t, fra, mot) => {
        synk(t, fra.rot ? fra.rot.y : H * 2);
        for (let i = 0; i < N; i++) {
            const tur = mot.tur[i];
            if (tur < 0) continue;
            const a0 = i * M * FELT, a = a0 + (M - 1) * FELT, x3 = Bf[a0], y3 = Bf[a0 + 1];
            const ende = x3 - H * .2, e = jamn(klem((t - .1 - .06 * (1 - i / N)) / .19)), y0 = mot.rot.y + (i / N - .5) * 5;
            for (let k = 0, o = a0; k < M; k++, o += FELT) { // langs bakken, tett i tett
                A[o] += (bland(-W * .1, ende, k / (M - 1)) - A[o]) * e; A[o + 1] += (y0 - A[o + 1]) * e;
                A[o + 2] *= 1 - e; A[o + 3] += (1 - A[o + 3]) * e; A[o + 4] += (.7 - A[o + 4]) * e;
            }
            const s = klem((t - .21 - tur * .07) / LOP), skyv = (s * s * (3 - 2 * s) * .6 + s * .4) * (M - 1 + STILK), x0 = A[a], xm = (x0 + x3) / 2;
            for (let k = 0, o = a0, n = i * M; k < M; k++, o += FELT, n++) {
                let j = k + skyv;
                if (j <= M - 1) { // fortsatt i den gamle formen
                    const h = Math.min(M - 2, Math.floor(j)), r = j - h, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = A[q + c] + (A[q + FELT + c] - A[q + c]) * r;
                    skjul[n] = klem(t * 6 - 2.4); dyp[n] = mot.midt; continue;
                } else if (j < M - 1 + STILK) {
                    const r = (j - M + 1) / STILK, m = 1 - r, b0 = m * m * m, b1 = 3 * m * m * r, b2 = 3 * m * r * r, b3 = r * r * r;
                    Sn[o] = b0 * x0 + (b1 + b2) * xm + b3 * x3; Sn[o + 1] = A[a + 1] + (y3 - A[a + 1]) * (1.5 * b1 + 1.5 * b2 + 3 * b3) / 3;
                    for (let c = 2; c < FELT; c++) Sn[o + c] = A[a + c] + (Bf[a0 + c] - A[a + c]) * r;
                    skjul[n] = klem(t * 6 - 2.4); dyp[n] = bland(mot.midt, mot.dybde[i * M], r); continue;
                } else {          // inne i den nye: punktene står på hjørnene, bare tuppen beveger seg
                    j -= M - 1 + STILK;
                    const h = Math.min(M - 1, Math.floor(j + 1e-4)), r = k === M - 1 && h < M - 1 ? j - h : 0, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = r ? Bf[q + c] + (Bf[q + FELT + c] - Bf[q + c]) * r : Bf[q + c];
                    skjul[n] = 1; dyp[n] = r ? mot.dybde[i * M + h] + (mot.dybde[i * M + h + 1] - mot.dybde[i * M + h]) * r : mot.dybde[i * M + h];
                    continue;
                }
            }
        }
    };

    /* Den andre veien: når formen ligger flatt, trekkes trådene ut av den, løper mot venstre langs bakken og kommer inn igjen som den neste formen. */
    const DRAG = Math.round(M * .7);
    const losne = (t, fra, mot) => {
        for (let i = 0; i < N; i++) {
            if (fra.tur[i] < 0) continue;
            const s = klem((t - .02 - fra.tur[i] * .1 - .32) / .54), skyv = s * s * (1.5 - .5 * s) * (M - 1 + DRAG);
            const a0 = i * M * FELT, a = a0 + (M - 1) * FELT, x0 = A[a], y0 = A[a + 1], y3 = mot.rot.y, x3 = -W * .15, x1 = bland(x0, x3, .33), x2 = bland(x0, x3, .6);
            for (let k = 0, o = a0, n = i * M; k < M; k++, o += FELT, n++) {
                let j = k + skyv;
                if (j <= M - 1) { // punktene står på hjørnene, bare enden beveger seg
                    const h = Math.min(M - 1, Math.floor(j + 1e-4)), r = !k && h < M - 1 ? j - h : 0, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = r ? A[q + c] + (A[q + FELT + c] - A[q + c]) * r : A[q + c];
                    skjul[n] = 1; dyp[n] = fra.dybde[i * M + h];
                } else if (j < M - 1 + DRAG) {
                    const r = (j - M + 1) / DRAG, m = 1 - r, b0 = m * m * m, b1 = 3 * m * m * r, b2 = 3 * m * r * r, b3 = r * r * r;
                    Sn[o] = b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3; Sn[o + 1] = b0 * y0 + b1 * bland(y0, y3, .7) + (b2 + b3) * y3;
                    for (let c = 2; c < FELT; c++) Sn[o + c] = A[a + c];
                    skjul[n] = klem(1 - r * 12); dyp[n] = fra.dybde[i * M + M - 1];
                } else {
                    j -= M - 1 + DRAG;
                    const h = Math.min(M - 2, Math.floor(j)), r = j - h, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = Bf[q + c] + (Bf[q + FELT + c] - Bf[q + c]) * r;
                    skjul[n] = 0; dyp[n] = 0;
                }
            }
        }
    };

    const punkter = (p, tid, dt, inn) => {
        const i0 = Math.min(former.length - 1, Math.floor(p)), t = p - i0;
        const to = t > 0 && i0 + 1 < former.length, fra = former[i0], mot = to ? former[i0 + 1] : null;
        const slipp = to && !mot.tur && fra.losner && mot.rot ? fra.tur : null;
        fra.gjor(A, tid, sidelengs, slipp ? 1 - .64 * klem(t / .5) : undefined); // synker ned samme vei som den kom opp
        if (to) mot.gjor(Bf, tid, sidelengs, mot.tur ? t : undefined);
        const tur = snor = mot && mot.tur;
        if (tur) snorer(t, fra, mot);
        if (slipp) { losne(t, fra, mot); snor = slipp; }
        romlig = fra.flater ? fra : mot && mot.flater ? mot : null; // formen som skjuler det som ligger bak
        const ETTER = .52, R = smal ? 95 : 165, R2 = 1 / (R * R), DYTT = (smal ? 34 : 62) * pek.paa;
        const k1 = 70, c1 = 10.5, midt = H * .52;
        for (let i = 0, n = 0, o = 0; i < N; i++) {
            const nole = tilfeldig[i] * .1;
            for (let k = 0; k < M; k++, n++, o += FELT) {
                let x = A[o], y = A[o + 1];
                if (!(snor && snor[i] >= 0)) skjul[n] = romlig ? 1 : 0;
                if (snor && snor[i] >= 0) { x = Sn[o]; y = Sn[o + 1]; A[o + 2] = Sn[o + 2]; A[o + 3] = Sn[o + 3]; A[o + 4] = Sn[o + 4]; } else if (to) {
                    // Roten går først, resten av tråden følger etter
                    const e = tur ? jamn(klem((t - .07 - rekke[k] * .05) / .2)) : jamn(klem((t - (rekke[k] * .88 + nole) * ETTER) / (1 - ETTER)));
                    const buk = snor ? 0 : e * (1 - e) * 4;
                    if (romlig) skjul[n] = tur ? klem(t * 6 - 2.4) : romlig === mot ? klem(e * 8 - 7) : klem(1 - e * 8);
                    x = bland(x, Bf[o], e) + buk * H * .05 * Math.sin(rekke[k] * 5 + i * .02 + 1);
                    y = bland(y, Bf[o + 1], e) - buk * H * .07 * Math.sin(rekke[k] * 6.3 + i * .013);
                    A[o + 2] = bland(A[o + 2], Bf[o + 2], e); A[o + 3] = bland(A[o + 3], Bf[o + 3], e); A[o + 4] = bland(A[o + 4], Bf[o + 4], e);
                }
                if (inn < 1) { // åpningen: én strek som åpner seg
                    const a = jamn(klem((inn * 1.75 - .5 - rekke[k] * .28)));
                    y = bland(midt, y, a); A[o + 4] = bland(.1, A[o + 4], a); A[o + 2] *= a;
                }
                // Pekeren. En form med vegger gir ikke etter, den dreier seg i stedet
                const q = n * 4, dx = x - pek.x, dy = y - pek.y, d2 = (dx * dx + dy * dy) * R2;
                let mx = 0, my = 0;
                if (d2 < 5 && DYTT > .1) { const g = Math.exp(-d2) * DYTT * (1 - skjul[n]) / Math.sqrt(d2 * R * R + 900); mx = dx * g; my = dy * g; }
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
            // Midt mellom retningene inn og ut, og litt lenger ut i skarpe hjørner så streken holder tykkelsen
            const ax = X[n] - X[f], ay = Y[n] - Y[f], cx = X[e] - X[n], cy = Y[e] - Y[n], al = Math.sqrt(ax * ax + ay * ay), cl = Math.sqrt(cx * cx + cy * cy);
            let hj = 1;
            if (al > .01 && cl > .01) {
                nx = -(ay / al + cy / cl); ny = ax / al + cx / cl;
                const l = Math.sqrt(nx * nx + ny * ny);
                if (l < .2) { nx = -ay / al; ny = ax / al; } else { nx /= l; ny /= l; hj = Math.min(1.6, 2 / l); }
            } else { const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; }
            let tyk = A[o + 3] * feltTett, st = A[o + 4];
            if (tyk < 1) { st *= tyk; tyk = 1; }
            const halv = tyk / 2, b = halv + 1, z = A[o + 2], fo = klem(z * 2.6) * .85, dy = !romlig ? 0 : snor && snor[i] >= 0 ? dyp[n] : romlig.dybde[n], sk = skjul[n];
            nx *= hj; ny *= hj;
            hjorner[h] = X[n] + nx * b; hjorner[h + 1] = Y[n] + ny * b; hjorner[h + 2] = b; hjorner[h + 3] = halv; hjorner[h + 4] = st; hjorner[h + 5] = fo; hjorner[h + 6] = dy; hjorner[h + 7] = sk;
            hjorner[h + 8] = X[n] - nx * b; hjorner[h + 9] = Y[n] - ny * b; hjorner[h + 10] = -b; hjorner[h + 11] = halv; hjorner[h + 12] = st; hjorner[h + 13] = fo; hjorner[h + 14] = dy; hjorner[h + 15] = sk;
        }
    };

    /** Et ord som kjenner pekeren. vekt(i) er vekten hver bokstav har fra før. */
    const settOrd = (ord, x, y, str, L, vekt, bredde, dt, tid, linje, kraft) => {
        const cap = Skrift.storHoyde * str, cy = y - cap / 2, R = Math.max(str * .62, 60);
        for (let i = 0; i < ord.n; i++) {
            const dx = (x + ord.midt[i] * str - pek.x) / R, dy = (cy - pek.y) / (R * .8);
            const bolge = .5 + .5 * Math.sin(tid * .8 - i * .75 - linje * 1.1);
            const m = Math.max(Math.exp(-(dx * dx + dy * dy)) * pek.paa, bolge * bolge * .2 * (1 - .6 * pek.paa) * (1 - hvile)) * kraft;
            if (dt) { ord.f[i] += ((m - ord.g[i]) * 42 - ord.f[i] * 9.5) * dt; ord.g[i] += ord.f[i] * dt; }
            const g = ord.g[i];
            ord.w[i] = klem(vekt(i) + g * 280 * kraft, Skrift.minst, Skrift.mest);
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
            const vis = klem((inn2 - (smal ? .37 : .47)) / (smal ? .55 : .48)), av2 = klem((p - j - 1) / .36); // inn fra venstre, ut mot høyre langs samme strek
            d.tekst.style.setProperty('--vis', (klem((inn2 - .8) / .2) * (1 - klem(av2 * 3))).toFixed(3));
            d.tittel.style.pointerEvents = inn2 > .9 && av2 < .2 ? 'auto' : 'none';
            d.tekst.style.pointerEvents = inn2 > .85 && av2 < .3 ? 'auto' : 'none';
            if (vis <= 0 || av2 >= 1) return;
            const n = d.ord.n, tung = former[j + 1].rot.stor ? VEKT : TUNG, gaa = i => { const e = klem(av2 * 1.5 - (n - 1 - i) / n * .5); return e * e * e; }, kom = i => 1 - Math.pow(1 - klem(vis * 1.6 - (n - 1 - i) / n * .6), 3);
            settOrd(d.ord, t.x, t.y, t.str, t.L, i => tynnest(t.str) + (tung - tynnest(t.str)) * jamn(klem(kom(i) * 1.5 - .5)) * (1 - jamn(klem(av2 * 2.4 - (n - 1 - i) / n * .6))), 90, dt, tid, 0, vis * (1 - av2));
            for (let i = 0; i < n; i++) {
                const x = t.x + d.ord.x[i] * t.str - (1 - kom(i)) * (t.x + t.bredde + t.str) + gaa(i) * (W - t.x + t.str);
                nf = Skrift.tegnTil(flater, nf, d.ord.tegn[i], d.ord.w[i], d.ord.b[i], x * s, t.y * s, t.str * s);
            }
        });

        const B2 = lerret.width, H2 = lerret.height, front = inn < 1 ? klem(inn * 2.4) * 1.1 : 1e4;
        // Trådene tegnes for seg, og kan ha lavere oppløsning enn skjermen når det går tregt
        const b = Math.round(B2 * kvalitet), h = Math.round(H2 * kvalitet);
        gl.bindTexture(gl.TEXTURE_2D, bilde);
        if (b !== feltB || h !== feltH) { for (const t of [forT, bilde]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, b, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dybdeT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, b, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.activeTexture(gl.TEXTURE0);
            feltB = b; feltH = h; }
        if (romlig) {
            const f = romlig.flater();
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, dybdeF); gl.viewport(0, 0, b, h); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND);
            gl.enable(gl.DEPTH_TEST); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
            gl.useProgram(dybdeP); gl.bindVertexArray(dybdeV); gl.bindBuffer(gl.ARRAY_BUFFER, dybdeB); gl.bufferData(gl.ARRAY_BUFFER, f, gl.DYNAMIC_DRAW);
            gl.uniform2f(dybdeP.u('str'), W, maal.hoyde); gl.drawArrays(gl.TRIANGLES, 0, f.length / 3);
            gl.disable(gl.DEPTH_TEST);
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dybdeT); gl.activeTexture(gl.TEXTURE0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, flate); gl.viewport(0, 0, b, h);
        gl.disable(gl.STENCIL_TEST); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (inndeling !== former[0].slor) delInn(inndeling = former[0].slor);
        gl.useProgram(traadP); gl.bindVertexArray(traadV); gl.bindBuffer(gl.ARRAY_BUFFER, traadB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hjorner);
        const perlemor = (P, glod) => {
            gl.uniform2f(P.u('str'), b, h); gl.uniform1f(P.u('tid'), tid); gl.uniform1f(P.u('sky'), 1 - jamn(klem(p * 1.6 - .2))); gl.uniform1f(P.u('glod'), glod);
            gl.uniform4f(P.u('lys'), pek.x / W, pek.y / maal.hoyde, pek.paa, maal.hoyde / W);
        };
        perlemor(traadP, bland(.92, .85, klem(p * 1.4 - .2))); gl.uniform1f(traadP.u('front'), front * b + 60);
        gl.drawElements(gl.TRIANGLES, N * (M - 1) * 6, gl.UNSIGNED_SHORT, 0);

        // Hinnen er myk og trenger bare halv oppløsning. Den finnes bare i skyen.
        const hinne = jamn(klem(1 - p * 2.2)) * jamn(klem(inn * 2.2 - 1.1));
        if (hinne > 0) {
            const hb = Math.ceil(W * Math.min(1, tett / 2)), hh = Math.ceil(maal.hoyde * Math.min(1, tett / 2));
            gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, hinneT);
            if (hinneStr !== hb * 1e4 + hh) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hb, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); hinneStr = hb * 1e4 + hh; }
            gl.bindFramebuffer(gl.FRAMEBUFFER, hinneF); gl.viewport(0, 0, hb, hh); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(hinneP); gl.bindVertexArray(hinneV); perlemor(hinneP, hinne * .8);
            gl.drawElements(gl.TRIANGLES, hinneAntall, gl.UNSIGNED_SHORT, 0);
            gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, skumF); gl.viewport(0, 0, SKUM, SKUM); gl.disable(gl.BLEND);
            gl.useProgram(skumP); gl.uniform1f(skumP.u('hoyde'), W / maal.hoyde); gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        // Så til skjermen, alltid i full oppløsning: papir med streker, og bokstavene oppå
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, B2, H2); gl.disable(gl.BLEND);
        gl.clearStencil(0); gl.stencilMask(255); gl.clear(gl.STENCIL_BUFFER_BIT);
        const dekk = (bunn, strek, sky) => {
            gl.useProgram(flateP); gl.uniform3fv(flateP.u('bunn'), bunn); gl.uniform1f(flateP.u('sky'), sky); gl.bindTexture(gl.TEXTURE_2D, strek);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        dekk(PAPIR, bilde, hinne);
        if (!nf) return;
        gl.enable(gl.STENCIL_TEST);
        gl.useProgram(fyllP); gl.bindVertexArray(fyllV); gl.bindBuffer(gl.ARRAY_BUFFER, fyllB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, flater, 0, nf);
        gl.uniform2f(fyllP.u('str'), B2, H2); gl.uniform1f(fyllP.u('front'), front * B2 + 60);
        gl.colorMask(false, false, false, false); gl.stencilFunc(gl.ALWAYS, 0, 255);
        gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
        gl.drawArrays(gl.TRIANGLES, 0, nf / 2);
        gl.colorMask(true, true, true, true); gl.stencilFunc(gl.NOTEQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
        dekk(BLEKK, forT, 0); // trådene som ligger foran, står som lysende snitt i svarten
    };

    /* ---------- Menyen ---------- */
    const settMeny = p => {
        const i = Math.min(menyPunkter.length - 1, Math.floor(p)), e = jamn(klem((p - i - .35) / .6));
        const a = menyPunkter[i], b = menyPunkter[Math.min(menyPunkter.length - 1, i + 1)];
        // Streken strekker seg mot neste punkt før den slipper det forrige
        const v = bland(a[0], b[0], e * e), h = bland(a[0] + a[1], b[0] + b[1], 1 - (1 - e) * (1 - e));
        const skyv = maal.meny > 1 ? klem((v + h) / 2 - W * .62, 0, maal.meny) : 0; // en lang meny følger med
        if (skyv !== settMeny.skyv) meny.scrollLeft = settMeny.skyv = skyv;
        merke.style.transform = `translateX(${(v - skyv).toFixed(1)}px) scaleX(${Math.max(0, h - v).toFixed(1)})`;
        [...meny.children].forEach((a, j) => { a.style.fontWeight = Math.round(400 + 300 * jamn(klem(1 - Math.abs(p - j - 1) * 2.2))); });
        const n = klem((p - .3) / .3);
        hjem.style.clipPath = `inset(0 ${((1 - jamn(n)) * 100).toFixed(1)}% 0 0)`;
        hjem.style.visibility = n > 0 ? '' : 'hidden';
    };

    /* ---------- Gangen ---------- */
    let mykt = scrollY, sidelengs = 0, forrige = 0, tid = 40, start = 0, gaar = false;
    const fremdrift = y => { let i = 0; while (i < slutt.length - 1 && y >= slutt[i + 1]) i++; const fra = slutt[i] + (i ? H * .35 : 0); return i >= slutt.length - 1 ? i : i + klem((y - fra) / (slutt[i + 1] - fra)); }; // hver form står litt før den slipper
    let foerste = scrollY < 40 && !rolig.matches;
    try { if (sessionStorage.sett) foerste = false; sessionStorage.sett = 1; } catch { /* privat modus */ }
    const APNING = 1900;

    /* Når det går tregt, tegnes trådene grovere mens noe rører seg. Når alt er i ro, tegnes ett skarpt bilde, og så hviler siden. */
    let nivaa = 1, foer = 0, tregt = 0, rammer = 0, laast = location.search.includes('skarp'), forsok = 0, iRo = false, sistLiv = 0, rolige = 0, sover = false;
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
        const inn0 = !foerste, dt = Math.min(.034, (naa - forrige) / 1000 || .016);
        if (forrige) paser(naa - forrige);
        // På slutten av siden, eller når ingenting har skjedd på et minutt, faller alt til ro, og da tegnes det ikke mer
        const stille = naa - Math.max(sistLiv, pek.sist), tilRo = inn0 && stille > (fremdrift(mykt) >= slutt.length - 1 ? 1500 : 60000);
        hvile = klem(hvile + (tilRo ? dt / 1.6 : -dt / .5));
        forrige = naa; tid += dt * (1 - hvile);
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
        const styrke = pek.maal ? 1 : naa - pek.sist > 1400 && fremdrift(mykt) < slutt.length - 1.1 ? .22 * (1 - hvile) : 0, f = 1 - Math.exp(-dt * 9);
        pek.x += (pek.tx - pek.x) * f; pek.y += (pek.ty - pek.y) * f;
        pek.paa += (styrke * (inn >= 1 ? 1 : 0) - pek.paa) * (1 - Math.exp(-dt * (styrke > pek.paa ? 5 : 2.5)));
        sidelengs += ((pek.maal ? pek.x / W * 2 - 1 : 0) - sidelengs) * (1 - Math.exp(-dt * 2));
        const p = fremdrift(mykt);
        if (hvile >= 1 && rolige++ > 90) { kvalitet = 1; ramme(tid, dt, p, mykt, inn); rolige = 0; forrige = 0; sover = true; return; }
        if (hvile < 1) rolige = 0;
        ramme(tid, dt, p, mykt, inn); settMeny(p);
        vekk();
    };
    const vekk = () => {
        if (gaar) return;
        if (sover) { sover = false; sistLiv = performance.now(); }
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
    deler.forEach((d, i) => [d.lenke, d.tittel].forEach(l => l.addEventListener('focus', () => { if (l.matches(':focus-visible')) scrollTo({ top: slutt[i + 1] + 2, behavior: 'instant' }); })));
    hjem.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: rolig.matches ? 'auto' : 'smooth' }); });

    maal(); bredde = innerWidth;
    document.fonts.ready.then(() => { maal(); vekk(); });
    vekk();
})();
