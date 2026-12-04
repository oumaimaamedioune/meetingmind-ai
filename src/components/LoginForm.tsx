'use client';

import { useActionState } from 'react';
import { ArrowRight, Mail } from 'lucide-react';
import { signIn, type FormState } from '@/app/actions/auth';
import PasswordInput from './PasswordInput';

const initial: FormState = {};

export default function LoginForm() {
  const [state, action, pending] = useActionState(signIn, initial);

  return (
    <form action={action} className="form">
      <div className="field">
        <label htmlFor="email">Adresse email</label>
        <div className="input-wrap">
          <Mail className="lead" size={18} />
          <input id="email" name="email" type="email" autoComplete="email" placeholder="votre@email.com" required />
        </div>
      </div>

      <div className="field">
        <label htmlFor="password">Mot de passe</label>
        <PasswordInput id="password" name="password" autoComplete="current-password" />
      </div>

      {state.error && (
        <div className="alert alert-error" role="alert">
          {state.error}
        </div>
      )}

      <button className="btn btn-block" type="submit" disabled={pending}>
        {pending ? 'Connexion…' : 'Se connecter'} {!pending && <ArrowRight size={18} />}
      </button>
    </form>
  );
}
