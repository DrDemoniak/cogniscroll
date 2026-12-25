'use client';

import AuthGuard from '@/components/layout/AuthGuard';
import Navbar from '@/components/layout/Navbar';
import ThemeCover from '@/components/ui/ThemeCover';
import { useAuth } from '@/lib/auth-context';
import { THEMES } from '@/lib/themes';

/** Catalogue des thèmes */
export default function LearnCatalogPage() {
  const { userProfile } = useAuth();

  return (
    <AuthGuard>
      <Navbar />
      <div className="page-wrapper">
        <main className="page-content">
          <div className="page-header">
            <h1>Que veux-tu apprendre ?</h1>
            <p>Huit thèmes, et une nouvelle sélection de sujets chaque jour.</p>
          </div>
          <div className="themes-grid">
            {THEMES.map(t => <ThemeCover key={t.id} theme={t} href={`/learn/${t.id}`} lessonCount={userProfile?.themeProgress?.[t.id]} />)}
          </div>
        </main>
      </div>
    </AuthGuard>
  );
}
