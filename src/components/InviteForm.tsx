'use client';

import { useActionState, useEffect, useRef } from 'react';
import { inviteMembers, type FormState } from '@/app/actions/auth';

const initial: FormState = {};

export default function InviteForm() {
  const [state, action, pending] = useActionState(inviteMembers, initial);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="form">
      <div className="field">
        <label htmlFor="emails">Emails des salariés</label>
        <textarea
          id="emails"
          name="emails"
          rows={4}
          placeholder={'salarie1@entreprise.com\nsalarie2@entreprise.com'}
          required
        />
        <span className="hint">Un email par ligne, ou séparés par des virgules.</span>
      </div>

      {state.error && <div className="alert alert-error" role="alert">{state.error}</div>}
      {state.success && <div className="alert alert-success" role="status">{state.success}</div>}

      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Ajout…' : 'Autoriser ces emails'}
      </button>
    </form>
  );
}
