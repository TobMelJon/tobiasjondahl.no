// Delen om meg, mellom Huset og Kontakt. Teksten står i index.html. Her er det trådene lager ved siden av den:
//   avtrykk  et fingeravtrykk, det vanlige
//   navn     «Tobias» skrevet for hånd, ?om=2
//   knop     tråder fra hver sin kant som møtes i en båtsmannsknop, ?om=3
// Avtrykket er regnet ut og er ingens. Hentes etter skriv.js.
const OMFORM = { 2: 'navn', 3: 'knop' }[new URLSearchParams(location.search).get('om')] || 'avtrykk';

/* Plassen er den samme som for huset */
const omRot = (W, H, smal) => smal ? { x: W * .5, y: H * .52 } : { x: W * .695, y: Math.min(H * .79, H - 180) };
const omStrek = (ut, o, M, W, y) => { for (let k = 0; k < M; k++, o += FELT) { ut[o] = bland(-W * .1, W * 1.1, k / (M - 1)); ut[o + 1] = y; ut[o + 2] = 0; ut[o + 3] = .9; ut[o + 4] = .8; } };
const klem01 = x => Math.max(0, Math.min(1, x));
const omTur = (N, f) => Float32Array.from({ length: N }, (_, i) => i < N - 10 ? f(i / (N - 11)) : -1); // de ti siste er streken

// Linjene i avtrykket, i et rutenett på 480 x 640. Fire tegn sier hvor linjen begynner, og så er det to tegn for hvert steg
const LINJER = ('&618<5;5;5<4<3<2<2<2<0<1<0<0<1<0<0</<. %?0E:797;6 $@/,7;7:8:9999:8:7:7;799;6<5;4<4<2=2<1<0<1<0=1<0<1<0<0=0</<.;, ,A0,(8\'7*9&4&4\'3&3%2&2&2&1&1&2&0%1\',\'-&.&.\'.&- $<-(4<4<5;5<6:7;8:899999:8:7:7<5;5<3<4<4;4<3<4<2<2<1<1=2<1<0</;.<-;-;+;,;,;-:*7( %%-,5;5<6;6:7;799:9898:7;7;6;5;4<4<4<3;3<2<2<1<0<-;.;-<-;-;,;,:*9+9)8(8)7\'6(6\'5\'8( (51*&1%/&.&.\',))(+\'+\'*(+()))*))(*)*(,\',&-&/&/&0&2%2&2&2%4&8) %=+41=1<2<2<5;5;5;6;5<7:89:9:7:7;6;5<4<4;3<2=2<1</;0<.<.;,;,:,:*:*9)8)7(7\' &8-?:998;7;7;6;4<5<3=2<2<1</</<.<-;-;+:+:*9)9(8):*7\'4&4\'4%2&0&+( &;(=&4*9+:+;-;,;,;-;.;.</<1<1<1<3<3<3;5<5;5;6;6;7:999998:7;6;6;5<4;4<3<3<2<1<1</</;.<- %J,%4<5;6;7:9999:7:8:6;6;5<5<3<2<2<0<0<.;.<-:,;+:*9*9)7(7(6\'5\'4&4&3\'5&1&/&/\'.& ,?/79)8(8(7(7\'4\'3&3&2&2%2&2&3&1&/&0&1%1&.\'-&.&0& */00<.;/<-;-;-;+:+9*9)8(8)7(7\'6(5&3&/\'0&2&2&3&1&0&1&/&0&/&.\'.&-\'-\',\'+(+\'*(*)*(**())* *H)$;6896;6;5<6;4<2<0</<.<.;-<,;,;*9)9(8\'7\'6\'5&3&3&2&1&0&/&-\'-\',(+(*()*)+\',(,&-\'-\'0%0&2&/& +*,$1<+:):(7(7\'6\'5&4&2&2&0&/&.\'-\',(*(**)+(+\'-\'.&/&/&0&1&3&3\'5&6\'7(8(9):+:+;,;, +8*51<0<.<.<,;+9(7)9(8\'6\'6&4\'3&2&1&/&.\',\',)*))*(,\'2&.&.\'0&1&3&4&4\'7\'9*<-9*;+;- *;/3;-;,:+:+:+9)8)8(6\'6\'5\'5\'4&4\'2&2&1&1&/&/&/&.\'.&-\'-\',\'+\'+(*)*)))))(*(+(+\',\'-&-(, (/((</<0<1<2<4;6;6:799994;5<5;3<3</</</<,;,:):)8(8\'6\'4&4&2&0&/&-(,(+())*(+ (6(;;.<0<2<4;6:799896;5<3;1=0<.;-;*:*9(8\'6&4&2&1&.\'-(+)*)(+(.\'/&1&4&3&6\'4& *#*G*:)8\'5&3&0&.(+))+(-\'/&2&6\'6\'8):*<-;/<3;6:78:6;5;1<0<-< (+)I2=5;8::8<4</:*7\'3&/&,\')(\',&4)9/<4<7:;8:-2&.&\'+ $H(=*:+:+;,;-;-;.<0< $%,+1&2&4&5\'4&4\'5&5\'5\'6\'6\'6\'6\'7(8(9)9*:+:*:+;,:+;,8( +2\';(+\'+\'-\',\'.&0&5\'2&0&2&2&3&4\'5\'7(6(7\'7)8(7(8)8*:*:,:,;,;,;-;.<.;.</<3<2<2<1<3;5<5; ,+*\',\'-\'+\'+(*()))*)*(*\'+(,\',&.\'-&0&1&1&4&4\'5\'7(7(7(8*9,;,;,;-;-;.<+9+;/;/<1< ,@\'E999:898:7:8:5< $&)05&6(8(:):*9+:*:*:*:+;+:+;,<-;-<3</<.</<0<0=1<0<1<2<3<4;4<6:7;7:89899898;798:7;8:7:6;:78:4< ,$&9;7;6;7:7;8998: $,(26\'9*:*:*:*:+:+:+;+;,;,;.<.<.</</</</<0<1<1<1<1<3<3<4;5<5:6;798:7:8;7:6:898998:6; -2&J*((+\',\',&.&/&.\'-&-&.\'-&/&/&0%1&1&1&2&2&3&4&3&4&4&4\'5\'6\'5\'7\'7(7(8(7(8*: -\'&.))\'-&.\'.&.\'-&-\'-\'-&/&/&0&0&1&0&2&2&2\'3&4&3\'4&4&4\'4\'5&5\'6(6(8(7(8*9 ,:%;%,%-%+\') ,4%,(+\',&/&3&0&/&/&0\'/%0&1&1&1&2&2\'3&4&4\'4&4&4\'4&4\'5&4\'5\'6 %;%*;,;-<.;.<.</<.;.9* &,$9<,;.=.<0=/<4<1<1=1<1=1<1=2<1=3<3=2<3<3<6 \'.#I=.<0=0=1=0=1<1=2=1<3=4<4=4').split(' ').map(t => {
    const v = [...t].map(c => { const k = c.charCodeAt(0); return k > 92 ? k - 36 : k - 35; }), p = [[v[0] * 40 + v[1], v[2] * 40 + v[3]]];
    for (let i = 4; i < v.length; i += 2) p.push([p.at(-1)[0] + v[i] - 14, p.at(-1)[1] + v[i + 1] - 14]);
    return p;
});
FORMER.avtrykk = (N, M, W, H, smal) => {
    const rot = omRot(W, H, smal), GRUNN = 10, hoy = Math.min(rot.y - (smal ? 92 : 84), smal ? W * 1.12 : W * .4), sk = hoy / 596, MX = 240, MY = 318;
    rot.venstre = rot.x - 215 * sk;
    // Hver linje får sine tråder: først tre til alle, så resten til de lengste
    const ant = LINJER.map(() => 3); let igjen = N - GRUNN - 3 * LINJER.length;
    for (const j of LINJER.map((_, j) => j).sort((a, b) => LINJER[b].length - LINJER[a].length)) if (igjen-- > 0) ant[j]++;
    const P = new Float32Array(N * M * 2), fart = [], fot = new Float32Array(N).fill(NaN), orden = new Float32Array(N);
    let i = 0;
    LINJER.forEach((linje, j) => {
        // Trådene kommer nedenfra, så linjen begynner i den enden som er lavest og lengst ute
        const lav = p => p[1] + .4 * Math.hypot(p[0] - MX, p[1] - MY), l = lav(linje.at(-1)) > lav(linje[0]) ? [...linje].reverse() : linje, topp = Math.min(...l.map(p => p[1]));
        const n = l.length, hent = k => l[Math.max(0, Math.min(n - 1, k))], pkt = u => { // myk kurve gjennom punktene
            const x = u * (n - 1), h = Math.min(n - 2, Math.floor(x)), t = x - h, [a, b, c, d] = [-1, 0, 1, 2].map(q => hent(h + q));
            return [0, 1].map(m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t));
        };
        for (let a = 0; a < ant[j]; a++, i++) {
            const w = (a / (ant[j] - 1) * 2 - 1) * 3.9; // linjen er litt smalere enn luften mellom dem
            for (let k = 0; k < M; k++) {
                const u = k / (M - 1), p = pkt(u), e = pkt(Math.min(1, u + .01)), f = pkt(Math.max(0, u - .01)), dx = e[0] - f[0], dy = e[1] - f[1], q = Math.hypot(dx, dy) || 1, o = (i * M + k) * 2, ende = Math.min(1, .35 + 9 * Math.min(u, 1 - u));
                P[o] = p[0] - MX - dy / q * w * ende; P[o + 1] = p[1] - MY + dx / q * w * ende;
            }
            fart.push(j * 1.7);
            const [ax, ay] = l[0], [bx, by] = l[Math.min(3, n - 1)]; // linjer som går mot høyre, kommer fra venstre side, og omvendt
            fot[i] = rot.x + ((ax - MX) * .55 + w - (bx - ax) / Math.hypot(bx - ax, by - ay) * (620 - ay) * .3) * sk; orden[i] = .85 * klem01(topp / 600) + .15 * a / ant[j]; // de øverste linjene først, så ingen må gjennom noe som er ferdig
        }
    });
    return {
        rot, losner: true, turUt: omTur(N, x => x), dybde: new Float32Array(N * M), fot, orden,
        gjor(ut, tid, pek, ned = 1) {
            const v = -.12 + .035 * Math.sin(tid * .23) + pek * .08, c = Math.cos(v), s = Math.sin(v), my = rot.y - 300 * sk, flat = (ned - .36) / .64;
            for (let i = 0, o = 0, q = 0; i < N; i++) {
                if (i >= N - GRUNN) { omStrek(ut, o, M, W, rot.y + (i - N + GRUNN - 4.5) * .32); o += M * FELT; continue; }
                const puls = .92 + .16 * Math.sin(tid * .5 + fart[i]);
                for (let k = 0; k < M; k++, o += FELT, q += 2) {
                    const x = P[q], y = P[q + 1], Y = my + (x * s + y * c) * sk;
                    ut[o] = rot.x + (x * c - y * s) * sk; ut[o + 1] = rot.y - (rot.y - Y) * flat;
                    ut[o + 2] = 0; ut[o + 3] = Math.max(.8, 2.35 * sk * puls); ut[o + 4] = .84;
                }
            }
        },
    };
};

FORMER.navn = (N, M, W, H, smal) => {
    const rot = omRot(W, H, smal), bredde = smal ? W - 44 : W * .46, f = FORMER.skriv(N, M, W, H, smal, 'Tobias', { rot, x: smal ? W * .5 : rot.x, bredde, tak: smal ? 100 : 84 });
    rot.venstre = rot.x - bredde / 2 - 50;
    const gjor = f.gjor;
    return Object.assign(f, { lag: undefined, boks: undefined, losner: true, turUt: omTur(N, x => x), dybde: new Float32Array(N * M), gjor(ut, tid, pek, ned = 1) {
        gjor.call(f, ut, tid); const flat = (ned - .36) / .64;
        if (flat < 1) for (let o = 1; o < ut.length - 10 * M * FELT; o += FELT) ut[o] = rot.y - (rot.y - ut[o]) * flat;
    } });
};

/* Knopen: to løkker som griper i hverandre. Den ene kommer fra venstre og den andre fra høyre, og de går annenhver gang over og under. */
FORMER.knop = (N, M, W, H, smal) => {
    const rot = omRot(W, H, smal), GRUNN = 10, HALV = (N - GRUNN) / 2, s = Math.min((rot.y - (smal ? 110 : 100)) / 3.5, smal ? W / 5.4 : W * .072), my = rot.y - 1.95 * s, BR = .3 * s;
    rot.venstre = rot.x - 3.4 * s;
    // [x, y, hvor langt foran], y oppover fra midten av knopen
    const HALVE = [[-2.5, -1.9, 0], [-2.35, -1.2, 0], [-1.9, -.66, 0], [-1.05, -.5, 1], [-.35, -.62, -.9], [.1, -.86, -1], [.62, -1.04, -.9], [1.12, -.72, 1], [1.3, 0, 0], [1.12, .72, -1], [.62, 1.04, .9], [.1, .86, 1], [-.35, .62, .9], [-1.05, .5, -1], [-1.9, .66, 0], [-2.5, .5, 0], [-2.8, -.3, 0], [-2.95, -1.2, 0], [-3.1, -1.9, 0]];
    const vei = u => { const n = HALVE.length, x = u * (n - 1), h = Math.min(n - 2, Math.floor(x)), t = x - h, [a, b, c, d] = [-1, 0, 1, 2].map(q => HALVE[Math.max(0, Math.min(n - 1, h + q))]);
        return [0, 1, 2].map(m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t)); };
    const INN = 4, dybde = new Float32Array(N * M), BITER = 96, rygg = Array.from({ length: BITER + 1 }, (_, k) => { const u = k / BITER, p = vei(u), e = vei(Math.min(1, u + .004)), f = vei(Math.max(0, u - .004)), dx = e[0] - f[0], dy = e[1] - f[1], q = Math.hypot(dx, dy); return [...p, -dy / q, dx / q]; });
    const paa = (u, side, w, pust) => { const x = u * BITER, h = Math.min(BITER - 1, Math.floor(x)), t = x - h, p = rygg[h].map((v, m) => bland(v, rygg[h + 1][m], t)), b = BR * w * pust; return [rot.x + side * (p[0] * s + p[3] * b), my - p[1] * s - p[4] * b, .5 - .2 * p[2] * side]; };
    let pust = 1, flat = 1; const trekanter = new Float32Array(BITER * 2 * 18);
    const ned = y => rot.y - (rot.y - y) * flat;
    return {
        rot, losner: true, turUt: omTur(N, x => x), dybde, midt: .5,
        flater() {
            let n = 0;
            for (const side of [1, -1]) for (let k = 0; k < BITER; k++) { const [a, b, c, d] = [[k, -1], [k, 1], [k + 1, 1], [k + 1, -1]].map(([q, w]) => { const p = paa(q / BITER, side, w, pust); return [p[0], ned(p[1]), p[2] + .03]; }); for (const p of [a, b, c, a, c, d]) { trekanter.set(p, n); n += 3; } }
            return trekanter;
        },
        gjor(ut, tid, pek, synk = 1) {
            pust = 1 + .04 * Math.sin(tid * .5); flat = (synk - .36) / .64;
            for (let i = 0, o = 0, n = 0; i < N; i++) {
                if (i >= N - GRUNN) { omStrek(ut, o, M, W, rot.y + (i - N + GRUNN - 4.5) * .32); for (let k = 0; k < M; k++, n++) dybde[n] = 1; o += M * FELT; continue; }
                const side = i % 2 ? -1 : 1, w = Math.floor(i / 2) / (HALV - 1) * 2 - 1, kant = side > 0 ? -W * .1 : W * 1.1;
                for (let k = 0; k < M; k++, o += FELT, n++) {
                    const u = Math.max(0, (k - INN) / (M - 1 - INN)), p = paa(u, side, w, pust), inn = k < INN ? Math.pow(1 - k / INN, 2.2) : 0;
                    ut[o] = bland(p[0], kant, inn); ut[o + 1] = inn ? bland(ned(p[1]), rot.y, Math.min(1, inn * 3.2)) : ned(p[1]); ut[o + 2] = 0;
                    ut[o + 3] = Math.max(.8, BR * 2 / HALV * .8); ut[o + 4] = .55 + .3 * w * w; dybde[n] = p[2];
                }
            }
        },
    };
};
