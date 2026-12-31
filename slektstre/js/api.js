// Velger datakilde. ?demo gir alltid det oppdiktede treet. Ellers Supabase hvis config.js er fylt ut, og demo-modus hvis ikke.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { DemoApi } from './api-demo.js';
import { SupabaseApi } from './api-supabase.js';
import { vilHaDemo } from './lager.js';

export async function lagApi() {
  if (!vilHaDemo() && SUPABASE_URL && SUPABASE_ANON_KEY) {
    await lastSkript(new URL('../vendor/supabase.js', import.meta.url).href);
    // Innloggingen skjer bare med koden i e-posten. Siden leser derfor aldri en innlogging fra adressen
    // (detectSessionInUrl: false). Ellers kunne en lenke utenfra byttet hvem som er logget inn i nettleseren,
    // og neste invitasjon som ble åpnet der, ville gått til feil bruker.
    return new SupabaseApi(window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    }));
  }
  return new DemoApi();
}

/**
 * Fortellingene på tvers av slekta, som en liste av { id, nr, tittel, ingress, bilde, bildefokus, tekst, personer, steder, fra, til }.
 * Er lista tom, viser siden verken meny eller lenker.
 */
export async function fortellinger(api) {
  if (!api.erDemo) return api.hentFortellinger();
  return (await import('./demo-fortellinger.js')).DEMO_FORTELLINGER;
}

function lastSkript(src) {
  return new Promise((ok, feil) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => feil(new Error('Kunne ikke laste Supabase-klienten'));
    document.head.appendChild(s);
  });
}
