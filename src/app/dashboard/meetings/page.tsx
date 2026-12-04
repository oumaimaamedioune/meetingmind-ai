import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import EmptyState from '@/components/EmptyState';

export default function MeetingsPage() {
  return (
    <>
      <div className="page-head">
        <h1>Mes Réunions</h1>
        <p>L'historique de vos comptes rendus : résumé, décisions et tâches de chaque réunion.</p>
      </div>
      <EmptyState icon={CalendarDays} title="Aucune réunion pour l'instant">
        <p>Importez votre première réunion depuis l'accueil pour la retrouver ici.</p>
        <Link className="btn" href="/dashboard">
          Importer une réunion
        </Link>
      </EmptyState>
    </>
  );
}
