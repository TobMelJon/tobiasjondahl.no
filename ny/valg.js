// Hvilken skrift de store ordene har. Mens vi prøver oss fram, velges den med ?skrift=1, 2 eller 3 i adressen. Bare den som er valgt, lastes.
//   1 Anybody         bred og tung (standard)
//   2 Science Gothic  firkantet, med mye karakter
//   3 Roboto Serif    seriffer med stor forskjell på tykt og tynt
document.write(`<script src="${document.currentScript.getAttribute('src').replace('valg.js', '')}bokstaver-${{ 2: 'science-gothic', 3: 'roboto-serif' }[new URLSearchParams(location.search).get('skrift')] || 'anybody'}.js"><\/script>`);
