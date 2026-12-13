import Link from 'next/link';
import { CalendarDays, FileAudio, FileText, Video } from 'lucide-react';
import EmptyState from '@/components/EmptyState';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { formatDateFr } from '@/lib/format';
import type { MeetingRow } from '@/lib/types';

type ListedMeeting = Pick<MeetingRow, 'id' | 'title' | 'meeting_date' | 'source_type' | 'created_by' | 'created_at'>;

function SourceIcon({ type }: { type: string }) {
  if (type === 'video') return <Video size={16} />;
  if (type === 'text') return <FileText size={16} />;
  return <FileAudio size={16} />;
}

export default async function MeetingsPage() {
  await requireUser();
  const supabase = await createClient();

  const [{ data: meetings }, { data: tasks }, { data: decisions }, { data: people }] = await Promise.all([
    supabase
      .from('meetings')
      .select('id, title, meeting_date, source_type, created_by, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('tasks').select('meeting_id, status'),
    supabase.from('decisions').select('meeting_id'),
    supabase.from('profiles').select('id, full_name, email'),
  ]);

  const list = (meetings ?? []) as ListedMeeting[];
  const authors = new Map((people ?? []).map((p) => [p.id as string, (p.full_name || p.email) as string]));
  const taskCount = new Map<string, { total: number; done: number }>();
  for (const t of tasks ?? []) {
    const c = taskCount.get(t.meeting_id as string) ?? { total: 0, done: 0 };
    c.total += 1;
    if (t.status === 'done') c.done += 1;
    taskCount.set(t.meeting_id as string, c);
  }
  const decisionCount = new Map<string, number>();
  for (const d of decisions ?? []) {
    decisionCount.set(d.meeting_id as string, (decisionCount.get(d.meeting_id as string) ?? 0) + 1);
  }

  return (
    <>
      <div className="page-head">
        <h1>Mes Réunions</h1>
        <p>L'historique de vos comptes rendus : résumé, décisions et tâches de chaque réunion.</p>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Aucune réunion pour l'instant">
          <p>Importez votre première réunion depuis l'accueil pour la retrouver ici.</p>
          <Link className="btn" href="/dashboard">
            Importer une réunion
          </Link>
        </EmptyState>
      ) : (
        <div className="card">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Réunion</th>
                  <th>Date</th>
                  <th>Ajoutée par</th>
                  <th>Décisions</th>
                  <th>Tâches</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => {
                  const c = taskCount.get(m.id) ?? { total: 0, done: 0 };
                  return (
                    <tr key={m.id}>
                      <td>
                        <Link href={`/dashboard/meetings/${m.id}`} className="meeting-link">
                          <SourceIcon type={m.source_type} /> {m.title}
                        </Link>
                      </td>
                      <td>{formatDateFr(m.meeting_date ?? m.created_at)}</td>
                      <td>{authors.get(m.created_by) ?? '—'}</td>
                      <td>{decisionCount.get(m.id) ?? 0}</td>
                      <td>
                        {c.done}/{c.total} terminée{c.done > 1 ? 's' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
