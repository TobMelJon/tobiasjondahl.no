/*
 * Koble slektstreet til Supabase.
 *
 * Finn verdiene i Supabase → Project Settings → API:
 *   - Project URL        → SUPABASE_URL
 *   - anon / public key  → SUPABASE_ANON_KEY
 *
 * Anon-nøkkelen er laget for å ligge åpent i nettleseren. Det er
 * tilgangsreglene i supabase/oppsett.sql som beskytter dataene.
 *
 * Står feltene tomme, kjører siden i demo-modus: alt lagres bare i
 * nettleseren din, og ingen andre ser det.
 */
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
