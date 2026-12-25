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
      addToast('⚡ Défi du jour commencé ! XP x2 si tu le termines.', 'xp');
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
    <div
      className="card"
      style={{
        background: isCompleted
          ? 'linear-gradient(135deg, oklch(0.35 0.08 145), oklch(0.28 0.06 160))'
          : `linear-gradient(135deg, oklch(0.28 0.12 55), oklch(0.22 0.1 35))`,
        border: isCompleted
          ? '1px solid oklch(0.55 0.18 145 / 0.5)'
          : '1px solid oklch(0.55 0.2 55 / 0.4)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Bandeau "COMPLÉTÉ" */}
      {isCompleted && (
        <div style={{
          position: 'absolute', top: 12, right: 12,
          background: 'oklch(0.55 0.2 145)',
          color: '#fff', padding: '2px 10px', borderRadius: 999,
          fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em',
        }}>
          TERMINÉ ✓
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        <span style={{ fontSize: '1.8rem' }}>⚡</span>
        <div>
          <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'oklch(0.75 0.18 55)', fontWeight: 700 }}>
            Défi du Jour
          </div>
          <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            {dailyTopic.emoji} {dailyTopic.topic}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        {/* Thème */}
        <span style={{
          background: 'oklch(0.25 0.05 55 / 0.6)', border: '1px solid oklch(0.4 0.1 55 / 0.4)',
          padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', color: 'oklch(0.8 0.1 55)',
        }}>
          {dailyTopic.themeName}
        </span>

        {/* XP potentiel */}
        {!isCompleted && (
          <span style={{
            background: 'oklch(0.3 0.15 55 / 0.5)', border: '1px solid oklch(0.55 0.2 55 / 0.4)',
            padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', color: 'oklch(0.9 0.2 55)',
            fontWeight: 700,
          }}>
            ⚡ +{xpPotential} XP × 2
          </span>
        )}

        {/* Score si complété */}
        {isCompleted && challenge?.quizScore !== undefined && (
          <span style={{
            background: 'oklch(0.3 0.1 145 / 0.5)',
            padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', color: 'oklch(0.85 0.15 145)',
          }}>
            Score quiz : {challenge.quizScore}% · +{challenge.xpEarned || 0} XP
          </span>
        )}
      </div>

      {/* Compte à rebours */}
      {!isCompleted && (
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
          ⏱ Expire dans <strong style={{ color: 'oklch(0.8 0.18 55)', fontVariantNumeric: 'tabular-nums' }}>{formatCountdown(countdown)}</strong>
        </div>
      )}

      {/* Bouton d'action */}
      {!isCompleted && (
        <button
          className="btn btn-primary"
          onClick={isInProgress ? handleResumeChallenge : handleStartChallenge}
          disabled={generatingLesson}
          style={{ width: '100%', justifyContent: 'center', gap: 8 }}
        >
          {generatingLesson ? (
            <>
              <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
              Génération de ton défi...
            </>
          ) : isInProgress ? (
            '▶ Reprendre mon défi'
          ) : (
            '⚡ Relever le défi'
          )}
        </button>
      )}

      {isCompleted && (
        <div style={{ textAlign: 'center', color: 'oklch(0.75 0.15 145)', fontSize: '0.85rem', fontWeight: 600 }}>
          🏆 Tu as relevé le défi d'aujourd'hui ! Reviens demain pour un nouveau défi.
        </div>
      )}
    </div>
  );
}
