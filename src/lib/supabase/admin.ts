import { createClient } from '@supabase/supabase-js';

/**
 * Client Supabase "administrateur" : UNIQUEMENT côté serveur (Server Actions).
 *
 * Il utilise la clé secrète (SUPABASE_SERVICE_ROLE_KEY) qui contourne les règles RLS.
 * Cette clé ne doit JAMAIS commencer par NEXT_PUBLIC_, ni être committée, ni être partagée.
 *
 * Rôle ici : créer un compte déjà confirmé, sans envoyer d'email de confirmation
 * (le plan gratuit de Supabase limite l'envoi à 2 emails par heure).
 *
 * Retourne null si la clé n'est pas configurée : l'application utilise alors
 * l'inscription classique avec email de confirmation.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
