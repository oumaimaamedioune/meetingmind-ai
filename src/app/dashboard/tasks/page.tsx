import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import TaskStatusSelect from '@/components/TaskStatusSelect';
import { formatDateFr, isOverdue } from '@/lib/format';
import { STATUS_LABELS, type TaskRow, type TaskStatus } from '@/lib/types';

const FILTERS: { key: 'all' | TaskStatus; label: string }[] = [
  { key: 'all', label: 'Toutes' },
  { key: 'todo', label: STATUS_LABELS.todo },
  { key: 'in_progress', label: STATUS_LABELS.in_progress },
  { key: 'done', label: STATUS_LABELS.done },
];

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { statut } = await searchParams;
  const filter = FILTERS.some((f) => f.key === statut) ? (statut as 'all' | TaskStatus) : 'all';

  await requireUser();
  const supabase = await createClient();

  const [{ data: tasks }, { data: meetings }] = await Promise.all([
    supabase.from('tasks').select('*').order('due_date', { ascending: true, nullsFirst: false }).limit(500),
    supabase.from('meetings').select('id, title'),
  ]);
  const all = (tasks ?? []) as TaskRow[];
  const titles = new Map((meetings ?? []).map((m) => [m.id as string, m.title as string]));
  const shown = filter === 'all' ? all : all.filter((t) => t.status === filter);
  const done = all.filter((t) => t.status === 'done').length;

  return (
    <>
      <div className="page-head">
        <h1>Mes Tâches</h1>
        <p>Le tableau de suivi : tâches, responsables, échéances et état d'avancement.</p>
      </div>

      <div className="card">
        <div className="filter-bar">
          <div className="filters" role="group" aria-label="Filtrer par statut">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={f.key === 'all' ? '/dashboard/tasks' : `/dashboard/tasks?statut=${f.key}`}
                className={`chip ${filter === f.key ? 'active' : ''}`}
              >
                {f.label}
              </Link>
            ))}
          </div>
          <span className="hint">
            {all.length === 0 ? '' : `${done}/${all.length} terminée${done > 1 ? 's' : ''} (${Math.round((done / all.length) * 100)} %)`}
          </span>
        </div>

        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Tâche</th>
                <th>Réunion</th>
                <th>Responsable</th>
                <th>Échéance</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--muted)', padding: '28px 10px', textAlign: 'center' }}>
                    {all.length === 0
                      ? "Aucune tâche pour l'instant. Elles apparaîtront ici après l'analyse d'une réunion."
                      : 'Aucune tâche avec ce statut.'}
                  </td>
                </tr>
              )}
              {shown.map((t) => (
                <tr key={t.id}>
                  <td>{t.description}</td>
                  <td>
                    <Link href={`/dashboard/meetings/${t.meeting_id}`}>{titles.get(t.meeting_id) ?? 'Réunion'}</Link>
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
      </div>
    </>
  );
}
