'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteMeeting } from '@/app/actions/meetings';

export default function DeleteMeetingButton({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    if (!window.confirm('Supprimer cette réunion, ses décisions et ses tâches ? Cette action est définitive.')) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteMeeting(id);
      if (result.ok) router.push('/dashboard/meetings');
      else setError(result.error);
    });
  }

  return (
    <div>
      <button type="button" className="btn btn-danger" onClick={remove} disabled={pending}>
        <Trash2 size={15} /> Supprimer
      </button>
      {error && <div className="alert alert-error" style={{ marginTop: 8 }}>{error}</div>}
    </div>
  );
}
