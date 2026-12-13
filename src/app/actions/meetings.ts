'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth';

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

// Les champs vides venant des formulaires deviennent null.
const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const dateField = z.preprocess(
  emptyToNull,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isRealDate, 'Date invalide.')
    .nullable(),
);

const saveSchema = z.object({
  title: z.string().trim().min(1, 'Donnez un titre à la réunion.').max(200),
  meeting_date: dateField,
  file_name: z.preprocess(emptyToNull, z.string().max(300).nullable()),
  source_type: z.enum(['video', 'audio', 'text']),
  transcript: z.string().max(400_000),
  summary: z.string().trim().max(20_000),
  decisions: z
    .array(
      z.object({
        text: z.string().trim().min(1, 'Une décision est vide.').max(1000),
        quote: z.string().max(2000),
      }),
    )
    .max(100),
  tasks: z
    .array(
      z.object({
        description: z.string().trim().min(1, 'Une tâche est sans description.').max(1000),
        assignee_name: z.preprocess(emptyToNull, z.string().trim().max(120).nullable()),
        due_date: dateField,
        quote: z.string().max(2000),
      }),
    )
    .max(200),
});

export type SaveMeetingInput = z.input<typeof saveSchema>;

/** Enregistre une réunion validée par l'utilisateur, avec ses décisions et ses tâches. */
export async function saveMeeting(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Données invalides.' };
  }
  const data = parsed.data;
  const { profile } = await requireUser();
  const supabase = await createClient();

  const { data: meeting, error } = await supabase
    .from('meetings')
    .insert({
      company_id: profile.company_id,
      created_by: profile.id,
      title: data.title,
      meeting_date: data.meeting_date,
      file_name: data.file_name,
      source_type: data.source_type,
      transcript: data.transcript,
      summary: data.summary,
      status: 'validated',
    })
    .select('id')
    .single();

  if (error || !meeting) {
    return { ok: false, error: "Impossible d'enregistrer la réunion. Réessayez dans un instant." };
  }

  const base = { meeting_id: meeting.id as string, company_id: profile.company_id };

  const decisionRows = data.decisions.map((d, i) => ({
    ...base,
    text: d.text,
    quote: d.quote,
    position: i,
  }));
  const taskRows = data.tasks.map((t) => ({
    ...base,
    description: t.description,
    assignee_name: t.assignee_name,
    due_date: t.due_date,
    quote: t.quote,
  }));

  const failures: boolean[] = [];
  if (decisionRows.length) failures.push(!!(await supabase.from('decisions').insert(decisionRows)).error);
  if (taskRows.length) failures.push(!!(await supabase.from('tasks').insert(taskRows)).error);

  if (failures.some(Boolean)) {
    // On ne garde jamais une réunion à moitié enregistrée.
    await supabase.from('meetings').delete().eq('id', meeting.id);
    return { ok: false, error: "L'enregistrement des décisions ou des tâches a échoué. Rien n'a été conservé." };
  }

  revalidatePath('/dashboard', 'layout');
  return { ok: true, id: meeting.id as string };
}

const statusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['todo', 'in_progress', 'done']),
});

export async function updateTaskStatus(id: string, status: string): Promise<ActionResult> {
  const parsed = statusSchema.safeParse({ id, status });
  if (!parsed.success) return { ok: false, error: 'Statut invalide.' };
  await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('tasks')
    .update({ status: parsed.data.status })
    .eq('id', parsed.data.id)
    .select('id');

  if (error || !data?.length) return { ok: false, error: 'Mise à jour impossible.' };
  revalidatePath('/dashboard', 'layout');
  return { ok: true };
}

export async function deleteMeeting(id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Réunion introuvable.' };
  await requireUser();
  const supabase = await createClient();

  // La sécurité (auteur ou responsable) est appliquée par les règles RLS de la base.
  const { data, error } = await supabase.from('meetings').delete().eq('id', id).select('id');
  if (error || !data?.length) {
    return { ok: false, error: "Suppression refusée : seul l'auteur ou le responsable peut supprimer cette réunion." };
  }
  revalidatePath('/dashboard', 'layout');
  return { ok: true };
}
