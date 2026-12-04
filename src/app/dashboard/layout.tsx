import { Building2, Search } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import Sidebar from '@/components/Sidebar';

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
  return (first + last).toUpperCase();
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { profile, companyName } = await requireUser();
  const displayName = profile.full_name ?? profile.email;
  const roleLabel = profile.role === 'admin' ? 'Administrateur' : 'Membre';

  return (
    <div className="app-shell">
      <Sidebar displayName={displayName} initials={getInitials(displayName)} roleLabel={roleLabel} />

      <div className="app-main">
        <div className="topbar">
          <div className="searchbox">
            <Search size={18} />
            <input
              type="search"
              placeholder="Rechercher une réunion… (bientôt disponible)"
              disabled
              aria-label="Rechercher une réunion"
            />
          </div>
          <div className="topbar-right">
            <span className="company-chip">
              <Building2 size={18} /> {companyName}
            </span>
          </div>
        </div>
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
