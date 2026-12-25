'use client';

import ThemeMotif from '@/components/ui/ThemeMotif';
import LoginForm from '@/components/auth/LoginForm';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import Link from 'next/link';

/**
 * Page de Connexion (Login)
 */
export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user && !loading) {
      console.log('[AUTH] Redirection car utilisateur déjà connecté');
      router.push('/dashboard');
    }
  }, [user, loading, router]);

  console.log('[AUTH] Affichage de la page Login');

  return (
    <div className="auth-page">
      <div className="auth-left" style={{ background: 'var(--theme-litterature)' }}>
        <ThemeMotif themeId="litterature" />
        <h1 className="text-4xl font-bold mb-4">Bon retour !</h1>
        <p className="text-lg">Prêt à continuer ton apprentissage avec CogniScroll ?</p>
      </div>
      <div className="auth-right">
        <LoginForm />
        <div className="mt-4 text-center">
          <p className="text-sm">
            Pas encore de compte ?{' '}
            <Link href="/auth/register" className="text-primary hover:underline font-semibold">
              Créer un compte
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
