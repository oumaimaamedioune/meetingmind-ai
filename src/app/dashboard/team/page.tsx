import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { removeInvitation } from '@/app/actions/auth';
import InviteForm from '@/components/InviteForm';

interface Member {
  id: string;
  email: string;
  full_name: string | null;
  role: 'admin' | 'member';
}

interface Invitation {
  id: string;
  email: string;
  status: 'pending' | 'accepted';
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '')).toUpperCase();
}

export default async function TeamPage() {
  const { profile, companyName } = await requireUser();
  const isAdmin = profile.role === 'admin';
  const supabase = await createClient();

  const { data: members } = (await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('company_id', profile.company_id)
    .order('created_at')) as { data: Member[] | null };

  // Les invitations ne sont lisibles que par le responsable (règle RLS)
  const { data: invitations } = isAdmin
    ? ((await supabase
        .from('invitations')
        .select('id, email, status')
        .eq('company_id', profile.company_id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })) as { data: Invitation[] | null })
    : { data: null };

  const membersCard = (
    <div className="card">
      <h2 style={{ fontSize: 18 }}>Membres ({members?.length ?? 0})</h2>
      <table className="table">
        <tbody>
          {(members ?? []).map((m) => (
            <tr key={m.id}>
              <td>
                <div className="member-cell">
                  <div className="avatar">{initialsOf(m.full_name ?? m.email)}</div>
                  <div>
                    {m.full_name ?? m.email}
                    <br />
                    <span className="hint">{m.email}</span>
                  </div>
                </div>
              </td>
              <td style={{ textAlign: 'right' }}>
                <span className={`badge ${m.role === 'admin' ? 'badge-violet' : ''}`}>
                  {m.role === 'admin' ? 'Responsable' : 'Membre'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  if (!isAdmin) {
    return (
      <>
        <div className="page-head">
          <h1>Mon Entreprise</h1>
          <p>{companyName} : les membres de votre équipe.</p>
        </div>
        {membersCard}
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <h1>Mon Entreprise</h1>
        <p>
          {companyName} : seuls les emails de cette liste peuvent créer un compte et rejoindre votre entreprise.
        </p>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 style={{ fontSize: 18 }}>Ajouter des salariés</h2>
          <InviteForm />
        </div>

        <div className="stack">
          {membersCard}

          <div className="card">
            <h2 style={{ fontSize: 18 }}>En attente d'inscription ({invitations?.length ?? 0})</h2>
            {(invitations ?? []).length === 0 ? (
              <p className="hint">Aucune invitation en attente.</p>
            ) : (
              <table className="table">
                <tbody>
                  {(invitations ?? []).map((i) => (
                    <tr key={i.id}>
                      <td>{i.email}</td>
                      <td style={{ textAlign: 'right' }}>
                        <form action={removeInvitation}>
                          <input type="hidden" name="id" value={i.id} />
                          <button className="btn btn-danger" type="submit">
                            Retirer
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
