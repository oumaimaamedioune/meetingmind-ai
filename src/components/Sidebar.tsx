'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, CalendarDays, House, LogOut, Rocket, Settings, SquareCheck, type LucideIcon } from 'lucide-react';
import Logo from './Logo';
import { signOut } from '@/app/actions/auth';

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

const items: Item[] = [
  { href: '/dashboard', label: 'Accueil', icon: House, exact: true },
  { href: '/dashboard/meetings', label: 'Mes Réunions', icon: CalendarDays },
  { href: '/dashboard/tasks', label: 'Mes Tâches', icon: SquareCheck },
  { href: '/dashboard/team', label: 'Mon Entreprise', icon: Building2 },
  { href: '/dashboard/settings', label: 'Paramètres', icon: Settings },
];

export default function Sidebar({
  displayName,
  initials,
  roleLabel,
}: {
  displayName: string;
  initials: string;
  roleLabel: string;
}) {
  const pathname = usePathname();

  return (
    <aside className="sidebar">
      <div className="side-brand">
        <Logo light href="/dashboard" />
        <div className="tag">Capture • Analyse • Organisez</div>
      </div>

      <nav className="side-nav" aria-label="Navigation de l'application">
        {items.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link key={href} href={href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
              <Icon size={20} /> {label}
            </Link>
          );
        })}
        <div className="side-sep" />
        <form action={signOut}>
          <button type="submit">
            <LogOut size={20} /> Déconnexion
          </button>
        </form>
      </nav>

      <div className="side-spacer" />

      <div className="side-promo">
        <Rocket size={34} />
        <strong>Boostez votre productivité !</strong>
        <span>Laissez l'IA s'occuper du reste.</span>
      </div>

      <div className="side-user">
        <div className="avatar">{initials}</div>
        <div className="who">
          <span>{displayName}</span>
          <span className="role">{roleLabel}</span>
        </div>
      </div>
    </aside>
  );
}
