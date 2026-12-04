'use client';

import { useActionState, useState } from 'react';
import { ArrowRight, Building2, Mail, User } from 'lucide-react';
import { signUp, type FormState } from '@/app/actions/auth';
import PasswordInput from './PasswordInput';

const initial: FormState = {};

export default function SignupForm() {
  const [state, action, pending] = useActionState(signUp, initial);
  const [mode, setMode] = useState<'admin' | 'member'>('admin');

  return (
    <form action={action} className="form">
      <div className="segmented" role="radiogroup" aria-label="Type de compte">
        <label>
          <input type="radio" name="mode" value="admin" checked={mode === 'admin'} onChange={() => setMode('admin')} />
          <span>Je suis responsable</span>
        </label>
        <label>
          <input type="radio" name="mode" value="member" checked={mode === 'member'} onChange={() => setMode('member')} />
          <span>Je suis salarié</span>
        </label>
      </div>

      {mode === 'admin' ? (
        <div className="field">
          <label htmlFor="companyName">Nom de l'entreprise</label>
          <div className="input-wrap">
            <Building2 className="lead" size={18} />
            <input id="companyName" name="companyName" placeholder="Ex. TechNova" required minLength={2} maxLength={100} />
          </div>
          <span className="hint">Vous pourrez ensuite ajouter les emails de vos salariés.</span>
        </div>
      ) : (
        <p className="hint" style={{ margin: 0 }}>
          Utilisez l'adresse email que votre responsable a ajoutée. Sinon, la création du compte sera refusée.
        </p>
      )}

      <div className="field">
        <label htmlFor="fullName">Nom complet</label>
        <div className="input-wrap">
          <User className="lead" size={18} />
          <input id="fullName" name="fullName" autoComplete="name" placeholder="Votre nom et prénom" required minLength={2} />
        </div>
      </div>

      <div className="field">
        <label htmlFor="email">Adresse email</label>
        <div className="input-wrap">
          <Mail className="lead" size={18} />
          <input id="email" name="email" type="email" autoComplete="email" placeholder="votre@email.com" required />
        </div>
      </div>

      <div className="field">
        <label htmlFor="password">Mot de passe</label>
        <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} placeholder="8 caractères minimum" />
      </div>

      {state.error && (
        <div className="alert alert-error" role="alert">
          {state.error}
        </div>
      )}
      {state.success && (
        <div className="alert alert-success" role="status">
          {state.success}
        </div>
      )}

      <button className="btn btn-block" type="submit" disabled={pending}>
        {pending ? 'Création…' : 'Créer mon compte'} {!pending && <ArrowRight size={18} />}
      </button>
    </form>
  );
}
