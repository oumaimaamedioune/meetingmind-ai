import Link from 'next/link';
import { LogIn, UserPlus, Mic, FileText, SquareCheck, Users } from 'lucide-react';
import Logo from './Logo';

export default function AuthShell({
  active,
  title,
  subtitle,
  children,
  footer,
}: {
  active: 'login' | 'signup';
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <aside className="auth-art">
          <div className="art-stage" aria-hidden="true">
            <div className="art-tile" style={{ left: 0, top: 18 }}>
              <FileText size={26} />
            </div>
            <div className="art-tile" style={{ right: 20, top: 0 }}>
              <SquareCheck size={26} />
            </div>
            <div className="art-tile" style={{ right: 0, top: 120 }}>
              <Users size={26} />
            </div>
            <div className="art-core">
              <Mic size={58} />
            </div>
          </div>
          <Logo light href="/" />
          <p className="tagline">Connecter • Analyser • Agir</p>
        </aside>

        <section className="auth-panel">
          <div className="auth-head">
            <Logo href="/" />
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>

          <nav className="tabs" aria-label="Connexion ou inscription">
            <Link href="/login" className={active === 'login' ? 'active' : ''}>
              <LogIn size={16} /> Connexion
            </Link>
            <Link href="/signup" className={active === 'signup' ? 'active' : ''}>
              <UserPlus size={16} /> Inscription
            </Link>
          </nav>

          {children}

          <p className="auth-foot">{footer}</p>
        </section>
      </div>
    </main>
  );
}
