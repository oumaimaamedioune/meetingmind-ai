import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CircleCheck, FileText, SquareCheck } from 'lucide-react';
import DeleteMeetingButton from '@/components/DeleteMeetingButton';
import TaskStatusSelect from '@/components/TaskStatusSelect';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { formatDateFr, isOverdue } from '@/lib/format';
import type { DecisionRow, MeetingRow, TaskRow } from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MeetingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  await requireUser();
  const supabase = await createClient();

  const { data: meeting } = (await supabase.from('meetings').select('*').eq('id', id).maybeSingle()) as {
    data: MeetingRow | null;
  };
  if (!meeting) notFound();

  const [{ data: decisions }, { data: tasks }] = await Promise.all([
    supabase.from('decisions').select('*').eq('meeting_id', id).order('position'),
    supabase.from('tasks').select('*').eq('meeting_id', id).order('created_at'),
  ]);
  const decisionList = (decisions ?? []) as DecisionRow[];
  const taskList = (tasks ?? []) as TaskRow[];

  return (
    <>
      <Link href="/dashboard/meetings" className="back-link">
        <ArrowLeft size={16} /> Toutes mes réunions
      </Link>

      <div className="page-head detail-head">
        <div>
          <h1>{meeting.title}</h1>
          <p>
            {formatDateFr(meeting.meeting_date ?? meeting.created_at)}
            {meeting.file_name ? ` · ${meeting.file_name}` : ''}
          </p>
        </div>
        <DeleteMeetingButton id={meeting.id} />
      </div>

      <section className="card" style={{ marginBottom: 20 }}>
        <div className="summary-box">
          <div className="icon-circle">
            <FileText size={24} />
          </div>
          <div>
            <h3>Résumé de la réunion</h3>
            <p>{meeting.summary || 'Aucun résumé.'}</p>
          </div>
        </div>

        <h3 className="block-title">
          <span className="dot dot-violet">
            <CircleCheck size={16} />
          </span>
          Décisions prises
        </h3>
        {decisionList.length === 0 ? (
          <div className="placeholder-line">Aucune décision enregistrée.</div>
        ) : (
          <ul className="decision-list">
            {decisionList.map((d) => (
              <li key={d.id}>
                <span>{d.text}</span>
                {d.quote && <q className="quote">{d.quote}</q>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" style={{ marginBottom: 20 }}>
        <h3 className="block-title" style={{ marginTop: 0 }}>
          <span className="dot dot-green">
            <SquareCheck size={16} />
          </span>
          Tâches
        </h3>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Responsable</th>
                <th>Échéance</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {taskList.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--muted)', padding: '22px 10px' }}>
                    Aucune tâche enregistrée.
                  </td>
                </tr>
              )}
              {taskList.map((t) => (
                <tr key={t.id}>
                  <td>
                    {t.description}
                    {t.quote && <q className="quote">{t.quote}</q>}
                  </td>
                  <td>{t.assignee_name || <span className="muted">Non précisé</span>}</td>
                  <td>
                    {t.due_date ? formatDateFr(t.due_date) : <span className="muted">Non précisée</span>}
                    {isOverdue(t.due_date, t.status) && <span className="badge badge-warn late">En retard</span>}
                  </td>
                  <td>
                    <TaskStatusSelect id={t.id} status={t.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <details className="card transcript">
        <summary>Voir la transcription complète</summary>
        <pre>{meeting.transcript || 'Transcription non conservée.'}</pre>
      </details>
    </>
  );
}
