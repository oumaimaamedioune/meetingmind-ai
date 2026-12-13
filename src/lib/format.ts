/** Date du jour au format AAAA-MM-JJ, dans le fuseau de l'utilisateur. */
export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** « 2026-12-11 » devient « 11/12/2026 ». */
export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** Une tâche est en retard si son échéance est passée et qu'elle n'est pas terminée. */
export function isOverdue(due: string | null, status: string): boolean {
  return !!due && status !== 'done' && due < todayISO();
}
