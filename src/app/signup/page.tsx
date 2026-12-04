import Link from 'next/link';
import AuthShell from '@/components/AuthShell';
import SignupForm from '@/components/SignupForm';

export default function SignupPage() {
  return (
    <AuthShell
      active="signup"
      title="Créer un compte"
      subtitle="Rejoignez MeetingMind AI en quelques secondes"
      footer={
        <>
          Déjà un compte ? <Link href="/login">Se connecter</Link>
        </>
      }
    >
      <SignupForm />
    </AuthShell>
  );
}
