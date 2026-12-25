'use client';

/**
 * app/learn/[theme]/page.tsx
 * Page d'un thème : sujets du jour, sujet libre et leçons déjà commencées.
 */

import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthGuard from '@/components/layout/AuthGuard';
import Navbar from '@/components/layout/Navbar';
import Icon from '@/components/ui/Icon';
import ThemeMotif from '@/components/ui/ThemeMotif';
import { useToast } from '@/components/ui/Toast';
import { apiError, errorMessage } from '@/lib/ai-errors';
import { useAuth } from '@/lib/auth-context';
import { getLessonsByTheme, startLesson } from '@/lib/firestore';
import { getThemeById } from '@/lib/themes';
import { useDailyTopics } from '@/lib/use-daily-topics';
import type { SavedLesson } from '@/lib/types';

export default function ThemePage({ params }: { params: Promise<{ theme: string }> }) {
  const { theme: themeId } = use(params);
  const theme = getThemeById(themeId);
  const router = useRouter();
  const { user } = useAuth();
  const { addToast } = useToast();
  const { topics, setTopics, loading: topicsLoading } = useDailyTopics(theme);

  const [generating, setGenerating] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [lessons, setLessons] = useState<SavedLesson[]>([]);
  const [lessonsLoading, setLessonsLoading] = useState(true);

  useEffect(() => {
    if (!user || !theme) return;
    getLessonsByTheme(user.uid, theme.id)
      .then(setLessons)
      .catch(err => console.error('[THEME] Erreur historique:', err))
      .finally(() => setLessonsLoading(false));
  }, [user, theme]);

  const generateLesson = useCallback(async (topic: string) => {
    if (!theme) return;
    setGenerating(topic);
    try {
      const res = await fetch('/api/generate-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: theme.name, topic, themeId: theme.id }),
      });
      if (!res.ok) throw await apiError(res, 'Erreur lors de la génération. Réessaie !');
      const { lesson } = await res.json();

      const savedId = user
        ? await startLesson(user.uid, { theme: theme.id, topic: lesson.topic, content: lesson, isFavorite: false } as any)
        : '';

      sessionStorage.setItem('currentLesson', JSON.stringify(lesson));
      sessionStorage.setItem('currentLessonId', savedId);
      sessionStorage.setItem('isFavorite', 'false');
      sessionStorage.setItem('lessonStatus', 'in_progress');
      // Restes de la leçon précédente : questions du chat et mode défi
      sessionStorage.removeItem('customQuizQuestions');
      sessionStorage.removeItem('isChallenge');
      router.push(`/learn/${theme.id}/lesson`);
    } catch (err) {
      console.error('[THEME] Erreur génération:', err);
      addToast(errorMessage(err, 'Erreur lors de la génération. Réessaie !'), 'error');
      setGenerating(null);
    }
  }, [theme, user, router, addToast]);

  if (!theme) {
    return (
      <AuthGuard>
        <Navbar />
        <div className="page-wrapper">
          <div className="empty-state">
            <h1>Thème introuvable</h1>
            <button className="btn btn-primary" onClick={() => router.push('/learn')}>Retour au catalogue</button>
          </div>
        </div>
      </AuthGuard>
    );
  }

  const doneTopics = lessons.map(l => l.topic || l.content?.topic || '');
  const isDone = (t: string) => doneTopics.some(d => d.toLowerCase() === t.toLowerCase());
  const fresh = topics.filter(t => !isDone(t));

  const refreshTopics = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/generate-topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ themeName: theme.name, doneTopics: [...doneTopics, ...topics] }),
      });
      if (!res.ok) throw await apiError(res, 'Impossible de trouver de nouveaux sujets. Réessaie.');
      const data = await res.json();
      if (Array.isArray(data.topics) && data.topics.length > 0) setTopics(data.topics);
    } catch (err) {
      console.error('[THEME] Erreur sujets:', err);
      addToast(errorMessage(err, 'Impossible de trouver de nouveaux sujets. Réessaie.'), 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const openLesson = (lesson: SavedLesson) => {
    sessionStorage.setItem('currentLesson', JSON.stringify(lesson.content));
    sessionStorage.setItem('currentLessonId', lesson.id);
    sessionStorage.setItem('isFavorite', String(lesson.isFavorite));
    sessionStorage.setItem('lessonStatus', lesson.status || 'completed');
    sessionStorage.removeItem('isChallenge');
    router.push(`/learn/${theme.id}/lesson`);
  };

  return (
    <AuthGuard>
      <Navbar />
      <div className="page-wrapper">
        {generating && (
          <div className="modal-backdrop">
            <div className="modal" role="status" style={{ textAlign: 'center' }}>
              <div className="spinner spinner-lg" style={{ margin: '0 auto' }} />
              <h2>{generating}</h2>
              <p>Ta leçon s&apos;écrit. Compte une vingtaine de secondes.</p>
            </div>
          </div>
        )}

        <main className="page-content" style={{ maxWidth: 900 }}>
          <header className="theme-hero" style={{ background: theme.gradient }}>
            <ThemeMotif themeId={theme.id} />
            <h1>{theme.name}</h1>
            <p>{theme.description}</p>
            <button className="btn btn-cover" disabled={fresh.length === 0}
              onClick={() => generateLesson(fresh[Math.floor(Math.random() * fresh.length)])}>
              Choisis pour moi
            </button>
          </header>

          <section>
            <div className="section-head">
              <h2>Les sujets du jour</h2>
              <button className="btn btn-ghost btn-sm" onClick={refreshTopics} disabled={refreshing || topicsLoading}>
                <Icon name="refresh" size={16} /> {refreshing ? 'Recherche...' : "D'autres sujets"}
              </button>
            </div>
            {topicsLoading ? (
              <div className="loading-overlay"><div className="spinner" /><span>Choix des sujets du jour...</span></div>
            ) : (
              <ul className="topic-list">
                {topics.map(t => (
                  <li key={t}>
                    <button className={isDone(t) ? 'is-done' : ''} onClick={() => generateLesson(t)}>
                      {t} {isDone(t) ? <small>Déjà lu</small> : <Icon name="send" size={16} />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section style={{ marginBottom: 'var(--space-12)' }}>
            <h2 style={{ marginBottom: 'var(--space-4)' }}>Un autre sujet en tête ?</h2>
            <form style={{ display: 'flex', gap: 'var(--space-2)' }}
              onSubmit={e => { e.preventDefault(); if (customTopic.trim()) generateLesson(customTopic.trim()); }}>
              <input className="form-input" value={customTopic} maxLength={160} onChange={e => setCustomTopic(e.target.value)}
                aria-label="Sujet libre" placeholder={`Ce que tu veux, en lien avec ${theme.name.toLowerCase()}`} />
              <button className="btn btn-primary" disabled={!customTopic.trim()}>Créer la leçon</button>
            </form>
          </section>

          <section>
            <div className="section-head"><h2>Tes leçons</h2></div>
            {lessonsLoading ? (
              <div className="loading-overlay"><div className="spinner" /></div>
            ) : lessons.length === 0 ? (
              <p>Tes leçons de {theme.name.toLowerCase()} apparaîtront ici.</p>
            ) : (
              <ul className="topic-list">
                {lessons.map(l => (
                  <li key={l.id}>
                    <button onClick={() => openLesson(l)}>
                      {l.content?.title || l.topic}
                      <small>{l.status === 'in_progress' ? 'En cours' : `${l.content?.estimatedMinutes ?? 5} min`}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>
    </AuthGuard>
  );
}
