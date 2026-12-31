// Velger datakilde. ?demo gir alltid eksempelhuset. Ellers Supabase, med samme prosjekt og innlogging som slektstreet.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../slektstre/config.js';

export const vilHaDemo = () => new URLSearchParams(location.search).has('demo');

export async function lagApi() {
  if (vilHaDemo() || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    const { DemoApi } = await import('./api-demo.js');
    return new DemoApi();
  }
  const { SupabaseApi } = await import('./api-supabase.js');
  await lastSkript(new URL('../../slektstre/vendor/supabase.js', import.meta.url).href);
  // Innloggingen skjer bare med koden i e-posten. Siden leser derfor aldri en innlogging fra adressen
  // (detectSessionInUrl: false), så en lenke utenfra ikke kan bytte hvem som er logget inn i nettleseren.
  return new SupabaseApi(window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  }));
}

function lastSkript(src) {
  return new Promise((ok, feil) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => feil(new Error('Får ikke lastet innloggingen. Sjekk nettet og prøv igjen.'));
    document.head.appendChild(s);
  });
}
