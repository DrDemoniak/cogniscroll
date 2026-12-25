'use client';

/**
 * components/features/DailyChallengeBanner.tsx
 * Widget "Défi du Jour" affiché sur le Dashboard.
 * - Sujet déterministe par date (même pour tous les utilisateurs)
 * - Compte à rebours jusqu'à minuit
 * - XP doublé si complété
 * - États : non commencé / en cours / terminé
 */

import { apiError, errorMessage } from '@/lib/ai-errors';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/Toast';
import { getTodayChallenge, saveTodayChallenge, startLesson } from '@/lib/firestore';
import {
  getDailyTopic,
  getSecondsUntilMidnight,
  formatCountdown,
  getTodayDateStr,
} from '@/lib/daily-challenge';
import { XP_REWARDS } from '@/lib/gamification';
import type { DailyChallenge } from '@/lib/types';

export default function DailyChallengeBanner() {
  const { user } = useAuth();
  const router = useRouter();
  const { addToast } = useToast();

  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(true);
  const [generatingLesson, setGeneratingLesson] = useState(false);
  const [countdown, setCountdown] = useState(getSecondsUntilMidnight());

  // Infos du défi du jour (déterministes par date)
  const today = getTodayDateStr();
  const dailyTopic = getDailyTopic(today);
  const xpPotential = XP_REWARDS.LESSON_READ * 2; // XP doublé pour le défi

  // ── Chargement de l'état du défi ─────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    async function load() {
      console.log('[DAILY_CHALLENGE] Chargement état du défi pour:', user!.uid);
      setLoadingChallenge(true);
      try {
        const existing = await getTodayChallenge(user!.uid);
        setChallenge(existing);
      } catch (err) {
        console.error('[DAILY_CHALLENGE] Erreur chargement:', err);
      } finally {
        setLoadingChallenge(false);
      }
    }
    load();
  }, [user]);

  // ── Compte à rebours jusqu'à minuit ──────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown(getSecondsUntilMidnight());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // ── Lancer le défi ───────────────────────────────────────────────────
  const handleStartChallenge = useCallback(async () => {
    if (!user || generatingLesson) return;
    console.log('[DAILY_CHALLENGE] Lancement du défi:', dailyTopic.topic);
    setGeneratingLesson(true);

    try {
      // 1. Génération de la leçon via l'API
      const res = await fetch('/api/generate-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme: dailyTopic.themeName,
          topic: dailyTopic.topic,
          themeId: dailyTopic.themeId,
        }),
      });
      if (!res.ok) throw await apiError(res, 'Erreur lors du lancement du défi. Réessaie !');
      const { lesson } = await res.json();

      // 2. Sauvegarde en Firestore (statut in_progress)
      const savedId = await startLesson(user.uid, {
        theme: dailyTopic.themeId,
        topic: lesson.topic,
        content: lesson,
        isFavorite: false,
      } as any);

      // 3. Mise à jour de l'état du défi en Firestore
      await saveTodayChallenge(user.uid, {
        themeId: dailyTopic.themeId,
        topic: dailyTopic.topic,
        lessonId: savedId,
        status: 'in_progress',
      });

      // 4. Stockage en sessionStorage pour la page leçon
      sessionStorage.setItem('currentLesson', JSON.stringify(lesson));
      sessionStorage.setItem('currentLessonId', savedId);
      sessionStorage.setItem('isFavorite', 'false');
      sessionStorage.setItem('lessonStatus', 'in_progress');
      sessionStorage.setItem('isChallenge', 'true'); // Flag défi du jour → XP x2
      sessionStorage.removeItem('customQuizQuestions');

      console.log('[DAILY_CHALLENGE] Leçon générée, ID:', savedId);
      addToast('Défi du jour commencé ! XP x2 si tu le termines.', 'xp');
      router.push(`/learn/${dailyTopic.themeId}/lesson`);
    } catch (err) {
      console.error('[DAILY_CHALLENGE] Erreur génération:', err);
      addToast(errorMessage(err, 'Erreur lors du lancement du défi. Réessaie !'), 'error');
    } finally {
      setGeneratingLesson(false);
    }
  }, [user, dailyTopic, generatingLesson, router, addToast]);

  // ── Reprendre le défi en cours ───────────────────────────────────────
  const handleResumeChallenge = useCallback(() => {
    if (!challenge?.lessonId) return;
    console.log('[DAILY_CHALLENGE] Reprise du défi, lessonId:', challenge.lessonId);
    sessionStorage.setItem('isChallenge', 'true');
    sessionStorage.setItem('currentLessonId', challenge.lessonId);
    sessionStorage.setItem('lessonStatus', 'in_progress');
    router.push(`/learn/${challenge.themeId}/lesson`);
  }, [challenge, router]);

  if (loadingChallenge) return null; // Pas de flash de chargement

  // ── Rendu ─────────────────────────────────────────────────────────────
  const isCompleted = challenge?.status === 'completed';
  const isInProgress = challenge?.status === 'in_progress';

  return (
    <section className="challenge">
      <div>
        <p className="text-muted">Défi du jour, {dailyTopic.themeName}</p>
        <h2>{dailyTopic.topic}</h2>
        {isCompleted ? (
          <p>
            Terminé{challenge?.quizScore !== undefined && ` avec ${challenge.quizScore} % au quiz`}, +{challenge?.xpEarned || 0} XP. Un autre défi t&apos;attend demain.
          </p>
        ) : (
          <p>
            XP doublés, jusqu&apos;à {xpPotential * 2}. Encore <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCountdown(countdown)}</span>
          </p>
        )}
      </div>
      {!isCompleted && (
        <button className="btn btn-primary" onClick={isInProgress ? handleResumeChallenge : handleStartChallenge} disabled={generatingLesson}>
          {generatingLesson ? 'La leçon s\'écrit...' : isInProgress ? 'Reprendre le défi' : 'Relever le défi'}
        </button>
      )}
    </section>
  );
}
