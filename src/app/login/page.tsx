import Link from 'next/link';
import AuthShell from '@/components/AuthShell';
import LoginForm from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <AuthShell
      active="login"
      title="Bienvenue ! 👋"
      subtitle="Connectez-vous à votre compte pour accéder à vos réunions"
      footer={
        <>
          Pas encore de compte ? <Link href="/signup">Créer un compte</Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
