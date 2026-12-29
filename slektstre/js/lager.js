// ?demo i adressen åpner det oppdiktede treet, uten innlogging. Det som huskes i nettleseren, får egne nøkler der,
// så eksempelet og det ekte treet aldri ser hverandres.
export const vilHaDemo = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
const demo = vilHaDemo();
export const nokkel = (navn) => (demo ? `demo.${navn}` : navn);
/** Adressen til siden slik den deles med andre, med «?demo» når det er eksempelet */
export const delingsadresse = () => `${location.origin}${location.pathname}${demo ? '?demo' : ''}`;
