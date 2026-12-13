'use client';

import { useState, useTransition } from 'react';
import { updateTaskStatus } from '@/app/actions/meetings';
import { STATUS_LABELS, type TaskStatus } from '@/lib/types';

export default function TaskStatusSelect({ id, status }: { id: string; status: TaskStatus }) {
  const [value, setValue] = useState<TaskStatus>(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function change(next: TaskStatus) {
    const previous = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const result = await updateTaskStatus(id, next);
      if (!result.ok) {
        setValue(previous);
        setError(result.error);
      }
    });
  }

  return (
    <>
      <select
        className={`status-select st-${value}`}
        value={value}
        disabled={pending}
        aria-label="Statut de la tâche"
        onChange={(e) => change(e.target.value as TaskStatus)}
      >
        {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </select>
      {error && <div className="hint" style={{ color: 'var(--danger)' }}>{error}</div>}
    </>
  );
}
