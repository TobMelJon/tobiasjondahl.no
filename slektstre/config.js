/*
 * Koble slektstreet til Supabase.
 *
 * Finn verdiene i Supabase → Project Settings → API Keys:
 *   - Project URL                          → SUPABASE_URL
 *   - Publishable key (sb_publishable_…)   → SUPABASE_ANON_KEY
 *     (den gamle «anon public»-nøkkelen virker også så lenge Supabase støtter den)
 *
 * Denne nøkkelen er laget for å ligge åpent i nettleseren. Det er
 * tilgangsreglene i supabase/oppsett.sql som beskytter dataene.
 * Bruk aldri Secret key / service_role her.
 *
 * Står feltene tomme, kjører siden i demo-modus: alt lagres bare i
 * nettleseren din, og ingen andre ser det.
 */
export const SUPABASE_URL = 'https://kvmichllncvhpwudbhxd.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_x4sC3riVlZgMp9PHgPzHGw_ZcIj47Mb';
