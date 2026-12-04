import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MeetingMind AI',
  description:
    'Transformez vos réunions en comptes rendus structurés : résumé, décisions, tâches, responsables et échéances.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
