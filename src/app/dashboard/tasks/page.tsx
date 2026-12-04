export default function TasksPage() {
  return (
    <>
      <div className="page-head">
        <h1>Mes Tâches</h1>
        <p>Le tableau de suivi : tâches, responsables, échéances et état d'avancement.</p>
      </div>
      <div className="card">
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Tâche</th>
                <th>Réunion</th>
                <th>Responsable</th>
                <th>Échéance</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={5} style={{ color: 'var(--muted)', padding: '28px 10px', textAlign: 'center' }}>
                  Aucune tâche pour l'instant. Elles apparaîtront ici après l'analyse d'une réunion.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
