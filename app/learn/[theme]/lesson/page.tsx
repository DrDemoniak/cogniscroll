'use client';

/**
 * app/learn/[theme]/lesson/page.tsx
 * Lecteur de leçon : récupère la leçon depuis sessionStorage, gère la complétion et le passage au quiz.
 * 
 * Fix double comptage : si currentLessonId est déjà défini au chargement,
 * la leçon a déjà été sauvegardée → on skip la sauvegarde.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AuthGuard from '@/components/layout/AuthGuard';
import Navbar from '@/components/layout/Navbar';
import LessonReader from '@/components/features/LessonReader';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/Toast';
import { saveLesson, completeLesson, updateLessonContent, addXP, unlockBadges, recordDailyStats, toggleFavorite, saveTodayChallenge } from '@/lib/firestore';
import { checkNewBadges, getBadgeById, XP_REWARDS } from '@/lib/gamification';
import type { LessonContent } from '@/lib/types';

export default function LessonPage() {
  const router = useRouter();
  const params = useParams<{ theme: string }>();
  const { user, userProfile, refreshProfile } = useAuth();
  const { addToast } = useToast();

  const [lessonData,  setLessonData]  = useState<LessonContent | null>(null);
  const [lessonId,    setLessonId]    = useState<string>('');
  const [isFavorite,  setIsFavorite]  = useState(false);
  // isCompleted = true dès le mount si la leçon était déjà sauvegardée et COMPLÉTÉE
  const [isCompleted, setIsCompleted] = useState(false);
  // Mode défi du jour : XP doublé
  const [isChallenge, setIsChallenge] = useState(false);

  // ── Chargement depuis sessionStorage ──────────────────────────────────
  useEffect(() => {
    const stored       = sessionStorage.getItem('currentLesson');
    const storedId     = sessionStorage.getItem('currentLessonId') || '';
    const storedFav    = sessionStorage.getItem('isFavorite') === 'true';
    const lessonStatus = sessionStorage.getItem('lessonStatus');

    if (!stored) {
      console.warn('[LESSON] Pas de leçon en session, redirection');
      router.push('/learn');
      return;
    }

    console.log('[LESSON] Leçon chargée. ID existant:', storedId || '(nouveau)');
    setLessonData(JSON.parse(stored));
    setLessonId(storedId);
    setIsFavorite(storedFav);
    setIsChallenge(sessionStorage.getItem('isChallenge') === 'true');

    if (lessonStatus === 'completed') {
      console.log('[LESSON] Leçon déjà complétée, on marque isCompleted=true pour bloquer la fraude XP');
      setIsCompleted(true);
    }
  }, [router]);

  // ── Enrichissement de la leçon (vidéo trouvée, axe exploré) ──────────────
  const lessonRef = useRef<LessonContent | null>(null);
  useEffect(() => { lessonRef.current = lessonData; }, [lessonData]);

  const handlePatch = useCallback((patch: (l: LessonContent) => LessonContent) => {
    if (!lessonRef.current) return;
    const next = patch(lessonRef.current);
    lessonRef.current = next;
    setLessonData(next);
    sessionStorage.setItem('currentLesson', JSON.stringify(next));
    if (user && lessonId) {
      updateLessonContent(user.uid, lessonId, next).catch(err => console.error('[LESSON] Erreur mise à jour:', err));
    }
  }, [user, lessonId]);

  // ── Toggle favori (sauvegarde en Firestore) ────────────────────────────
  const handleFavoriteToggle = useCallback(async () => {
    if (!user || !lessonId) {
      // Pas encore sauvegardée : juste un toggle local
      setIsFavorite(f => !f);
      return;
    }
    const newValue = !isFavorite;
    setIsFavorite(newValue);
    sessionStorage.setItem('isFavorite', String(newValue));
    try {
      await toggleFavorite(user.uid, lessonId, newValue);
      addToast(newValue ? 'Ajouté aux favoris' : 'Retiré des favoris', 'success');
      console.log('[LESSON] Favori mis à jour:', newValue);
    } catch (err) {
      console.error('[LESSON] Erreur toggle favori:', err);
      addToast('Erreur lors de la mise à jour des favoris', 'error');
      setIsFavorite(f => !f); // rollback
    }
  }, [user, lessonId, isFavorite, addToast]);

  // ── Complétion de la leçon ─────────────────────────────────────────────
  const handleLessonComplete = useCallback(async () => {
    if (!user || !lessonData || isCompleted) return;

    console.log('[LESSON] Leçon complétée, sauvegarde en cours...');
    setIsCompleted(true);

    try {
      // 1. Sauvegarde Firestore
      if (lessonId) {
        await completeLesson(user.uid, lessonId, params.theme);
        console.log('[LESSON] Statut passé à completed pour ID:', lessonId);
      } else {
        const savedId = await saveLesson(user.uid, {
          theme: params.theme,
          topic: lessonData.topic,
          content: lessonData,
          isFavorite: false,
        } as any);
        setLessonId(savedId);
        sessionStorage.setItem('currentLessonId', savedId);
        console.log('[LESSON] Nouvelle leçon sauvegardée avec ID:', savedId);
      }
      sessionStorage.setItem('lessonStatus', 'completed');

      // 2. XP + stats quotidiennes (doublé si mode challenge)
      const xpAmount = isChallenge ? XP_REWARDS.LESSON_READ * 2 : XP_REWARDS.LESSON_READ;
      await addXP(user.uid, xpAmount);
      await recordDailyStats(user.uid, xpAmount);

      // 3. Si mode challenge : mise à jour du défi en Firestore
      if (isChallenge) {
        console.log('[LESSON] Mode challenge détecté — sauvegarde du défi');
        await saveTodayChallenge(user.uid, {
          status: 'in_progress', // serà completed après le quiz
          lessonId,
          xpEarned: xpAmount,
        });
      }

      // 4. Refresh profil puis badges
      await refreshProfile();

      if (userProfile) {
        const newBadgeIds = checkNewBadges({
          ...userProfile,
          totalLessonsCompleted: userProfile.totalLessonsCompleted + 1,
          xp: userProfile.xp + xpAmount,
        });
        if (newBadgeIds.length > 0) {
          await unlockBadges(user.uid, newBadgeIds);
          newBadgeIds.forEach(id => {
            const b = getBadgeById(id);
            addToast(`Badge débloqué : ${b?.name || id}`, 'badge');
          });
        }
      }

      addToast(
        isChallenge
          ? `+${xpAmount} XP — Défi du jour : leçon terminée !`
          : `+${xpAmount} XP — Leçon terminée !`,
        'xp'
      );
    } catch (err) {
      console.error('[LESSON] Erreur complétion:', err);
      addToast('Erreur lors de la sauvegarde', 'error');
      setIsCompleted(false); // Permet de réessayer
    }
  }, [user, lessonData, isCompleted, isChallenge, params.theme, userProfile, refreshProfile, addToast]);

  // ── Passage au quiz ────────────────────────────────────────────────────
  const handleGoToQuiz = useCallback(() => {
    if (!lessonData) return;
    // Les axes explorés entrent dans le quiz, qui passe alors de 4 à 6 questions
    const explored = (lessonData.axes ?? []).flatMap(a => a.sections ?? []);
    sessionStorage.setItem('quizLesson', JSON.stringify({
      lessonId,
      lessonTitle: lessonData.title,
      lessonSummary: lessonData.summary,
      lessonSections: [...lessonData.sections, ...explored],
      theme: params.theme,
      count: explored.length > 0 ? 6 : 4,
    }));
    router.push('/quiz');
  }, [lessonData, lessonId, params.theme, router]);

  // ── Rendu de chargement ────────────────────────────────────────────────
  if (!lessonData) {
    return (
      <div className="loading-overlay min-h-screen">
        <div className="spinner spinner-lg" />
        <span style={{ color: 'var(--text-muted)' }}>Chargement de la leçon...</span>
      </div>
    );
  }

  return (
    <AuthGuard>
      <Navbar />
      <div className="page-wrapper">
        <main className="page-content" style={{ maxWidth: 860, margin: '0 auto' }}>
          <LessonReader
            lesson={lessonData}
            themeId={params.theme}
            lessonId={lessonId}
            isFavorite={isFavorite}
            isCompleted={isCompleted}
            onFavoriteToggle={handleFavoriteToggle}
            onComplete={handleLessonComplete}
            onQuiz={handleGoToQuiz}
            onPatch={handlePatch}
          />
        </main>
      </div>
    </AuthGuard>
  );
}
