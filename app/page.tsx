'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import ThemeCover from '@/components/ui/ThemeCover';
import { THEMES } from '@/lib/themes';

/** Page d'accueil publique */
export default function LandingPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.push('/dashboard');
  }, [user, loading, router]);

  if (loading) {
    return <div className="loading-overlay min-h-screen"><div className="spinner spinner-lg" /></div>;
  }

  return (
    <main className="landing">
      <nav className="landing-nav">
        <span className="navbar-brand">CogniScroll</span>
        <Link href="/auth/login" className="btn btn-ghost">Se connecter</Link>
      </nav>

      <section className="landing-hero">
        <h1>Une leçon <mark>au lieu</mark> d&apos;un scroll</h1>
        <p>Choisis un sujet, lis une vraie leçon de dix minutes, regarde une vidéo, puis vérifie ce que tu as retenu.</p>
        <Link href="/auth/register" className="btn btn-primary btn-lg">Créer un compte gratuit</Link>
      </section>

      <section className="themes-grid" aria-label="Les huit thèmes">
        {THEMES.map(t => <ThemeCover key={t.id} theme={t} href="/auth/register" />)}
      </section>

      <section className="landing-steps">
        <div><h2>Des sujets chaque jour</h2><p>La sélection de chaque thème change quotidiennement. Tu peux aussi demander le sujet que tu veux.</p></div>
        <div><h2>Des leçons qui creusent</h2><p>Récit, enquête, controverse, étude de cas : la forme s&apos;adapte au sujet, avec trois pistes inédites pour continuer.</p></div>
        <div><h2>Une mémoire qui dure</h2><p>Un quiz après chaque leçon, puis des cartes qui reviennent au bon moment pour ne pas oublier.</p></div>
      </section>

      <footer>
        <p className="text-sm">Les leçons sont rédigées par une IA. Vérifie les points importants dans les sources citées. © 2026 CogniScroll</p>
      </footer>
    </main>
  );
}
