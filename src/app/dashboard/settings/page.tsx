import { requireUser } from '@/lib/auth';

export default async function SettingsPage() {
  const { profile, companyName } = await requireUser();

  return (
    <>
      <div className="page-head">
        <h1>Paramètres</h1>
        <p>Les informations de votre compte.</p>
      </div>

      <div className="card" style={{ maxWidth: 560 }}>
        <table className="table">
          <tbody>
            <tr>
              <td style={{ color: 'var(--muted)', width: 150 }}>Nom</td>
              <td>{profile.full_name ?? '—'}</td>
            </tr>
            <tr>
              <td style={{ color: 'var(--muted)' }}>Email</td>
              <td>{profile.email}</td>
            </tr>
            <tr>
              <td style={{ color: 'var(--muted)' }}>Entreprise</td>
              <td>{companyName}</td>
            </tr>
            <tr>
              <td style={{ color: 'var(--muted)' }}>Rôle</td>
              <td>
                <span className="badge">{profile.role === 'admin' ? 'Administrateur' : 'Membre'}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
