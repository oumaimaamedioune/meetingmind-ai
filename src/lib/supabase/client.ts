import { createBrowserClient } from '@supabase/ssr';

/** Client Supabase côté navigateur : sert uniquement à lire le jeton de connexion de l'utilisateur. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
