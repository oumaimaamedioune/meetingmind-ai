import { requireUser } from '@/lib/auth';

const ROW_HEAD = { color: 'var(--muted)', fontWeight: 400, fontSize: 14, background: 'transparent' } as const;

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
              <th scope="row" style={{ ...ROW_HEAD, width: 150 }}>Nom</th>
              <td>{profile.full_name ?? '—'}</td>
            </tr>
            <tr>
              <th scope="row" style={ROW_HEAD}>Email</th>
              <td>{profile.email}</td>
            </tr>
            <tr>
              <th scope="row" style={ROW_HEAD}>Entreprise</th>
              <td>{companyName}</td>
            </tr>
            <tr>
              <th scope="row" style={{ ...ROW_HEAD, borderBottom: 'none' }}>Rôle</th>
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
