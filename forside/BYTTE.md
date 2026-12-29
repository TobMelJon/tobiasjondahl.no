# Når Trekkspill eller Døgnet skal bli forsiden

**29. desember 2026: Døgnet er byttet inn på `/`, `/kontakt/` og 404.** Den forrige forsiden ligger på `/forside/forslag/forrige/`.

Siden kom to deler til, bare på `/`:

- **Om meg.** Teksten står i `index.html`, under kommentaren «Om meg», og ingen andre steder. Motivene ligger i `forside/om.js`. Det vanlige velges i første linje med `OMFORM`: `avtrykk`, `navn` eller `knop`. `/?om=2` og `/?om=3` viser de to andre, og `#om` går rett dit.
- **Slutten.** `forside/skriv.js` skriver «kontakt», og `forside/slutt.css` har lenken. Kontaktsiden henter også `skriv.js`, så ordet kan bli til skyen der. `/#kontakt` går rett til slutten.
- Skal begge bort igjen: ta `<section id="om">`, `skriv.js`, `om.js` og `slutt.css` ut av `index.html`. Da er slutten som før.

Resten av denne filen er oppskriften slik den var før byttet. Skal det byttes igjen, må steg 1 lagre dagens forside under et nytt navn, og linjetallene stemmer ikke lenger.

Gjøres først når Tobias har valgt. Alle kommandoene kjøres fra toppen av repoet, i rekkefølge.

| Valg | Steg | Filer endret | Nye filer |
|---|---|---|---|
| Trekkspill | 1, 2a, 3 | 4: `index.html`, `kontakt/side.js`, `velg/valg.js`, `forside/forslag/index.html` | 1: `forside/forslag/forrige/index.html` |
| Trekkspill med natt | 1, 2b, 3, 4 | 6: de samme, `kontakt/index.html` og `404.html` | 1: den samme |
| Døgnet | 1, 2c, 3, 4 | 5: som med natt, men uten `kontakt/side.js` | 1: den samme |

Steg 4 kan utelates. Da er Kontakt og 404 lyse hele døgnet, og byttet rører to filer mindre.

## 1. Ta vare på dagens forside

Med stier som virker derfra, og uten å komme i søk:

```
mkdir -p forside/forslag/forrige
sed -e 's#="forside/prosjekter\.js"#="/forside/forslag/prosjekter.js"#' -e 's#="forside/#="/forside/#g' \
  -e 's#</title>#</title>\n    <meta name="robots" content="noindex">#' index.html > forside/forslag/forrige/index.html
```

`prosjekter.js` er en egen utgave for forslagene. Med den vanlige ville «Den gamle nettsiden» pekt til den nye forsiden.

## 2. Bytt forsiden

Bare én av disse.

### 2a. Trekkspill

```
cp forside/forslag/trekkspill-rot/index.html index.html
sed -i "s#fra\.pathname === '/' \&\&#fra.pathname === '/forside/forslag/forrige/' \&\&#" kontakt/side.js
```

Linje to endrer åpningen på Kontakt, som er laget for dagens forside: «Kontakt» synker ned der det sto. Fra Trekkspill ville ordet ellers stått dobbelt et øyeblikk.
Betingelsen flyttes til den forrige forsiden, så den virker der som før.

### 2b. Trekkspill med natt

```
cp forside/forslag/trekkspill-rot/natt/index.html index.html
sed -i "s#fra\.pathname === '/' \&\&#fra.pathname === '/forside/forslag/forrige/' \&\&#" kontakt/side.js
```

### 2c. Døgnet

Dagens forside, med tegningen byttet ut. Ikke kopier `forside/forslag/dognet/index.html`: den har `noindex`, skyveren og lenken til forslagene.

```
sed -i -e 's#^    <link rel="stylesheet" href="forside/stil\.css">#&\n    <link rel="stylesheet" href="forside/trekkspill/dogn.css">#' \
  -e 's#^<canvas id="felt".*#&\n<canvas id="lys" aria-hidden="true"></canvas>#' \
  -e 's#^<script src="forside/tegner\.js"></script>#<script src="forside/trekkspill/dogn.js"></script>\n<script src="forside/trekkspill/tegner-dogn.js"></script>#' index.html
```

`git diff --stat index.html` skal vise fire nye linjer og én fjernet.

## 3. La «I dag» i forslagene peke til den forrige

```
sed -i -e "s#'/', F + 'naa\.webp'#'/forside/forslag/forrige/', F + 'naa.webp'#" -e "s#'/', B + 'slutt-naa\.webp'#'/forside/forslag/forrige/', B + 'slutt-naa.webp'#" \
  -e "s#'/?slutt=hei'#'/forside/forslag/forrige/?slutt=hei'#" -e "s#\['naa', 'I dag', 'Du ruller#['naa', 'Slik den var', 'Du ruller#" velg/valg.js
sed -i -e 's#<a href="/"><img#<a href="/forside/forslag/forrige/"><img#' -e 's#<a href="/?slutt=hei"#<a href="/forside/forslag/forrige/?slutt=hei"#' \
  -e 's#<h3>I dag</h3>#<h3>Slik den var</h3>#' forside/forslag/index.html
```

`git diff --stat` skal vise fem linjer endret i `velg/valg.js` og to i `forside/forslag/index.html`.

## 4. Natt på Kontakt og 404

Bare med Trekkspill med natt eller Døgnet. Se på dem først med `/kontakt/?dogn=1` og `/404.html?dogn=1`. Legg til `&kl=22` for å se dem om kvelden, eller `&kl=12` midt på dagen.
Kommandoen bytter ut forslagslinjene med vanlige lenker til filene:

```
for f in kontakt/index.html 404.html; do
  sed -i -e '/<!-- Forslag: natt/d' \
    -e '/forside\/tegner\.js"/d' \
    -e "s#^<script>if (new URLSearchParams(location.search).get('dogn').*#<script src=\"/forside/trekkspill/dogn.js\"></script>\n<script src=\"/forside/trekkspill/tegner-dogn.js\"></script>#" \
    -e 's#^</head>#    <link rel="stylesheet" href="/forside/trekkspill/dogn.css">\n</head>#' $f
done
```

`git diff --stat` skal vise tre nye linjer og tre fjernede i hver fil.

## Godt å vite

- `sitemap.xml` og `robots.txt` er like. Adressene er de samme.
- Tittel, beskrivelse og adressen som deles, er med. Trekkspill har sitt eget delingsbilde, `forside/trekkspill/deling.jpg`. Døgnet beholder dagens. Noen apper husker det gamle bildet en stund.
- Uten skript vises navnet og de tre stedene som vanlig tekst med lenker. Med redusert bevegelse står trådene stille.
- Lenken til den gamle nettsiden er med. Knappene for forslagene er borte.
- `/?slutt=hei` virker etter alle tre byttene. I Døgnet kommer «hei» når man ruller ned, i Trekkspill når man velger Kontakt.
- Med natt følger sidene klokka på enheten. `/?kl=22` og `/?kl=12` viser forsiden om kvelden og om dagen. Slektstre og Huset er lyse hele døgnet.
- Sidene i `trekkspill-rot/` har ikke `noindex`, for da ville rota fått det med i kopien. De har `canonical` til forsiden i stedet.

Angre: `git revert` på commiten med byttet.
