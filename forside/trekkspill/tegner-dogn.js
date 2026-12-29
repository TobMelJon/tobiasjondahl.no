// Kopi av /forside/tegner.js der hvert punkt på skjermen vet om det er dag eller natt. Skillet mellom dem glir over siden (se dogn.js).
// Forskjellene er merket med DØGN. Velges forslaget, skal de inn i den vanlige tegner.js.
//
//   const T = Tegner(lerret, N, M)      null når nettleseren ikke har WebGL2, eller har høy kontrast på
//   T.streker(X, Y, A, tett, ...)       gjør punktene til streker. X og Y er i punkter på lerretet; dybde, tykkelse og styrke ligger i A som i former.js
//   T.flater                            hit skriver Skrift.tegnTil bokstavene
//   T.bilde({ ... })                    tegner alt sammen
function Tegner(lerret, N, M) {
    if (matchMedia('(forced-colors: active)').matches) return null; // den som har valgt egne farger, får ren tekst i dem
    const gl = lerret.getContext('webgl2', { alpha: false, antialias: true, stencil: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    const klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
    const program = (vs, fs) => {
        const p = gl.createProgram();
        for (const [t, k] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const s = gl.createShader(t);
            gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + k); gl.compileShader(s); gl.attachShader(p, s);
        }
        gl.linkProgram(p);
        return p;
    };
    // Fargene. En side kan ha sine egne i window.KLANG: papir, blekk, skygge og perle (sju farger som går rundt), og mork når blekket er lysere enn papiret.
    const KLANG = { papir: [247, 239, 216], blekk: [21, 18, 12], skygge: [120, 102, 117], perle: [[143, 209, 247], [148, 242, 209], [255, 247, 168], [255, 212, 87], [255, 168, 102], [255, 138, 163], [209, 163, 242]], ...window.KLANG };
    const BLEKK = KLANG.blekk.map(x => x / 255), vec3 = f => `vec3(${f.map(x => (x / 255).toFixed(4))})`;
    // DØGN: fargene om natten, og hvor natten er. natt er 0 om dagen og 1 om natten, og blekket skifter brått midt i skumringen så det alltid synes.
    const NATT = { blekk: [247, 239, 216], skygge: [58, 46, 66], perle: [[150, 205, 250], [150, 232, 220], [255, 226, 176], [255, 186, 120], [255, 146, 140], [240, 136, 190], [190, 152, 246]] };
    const DOGNET = `uniform vec3 dogn; float nattHer(vec2 u){ return smoothstep(-dogn.z,dogn.z,(u.x+(u.y-.5)*.16-dogn.x)*dogn.y); } float skarp(float n){ return smoothstep(.46,.54,n); }`;
    // Formene om dagen: de samme myke fargene som i skyen, bare så mye dypere at de står på papiret
    const DYPE = [[108, 146, 190], [118, 164, 160], [200, 168, 104], [214, 156, 86], [222, 134, 98], [212, 112, 138], [164, 120, 182]];
    const DYP = 'mix(dypt(t.x),c*vec3(.58,.42,.5)+vec3(.2,.06,.2),sky)', LYS = 'c'; // farge på lyst og på mørkt
    let tapt = false, feltB = 0, feltH = 0;
    let hinneP, hinneV, hinneB, hinneF, hinneT, forT, skumP, skumF, skumT, hinneAntall = 0, hinneStr = 0, delInn, inndeling;
    let traadP, fyllP, flateP, dybdeP, dybdeV, dybdeB, dybdeF, dybdeT, traadB, fyllB, traadV, fyllV, kantB, flate, bilde;
    const SKUM = 64; // skumringen er så myk at 64 x 64 punkter holder
    const PER = 8; // tall per hjørne: x, y, avstand fra midten, halv tykkelse, styrke, foran, dybde, hvor mye den kan skjules
    const hjorner = new Float32Array(N * M * 2 * PER);
    const flater = new Float32Array(200000);

    /* Perlemor. Fargen er et tall t som går rundt i skalaen til en tynn hinne: is, mint, lys gul, gul, oransje, rosa, lilla og is igjen.
       I skyen ligger den i flak på tvers av trådene, varm i kjernen og kald i kantene og mot høyre. I de andre formene ligger den i store, myke flak: mest fersken, rosa og lilla, med isblått og et drag av mint og gult ytterst som i skyen. Ikke hele skalaen på rad, da blir det en regnbue. Flakene vugger fram og tilbake, så blåfargen aldri glir helt ut.
       Den skifter langsomt med tiden, og pekeren virker som en ny vinkel mot lyset der den går. I formene dreier den fargene bare så vidt, så ordet «kontakt» ikke får en flekk som følger musen. */
    const FARGE = `
        uniform float tid, sky; uniform vec2 str; uniform vec4 lys; uniform vec3 fest; // lys: pekeren x, y, hvor sterk den er, og skjermens høyde/bredde. fest: hvor flakene ligger (x, y) og målestokken
        float trinn(float x){ float f=fract(x); return floor(x)+smoothstep(.2,.8,f); }
        vec2 tone(vec2 p, vec3 s){ // fargen, og hvor mye av den som synes
            vec2 q=p/str; float k=1.-abs(s.y*2.-1.);
            float flak=sin(s.x*9.+s.z*2.1+s.y*2.2-tid*.11)*.5+sin(s.x*21.-s.z*3.7-s.y*3.4+tid*.17)*.32+sin(s.x*4.3+s.z+tid*.07)*.5;
            float a=.3+.36*sqrt(k)+.15*trinn(flak*1.6)-.34*smoothstep(.55,1.,s.x+.12*sin(s.y*5.+s.z+tid*.13));
            vec2 d=(q-lys.xy)*vec2(1.,lys.w)*4.2;
            float l=lys.z*exp(-dot(d,d)); vec2 r=p*fest.z+fest.xy;
            float g=.5+.3*sin(r.x*3.8+r.y*3.-4.-.22*sin(tid*.13))+.24*sin(r.x*2.6-r.y*4.8+4.7+.18*sin(tid*.1+2.)); g=mix(.48,1.08,smoothstep(0.,1.12,g));
            return vec2(mix(g-l*.05,a+l*.3,sky),mix(1.08+.08*sin(r.x*5.-r.y*8.+tid*.1),1.,sky));
        }`, SKALA = DOGNET + `
        vec3 dypt(float t){
            const vec3 F[7]=vec3[7](${DYPE.map(vec3)});
            t=fract(t)*7.; int i=int(t); return mix(F[i],F[(i+1)%7],smoothstep(0.,1.,t-float(i)));
        }
        vec3 perle(float t, float n){
            const vec3 F[7]=vec3[7](${KLANG.perle.map(vec3)});
            const vec3 G[7]=vec3[7](${NATT.perle.map(vec3)});
            t=fract(t)*7.; int i=int(t); float f=smoothstep(0.,1.,t-float(i)); return mix(mix(F[i],F[(i+1)%7],f),mix(G[i],G[(i+1)%7],f),n);
        }`;
    const settOpp = () => {
        traadP = program(FARGE + `
            layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec3 s; out vec4 f; out vec3 g; out vec2 t;
            void main(){ f=vec4(a.zw,b.xy); g=vec3(a.x,b.zw); t=tone(a.xy,s); gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,0,1); }`, SKALA + `
            in vec4 f; in vec3 g; in vec2 t; uniform float front, glod, sky; uniform vec2 str; uniform vec3 blekk; uniform sampler2D dybde;
            layout(location=0) out vec4 ut; layout(location=1) out vec4 fore; // streken på papiret, og den delen som ligger foran bokstavene
            void main(){ float d=clamp(f.y+.5-abs(f.x),0.,1.)*f.z*smoothstep(0.,60.,front-g.x);
                if(g.z>0.) d*=1.-g.z*smoothstep(.004,.011,g.y-texture(dybde,gl_FragCoord.xy/str).r); // bak en flate
                float n=skarp(nattHer(gl_FragCoord.xy/str)); vec3 c=perle(t.x,n), dyp=${DYP};
                ut=vec4(mix(mix(blekk,${vec3(NATT.blekk)},n),mix(dyp,c,n),min(1.,glod*t.y))*d,d); d*=f.w; c=mix(c,dyp,n); fore=vec4(c*d,d); }`);
        // Hinnen mellom trådene: tett og skarp nederst i hvert slør, og tynnere oppover
        hinneP = program(FARGE + `
            layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec3 s; out float t, d;
            void main(){ t=tone(a.xy,s).x; d=smoothstep(0.,.45,b.x)*mix(.3,1.,s.y*s.y); gl_Position=vec4(a.x/str.x*2.-1.,1.-a.y/str.y*2.,0,1); }`, SKALA + `
            in float t, d; uniform float glod; uniform vec2 str; out vec4 ut; void main(){ float n=nattHer(gl_FragCoord.xy/str), a=d*glod*mix(1.,.8,n); ut=vec4(perle(t,n)*a,a); }`);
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
            in vec2 u; uniform sampler2D felt, hinne, skum; uniform vec3 bunn, bunnNatt; uniform float sky, blekk; out vec4 ut; ${DOGNET}
            void main(){ float n=nattHer(u); vec3 c=mix(bunn,bunnNatt,mix(n,skarp(n),blekk));
                if(sky>0.){ vec4 h=texture(hinne,u); c=mix(c,mix(${vec3(KLANG.skygge)},${vec3(NATT.skygge)},n),texture(skum,u).r*.42*sky); c=h.rgb+c*(1.-h.a); } // bak skyen skumrer det litt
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
    /** romlig er dybden til hvert punkt når formen har flater som skjuler, og dyp er dybden til trådene som er på vei (snor) */
    const streker = (X, Y, A, tett, romlig, skjul, snor, dyp) => {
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
            let tyk = A[o + 3] * tett, st = A[o + 4];
            if (tyk < 1) { st *= tyk; tyk = 1; }
            const halv = tyk / 2, b = halv + 1, z = A[o + 2], fo = klem(z * 2.6) * .85, dy = !romlig ? 0 : snor && snor[i] >= 0 ? dyp[n] : romlig[n], sk = skjul[n];
            nx *= hj; ny *= hj;
            hjorner[h] = X[n] + nx * b; hjorner[h + 1] = Y[n] + ny * b; hjorner[h + 2] = b; hjorner[h + 3] = halv; hjorner[h + 4] = st; hjorner[h + 5] = fo; hjorner[h + 6] = dy; hjorner[h + 7] = sk;
            hjorner[h + 8] = X[n] - nx * b; hjorner[h + 9] = Y[n] - ny * b; hjorner[h + 10] = -b; hjorner[h + 11] = halv; hjorner[h + 12] = st; hjorner[h + 13] = fo; hjorner[h + 14] = dy; hjorner[h + 15] = sk;
        }
    };

    /* W og H er størrelsen på lerretet i piksler på siden, nf hvor mange tall som er skrevet til flater, og front hvor langt fra venstre det er tegnet (1 er alt).
       lag er [fra tråd, til tråd, sky, glod]: sky 1 er pastellene i skyen og 0 mørke tråder, glod er hvor mye farge. Et femte ledd er et eget lys { x, y, paa } i stedet for pekeren.
       slor er inndelingen av skyen (se FORMER.baand), og hinne er styrken på hinnen mellom trådene i den. romlig er trekantene som skjuler det som ligger bak.
       fest er hvor fargeflakene ligger i formene: [x, y, målestokk], så flaket i punktet (px, py) på siden er (px, py) * målestokk + (x, y). Uten den følger flakene skjermen. */
    const tegn = o => {
        const D = window.DOGN, sett = P => gl.uniform3f(P.u('dogn'), D.skille, D.retning, D.mykt); // DØGN
        const { W, H, tid, kvalitet, nf, front, romlig, lys, lag, slor, hinne, fest = [H >= W ? -.17 : 0, 0, 1 / Math.min(W, H)] } = o, B2 = lerret.width, H2 = lerret.height, tett = B2 / W;
        // Trådene tegnes for seg, og kan ha lavere oppløsning enn skjermen når det går tregt
        const b = Math.round(B2 * kvalitet), h = Math.round(H2 * kvalitet);
        gl.bindTexture(gl.TEXTURE_2D, bilde);
        if (b !== feltB || h !== feltH) { for (const t of [forT, bilde]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, b, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dybdeT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, b, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.activeTexture(gl.TEXTURE0);
            feltB = b; feltH = h; }
        if (romlig) {
            const f = romlig;
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, dybdeF); gl.viewport(0, 0, b, h); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND);
            gl.enable(gl.DEPTH_TEST); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
            gl.useProgram(dybdeP); gl.bindVertexArray(dybdeV); gl.bindBuffer(gl.ARRAY_BUFFER, dybdeB); gl.bufferData(gl.ARRAY_BUFFER, f, gl.DYNAMIC_DRAW);
            gl.uniform2f(dybdeP.u('str'), W, H); gl.drawArrays(gl.TRIANGLES, 0, f.length / 3);
            gl.disable(gl.DEPTH_TEST);
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dybdeT); gl.activeTexture(gl.TEXTURE0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, flate); gl.viewport(0, 0, b, h);
        gl.disable(gl.STENCIL_TEST); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (inndeling !== slor) delInn(inndeling = slor);
        gl.useProgram(traadP); gl.bindVertexArray(traadV); gl.bindBuffer(gl.ARRAY_BUFFER, traadB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hjorner);
        const perlemor = (P, sky, glod, l = lys) => {
            gl.uniform2f(P.u('str'), b, h); gl.uniform1f(P.u('tid'), tid); gl.uniform1f(P.u('sky'), sky); gl.uniform1f(P.u('glod'), glod); sett(P);
            gl.uniform4f(P.u('lys'), l.x / W, l.y / H, l.paa, H / W); gl.uniform3f(P.u('fest'), fest[0], fest[1], fest[2] * W / b);
        };
        gl.uniform1f(traadP.u('front'), front * b + 60);
        for (const [fra, til, sky, glod, l] of lag) { perlemor(traadP, sky, glod, l); gl.drawElements(gl.TRIANGLES, (til - fra) * (M - 1) * 6, gl.UNSIGNED_SHORT, fra * (M - 1) * 12); }

        // Hinnen er myk og trenger bare halv oppløsning. Den finnes bare i skyen.
        if (hinne > 0) {
            const hb = Math.ceil(W * Math.min(1, tett / 2)), hh = Math.ceil(H * Math.min(1, tett / 2));
            gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, hinneT);
            if (hinneStr !== hb * 1e4 + hh) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hb, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); hinneStr = hb * 1e4 + hh; }
            gl.bindFramebuffer(gl.FRAMEBUFFER, hinneF); gl.viewport(0, 0, hb, hh); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(hinneP); gl.bindVertexArray(hinneV); perlemor(hinneP, lag[0][2], hinne * .8);
            gl.drawElements(gl.TRIANGLES, hinneAntall, gl.UNSIGNED_SHORT, 0);
            gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, skumF); gl.viewport(0, 0, SKUM, SKUM); gl.disable(gl.BLEND);
            gl.useProgram(skumP); gl.uniform1f(skumP.u('hoyde'), W / H); gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        // Så til skjermen, alltid i full oppløsning: papir med streker, og bokstavene oppå
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, B2, H2); gl.disable(gl.BLEND);
        gl.clearStencil(0); gl.stencilMask(255); gl.clear(gl.STENCIL_BUFFER_BIT);
        const dekk = (bunn, natt, strek, sky, blekk) => {
            gl.useProgram(flateP); sett(flateP); gl.uniform1f(flateP.u('blekk'), blekk); gl.uniform3fv(flateP.u('bunn'), bunn); gl.uniform3fv(flateP.u('bunnNatt'), natt); gl.uniform1f(flateP.u('sky'), sky); gl.bindTexture(gl.TEXTURE_2D, strek);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        dekk(D.papir.map(x => x / 255), D.papirNatt.map(x => x / 255), bilde, hinne, 0);
        if (!nf) return;
        gl.enable(gl.STENCIL_TEST);
        gl.useProgram(fyllP); gl.bindVertexArray(fyllV); gl.bindBuffer(gl.ARRAY_BUFFER, fyllB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, flater, 0, nf);
        gl.uniform2f(fyllP.u('str'), B2, H2); gl.uniform1f(fyllP.u('front'), front * B2 + 60);
        gl.colorMask(false, false, false, false); gl.stencilFunc(gl.ALWAYS, 0, 255);
        gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
        gl.drawArrays(gl.TRIANGLES, 0, nf / 2);
        gl.colorMask(true, true, true, true); gl.stencilFunc(gl.NOTEQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
        dekk(BLEKK, NATT.blekk.map(x => x / 255), forT, 0, 1); // trådene som ligger foran, står som lysende snitt i svarten
    };
    settOpp();
    const T = { flater, streker, bilde: tegn, get tapt() { return tapt; }, vekk: null };
    lerret.addEventListener('webglcontextlost', e => { e.preventDefault(); tapt = true; });
    lerret.addEventListener('webglcontextrestored', () => { settOpp(); tapt = false; if (T.vekk) T.vekk(); });
    return T;
}
