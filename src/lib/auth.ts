import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type Role = 'admin' | 'member';

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
  company_id: string;
}

export interface CurrentUser {
  profile: Profile;
  companyName: string;
}

/**
 * Retourne l'utilisateur connecté, son profil et le nom de son entreprise.
 * Redirige vers /login si la session ou le profil est absent.
 */
export async function requireUser(): Promise<CurrentUser> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: profile } = (await supabase
    .from('profiles')
    .select('id, email, full_name, role, company_id')
    .eq('id', user.id)
    .maybeSingle()) as { data: Profile | null };

  if (!profile) redirect('/login');

  const { data: company } = (await supabase
    .from('companies')
    .select('name')
    .eq('id', profile.company_id)
    .maybeSingle()) as { data: { name: string } | null };

  return { profile, companyName: company?.name ?? '' };
}

/** Réservé au responsable : redirige les membres vers le tableau de bord. */
export async function requireAdmin(): Promise<CurrentUser> {
  const current = await requireUser();
  if (current.profile.role !== 'admin') redirect('/dashboard');
  return current;
}
