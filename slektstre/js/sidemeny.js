// Historier, steder og tidslinje: adressene, og lenkene mellom dem øverst på hver side.
import { h } from './hjelp.js';

export const SIDER = [['historier', 'Historier'], ['steder', 'Steder'], ['tidslinje', 'Tidslinje']];
export const adresse = (side, sted = '') => `#/${side}${sted ? `/${encodeURIComponent(sted)}` : ''}`;

/** Lenkene til de andre sidene */
export const sidemeny = (valgt) => h('nav', { class: 'mag-meny', 'aria-label': 'Historier, steder og tidslinje' },
  SIDER.filter(([n]) => n !== valgt).map(([n, navn]) => h('a', { href: adresse(n) }, navn)));
