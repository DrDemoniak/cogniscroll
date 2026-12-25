'use client';

/**
 * app/share/[shareId]/page.tsx
 * Page publique de lecture d'une leçon partagée.
 * Accessible sans compte. Affiche la leçon en lecture seule
 * avec un bandeau CTA pour inciter à l'inscription.
 */

import React from 'react';
import LessonSectionView from '@/components/features/LessonBody';
import LessonVideo from '@/components/features/LessonVideo';
import ThemeMotif from '@/components/ui/ThemeMotif';
import { getThemeById } from '@/lib/themes';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { getSharedLesson, incrementShareViewCount } from '@/lib/firestore';
import type { SharedLesson } from '@/lib/types';

export default function SharedLessonPage() {
  const params = useParams<{ shareId: string }>();
  const shareId = params.shareId;

  const [lesson, setLesson] = useState<SharedLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // ── Chargement de la leçon partagée ────────────────────────────────────
  useEffect(() => {
    async function load() {
      if (!shareId) return;
      console.log('[SHARE] Chargement leçon partagée:', shareId);
      try {
        const data = await getSharedLesson(shareId);
        if (!data) {
          setNotFound(true);
          return;
        }
        setLesson(data);
        // Incrémenter le compteur de vues en arrière-plan
        incrementShareViewCount(shareId);
      } catch (err) {
        console.error('[SHARE] Erreur chargement:', err);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [shareId]);

  // ── Chargement ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 16,
        background: 'var(--background, #0d0d0d)',
      }}>
        <div style={{ width: 40, height: 40, border: '3px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--primary, #7c3aed)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <span style={{ color: '#888', fontSize: '0.9rem' }}>Chargement de la leçon...</span>
      </div>
    );
  }

  // ── Non trouvé ──────────────────────────────────────────────────────────
  if (notFound || !lesson) {
    return (
      <main className="empty-state min-h-screen">
        <h1>Leçon introuvable</h1>
        <p>Ce lien de partage n&apos;existe pas ou a expiré.</p>
        <Link href="/" className="btn btn-primary">Découvrir CogniScroll</Link>
      </main>
    );
  }

  const { lessonContent: lc } = lesson;
  const theme = getThemeById(lesson.theme) ?? getThemeById(lc.theme);

  return (
    <main className="landing" style={{ maxWidth: 860 }}>
      <nav className="landing-nav">
        <Link href="/" className="navbar-brand">CogniScroll</Link>
        <Link href="/auth/register" className="btn btn-primary btn-sm">S&apos;inscrire</Link>
      </nav>

      <article>
        <header className="lesson-cover" style={{ background: theme?.gradient ?? 'var(--primary)', marginBottom: 'var(--space-10)' }}>
          <ThemeMotif themeId={theme?.id ?? ''} />
          <p className="lesson-cover-meta">{theme?.name ?? lc.theme}</p>
          <h1>{lc.title}</h1>
          <p className="lesson-cover-meta">{lc.estimatedMinutes} min de lecture, niveau {lc.difficulty}</p>
        </header>

        <div className="lesson-prose">
          {lc.sections.map((section, i) => (
            <React.Fragment key={i}>
              <LessonSectionView section={section} />
              {i === 0 && lc.videos && lc.videos.length > 0 && <LessonVideo videos={lc.videos} />}
            </React.Fragment>
          ))}
          {lc.didYouKnow && <aside className="did-you-know"><h2>Le saviez-vous ?</h2><p>{lc.didYouKnow}</p></aside>}
          {lc.summary && <section className="lesson-summary"><h2>En résumé</h2><p>{lc.summary}</p></section>}
        </div>
      </article>

      <section className="lesson-axes" style={{ marginBottom: 'var(--space-16)' }}>
        <h2>Envie de continuer ?</h2>
        <p>Crée un compte gratuit pour faire le quiz, explorer d&apos;autres axes et choisir tes propres sujets.</p>
        <Link href="/auth/register" className="btn btn-primary btn-lg">Créer un compte gratuit</Link>
      </section>
    </main>
  );
}
