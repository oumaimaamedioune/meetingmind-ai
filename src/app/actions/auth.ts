'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth';

export interface FormState {
  error?: string;
  success?: string;
}

const emailSchema = z.string().trim().toLowerCase().email('Adresse email invalide.');

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, 'Le nom est obligatoire.').max(100),
  email: emailSchema,
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.'),
  mode: z.enum(['admin', 'member']),
  companyName: z.string().trim().max(100).optional(),
});

function signUpErrorMessage(message: string, mode: 'admin' | 'member'): string {
  // Le trigger SQL refuse la création du compte si l'email n'a pas été invité.
  if (mode === 'member' && /database error/i.test(message)) {
    return "Cet email n'est pas autorisé. Demandez à votre responsable de l'ajouter à la liste de votre entreprise.";
  }
  if (/already (been )?registered|already exists/i.test(message)) {
    return 'Un compte existe déjà avec cet email.';
  }
  if (/rate limit/i.test(message)) {
    return "Trop d'emails envoyés par Supabase (limite du plan gratuit). Réessayez plus tard.";
  }
  if (/invalid/i.test(message) && /email/i.test(message)) {
    return "Cette adresse email n'est pas acceptée. Utilisez une adresse avec un domaine réel (par exemple gmail.com).";
  }
  return message;
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get('fullName'),
    email: formData.get('email'),
    password: formData.get('password'),
    mode: formData.get('mode'),
    companyName: formData.get('companyName') || undefined,
  });

  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { fullName, email, password, mode, companyName } = parsed.data;

  if (mode === 'admin' && (!companyName || companyName.length < 2)) {
    return { error: "Le nom de l'entreprise est obligatoire." };
  }

  const supabase = await createClient();
  const metadata = {
    full_name: fullName,
    signup_mode: mode,
    company_name: companyName ?? null,
  };

  // Mode développement : si la clé serveur est configurée, le compte est créé déjà confirmé,
  // sans envoyer d'email (aucune limite d'envoi). Le trigger SQL contrôle toujours l'autorisation.
  const admin = createAdminClient();
  if (admin) {
    const { error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (createError) return { error: signUpErrorMessage(createError.message, mode) };

    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
    if (loginError) {
      return { success: 'Compte créé. Vous pouvez maintenant vous connecter depuis la page Connexion.' };
    }
    redirect('/dashboard');
  }

  // Mode normal : inscription avec email de confirmation.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${siteUrl}/auth/callback`, data: metadata },
  });

  if (error) return { error: signUpErrorMessage(error.message, mode) };

  if (data.session) redirect('/dashboard');

  return { success: 'Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse, puis connectez-vous.' };
}

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Le mot de passe est obligatoire.'),
});

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (/email not confirmed/i.test(error.message)) {
      return { error: "Votre email n'est pas encore confirmé. Consultez votre boîte mail." };
    }
    return { error: 'Email ou mot de passe incorrect.' };
  }

  redirect('/dashboard');
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

/* ---------- Gestion des salariés (responsable uniquement) ---------- */

export async function inviteMembers(_prev: FormState, formData: FormData): Promise<FormState> {
  const { profile } = await requireAdmin();

  const raw = String(formData.get('emails') ?? '');
  const candidates = Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  if (candidates.length === 0) return { error: 'Saisissez au moins une adresse email.' };

  const invalid = candidates.filter((e) => !emailSchema.safeParse(e).success);
  if (invalid.length > 0) return { error: `Adresse(s) invalide(s) : ${invalid.join(', ')}` };

  const supabase = await createClient();
  const { error } = await supabase.from('invitations').insert(
    candidates.map((email) => ({
      email,
      company_id: profile.company_id,
      invited_by: profile.id,
    })),
  );

  if (error) {
    if (error.code === '23505') {
      return {
        error:
          'Au moins un de ces emails est déjà invité ou déjà rattaché à une entreprise. Aucun email n\'a été ajouté.',
      };
    }
    return { error: "Impossible d'ajouter ces emails. Réessayez." };
  }

  revalidatePath('/dashboard/team');
  return { success: `${candidates.length} email(s) ajouté(s). Ces salariés peuvent maintenant créer leur compte.` };
}

export async function removeInvitation(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  if (!z.string().uuid().safeParse(id).success) return;

  const supabase = await createClient();
  await supabase.from('invitations').delete().eq('id', id);
  revalidatePath('/dashboard/team');
}
