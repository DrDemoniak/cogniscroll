'use client';

/**
 * components/features/LessonReader.tsx
 * Lecteur complet de fiche de connaissance avec :
 * - Barre de progression scroll-driven
 * - Images Pexels contextuelles
 * - Sources citées avec liens cliquables
 * - Lien YouTube pour approfondir
 * - Audio Google Cloud TTS (Play/Stop)
 * - Toggle favoris
 * - Bouton "Aller plus loin" (génère un approfondissement)
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import LessonChatbot from './LessonChatbot';
import { useRouter, useParams } from 'next/navigation';
import { LessonContent } from '@/lib/types';
import { shareLesson } from '@/lib/firestore';
import { useAuth } from '@/lib/auth-context';

interface PexelsImage {
  url: string;
  thumb: string;
  alt: string;
  credit: string;
  creditUrl: string;
}

interface Source {
  title: string;
  url: string;
}

interface LessonReaderProps {
  lesson: LessonContent & {
    images?: PexelsImage[];
    sources?: Source[];
    youtubeQuery?: string;
  };
  lessonId: string;
  isFavorite: boolean;
  onFavoriteToggle: () => void;
  onComplete: () => void;
  onGoFurtherUnlocked?: () => void;
}

export default function LessonReader({
  lesson,
  lessonId,
  isFavorite,
  onFavoriteToggle,
  onComplete,
  onGoFurtherUnlocked,
}: LessonReaderProps) {
  const router  = useRouter();
  const params  = useParams<{ theme: string }>();
  const { user } = useAuth();

  const [scrollProgress, setScrollProgress] = useState(0);
  const [isPlaying,      setIsPlaying]      = useState(false);
  const [audioLoading,   setAudioLoading]   = useState(false);
  const [goFurtherLoading, setGoFurtherLoading] = useState(false);
  // Mode challenge : badge spécial + XP x2 géré par la page parente
  const [isChallenge,    setIsChallenge]    = useState(false);
  // Partage de leçon
  const [shareLoading,   setShareLoading]   = useState(false);
  const [shareUrl,       setShareUrl]       = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // ── Détection mode challenge ───────────────────────────────────────────
  useEffect(() => {
    setIsChallenge(sessionStorage.getItem('isChallenge') === 'true');
  }, [lessonId]);

  // ── Barre de progression scroll ─────────────────────────────────────────
  useEffect(() => {
    const handleScroll = () => {
      const scrollPx    = document.documentElement.scrollTop;
      const winHeightPx = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (winHeightPx > 0) setScrollProgress((scrollPx / winHeightPx) * 100);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [lessonId]);

  // ── Cleanup audio au démontage ─────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      // Révoquer le Blob URL pour libérer la mémoire
      if (audioBlobUrlRef.current) {
        URL.revokeObjectURL(audioBlobUrlRef.current);
        audioBlobUrlRef.current = null;
      }
    };
  }, []);

  // ── Audio TTS Google ────────────────────────────────────────────────────
  const audioBlobUrlRef = useRef<string | null>(null); // Pour révoquer proprement le Blob URL

  const handleAudioToggle = useCallback(async () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      return;
    }

    if (audioRef.current?.src && !isPlaying) {
      audioRef.current.play();
      setIsPlaying(true);
      return;
    }

    setAudioLoading(true);

    // BUG 6 FIX — Tronquer à 4800 chars pour ne pas dépasser la limite TTS de 5000 octets
    const MAX_TTS_CHARS = 4800;
    const rawText = [
      lesson.title + '.',
      ...lesson.sections.flatMap(s => [s.title + '.', s.content]),
      'Le saviez-vous ? ' + lesson.didYouKnow,
      'En résumé : ' + lesson.summary,
    ].join(' ');
    const text = rawText.length > MAX_TTS_CHARS
      ? rawText.slice(0, MAX_TTS_CHARS) + '...'
      : rawText;

    if (rawText.length > MAX_TTS_CHARS) {
      console.warn('[LESSON_READER] Texte tronqué pour TTS:', rawText.length, '→', MAX_TTS_CHARS, 'chars');
    }

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error(`TTS ${res.status}`);
      const { audioContent } = await res.json();

      const byteChars   = atob(audioContent);
      const byteNumbers = Array.from(byteChars).map(c => c.charCodeAt(0));
      const blob        = new Blob([new Uint8Array(byteNumbers)], { type: 'audio/mp3' });

      // BUG 2 FIX — Révoquer l'ancienne Blob URL avant d'en créer une nouvelle
      if (audioBlobUrlRef.current) {
        URL.revokeObjectURL(audioBlobUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      audioBlobUrlRef.current = url;

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => setIsPlaying(false);
      audio.onerror = () => setIsPlaying(false);
      await audio.play();
      setIsPlaying(true);
    } catch (err) {
      console.error('[LESSON_READER] Erreur TTS:', err);
      // Pas d'alert() — trop intrusif. Un log suffit, l'utilisateur voit que ça ne marche pas.
    } finally {
      setAudioLoading(false);
    }
  }, [isPlaying, lesson]);

  const [deeperSections, setDeeperSections] = useState<any[] | null>(null);
  const [isDeeperExpanded, setIsDeeperExpanded] = useState(false);

  // ── Bouton "Aller plus loin" ────────────────────────────────────────────
  const handleGoFurther = useCallback(async () => {
    if (isDeeperExpanded) {
      // Toggle
      setIsDeeperExpanded(false);
      return;
    }

    if (deeperSections) {
      setIsDeeperExpanded(true);
      if (onGoFurtherUnlocked) onGoFurtherUnlocked();
      return;
    }

    if (goFurtherLoading) return;
    setGoFurtherLoading(true);
    console.log('[LESSON_READER] Chargement approfondissement déroulant pour:', lesson.topic);

    try {
      // BUG 14 FIX — Inclure un résumé de la leçon actuelle pour éviter les redondances
      const currentLessonContext = [
        `Résumé déjà couvert : ${lesson.summary}`,
        `Sections déjà traitées : ${lesson.sections.map(s => s.title).join(', ')}`,
      ].join('\n');

      const res = await fetch('/api/generate-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme: lesson.theme,
          topic: `${lesson.topic} — aspects avancés non couverts par : "${lesson.title}"`,
          themeId: lesson.theme,
          mode: 'approfondi',
          context: currentLessonContext, // contexte pour éviter redondances
        }),
      });
      if (!res.ok) throw new Error('API error');
      const { lesson: deeperData } = await res.json();

      if (deeperData?.sections) {
        setDeeperSections(deeperData.sections);
        setIsDeeperExpanded(true);
        console.log('[LESSON_READER] Approfondissement déroulé avec succès');
        if (onGoFurtherUnlocked) onGoFurtherUnlocked();
      }
    } catch (err) {
      console.error('[LESSON_READER] Erreur go further:', err);
      alert('Impossible de charger l\'approfondissement. Réessaie.');
    } finally {
      setGoFurtherLoading(false);
    }
  }, [lesson, goFurtherLoading, deeperSections, isDeeperExpanded, onGoFurtherUnlocked]);

  // ── Lien YouTube ────────────────────────────────────────────────────────
  const youtubeUrl = (lesson as any).youtubeQuery
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent((lesson as any).youtubeQuery)}`
    : null;

  const images: PexelsImage[]  = (lesson as any).images  || [];
  const sources: Source[]      = (lesson as any).sources || [];

  return (
    <div className="lesson-reader">

      {/* ── Barre de progression ── */}
      <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: 4, zIndex: 100, background: 'var(--surface-secondary)' }}>
        <div style={{ width: `${scrollProgress}%`, height: '100%', background: 'linear-gradient(90deg, var(--primary), var(--secondary))', transition: 'width 0.1s linear' }} />
      </div>

      {/* ── Header ── */}
      <div className="lesson-header" style={{ marginBottom: 'var(--space-8)' }}>
        <h1 style={{ marginBottom: 'var(--space-4)', lineHeight: 1.3 }}>{lesson.title}</h1>

        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-5)' }}>
          <span className="badge badge-surface">⏱️ {lesson.estimatedMinutes} min</span>
          <span className="badge badge-surface">💪 {lesson.difficulty}</span>
          <span className="badge badge-primary">📚 {lesson.theme}</span>
          {/* Badge défi du jour */}
          {isChallenge && (
            <span style={{
              background: 'linear-gradient(135deg, oklch(0.55 0.22 55), oklch(0.45 0.2 35))',
              color: '#fff', padding: '2px 12px', borderRadius: 999,
              fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.04em',
            }}>
              ⚡ Défi du Jour · XP ×2
            </span>
          )}
        </div>

        {/* Image principale (1ère image) */}
        {images[0] && (
          <div style={{ borderRadius: 'var(--radius-xl)', overflow: 'hidden', marginBottom: 'var(--space-6)', position: 'relative' }}>
            <img
              src={images[0].url}
              alt={images[0].alt}
              style={{ width: '100%', height: 'auto', display: 'block' }}
              loading="lazy"
            />
            <a
              href={images[0].creditUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ position: 'absolute', bottom: 8, right: 10, fontSize: '0.7rem', color: 'rgba(255,255,255,0.7)', textDecoration: 'none', background: 'rgba(0,0,0,0.4)', padding: '2px 6px', borderRadius: 4 }}
            >
              📷 {images[0].credit} / Pexels
            </a>
          </div>
        )}

        {/* Contrôles */}
        <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <button onClick={onFavoriteToggle} className="btn btn-secondary">
            {isFavorite ? '❤️ Retirer des favoris' : '🤍 Favoris'}
          </button>
          <button onClick={handleAudioToggle} className={`btn ${isPlaying ? 'btn-primary' : 'btn-secondary'}`} disabled={audioLoading} style={{ minWidth: 130 }}>
            {audioLoading ? '⏳ Génération...' : isPlaying ? '⏹️ Arrêter' : '🔊 Écouter'}
          </button>
          {/* Bouton Partager */}
          <button
            className="btn btn-secondary"
            disabled={shareLoading}
            onClick={async () => {
              if (!user) return;
              if (shareUrl) { setShowShareModal(true); return; }
              setShareLoading(true);
              console.log('[LESSON_READER] Partage de la leçon:', lesson.title);
              try {
                const id = await shareLesson(lesson, user.uid, lesson.theme);
                const url = `${window.location.origin}/share/${id}`;
                setShareUrl(url);
                setShowShareModal(true);
              } catch (err) {
                console.error('[LESSON_READER] Erreur partage:', err);
              } finally {
                setShareLoading(false);
              }
            }}
          >
            {shareLoading ? '⏳...' : '📤 Partager'}
          </button>
        </div>

        {/* Modale de partage */}
        {showShareModal && shareUrl && (
          <div
            style={{
              position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              zIndex: 1000, padding: 'var(--space-4)',
            }}
            onClick={() => setShowShareModal(false)}
          >
            <div
              className="card"
              style={{ maxWidth: 480, width: '100%', padding: 'var(--space-6)' }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                <h3 style={{ margin: 0 }}>📤 Partager cette leçon</h3>
                <button className="btn btn-ghost" onClick={() => setShowShareModal(false)}>✕</button>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: 'var(--space-4)' }}>
                Ce lien permet à n'importe qui de lire ta leçon, sans avoir de compte.
              </p>
              <div style={{
                background: 'var(--surface-2)', borderRadius: 'var(--radius-md)',
                padding: 'var(--space-3)', display: 'flex', gap: 'var(--space-2)',
                alignItems: 'center', marginBottom: 'var(--space-4)',
              }}>
                <span style={{ flex: 1, fontSize: '0.82rem', color: 'var(--text-secondary)', wordBreak: 'break-all', fontFamily: 'monospace' }}>
                  {shareUrl}
                </span>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    navigator.clipboard.writeText(shareUrl);
                  }}
                >
                  Copier
                </button>
              </div>
              <button className="btn btn-secondary" style={{ width: '100%' }} onClick={() => setShowShareModal(false)}>
                Fermer
              </button>
            </div>
          </div>
        )}
      </div>{/* fin lesson-header */}

      {/* ── Sections ── */}
      {lesson.sections.map((sec, i) => (
        <section key={i} style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ marginBottom: 'var(--space-4)', color: 'var(--primary)' }}>{sec.title}</h2>
          <p style={{ lineHeight: 1.85, color: 'var(--text-secondary)', marginBottom: 'var(--space-4)', fontSize: '1.02rem' }}>
            {sec.content}
          </p>

          {/* Image de section (2ème image après la 2ème section) */}
          {i === 1 && images[1] && (
            <div style={{ borderRadius: 'var(--radius-xl)', overflow: 'hidden', marginBottom: 'var(--space-5)', position: 'relative' }}>
              <img
                src={images[1].url}
                alt={images[1].alt}
                style={{ width: '100%', height: 'auto', display: 'block' }}
                loading="lazy"
              />
              <a
                href={images[1].creditUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ position: 'absolute', bottom: 8, right: 10, fontSize: '0.7rem', color: 'rgba(255,255,255,0.7)', textDecoration: 'none', background: 'rgba(0,0,0,0.4)', padding: '2px 6px', borderRadius: 4 }}
              >
                📷 {images[1].credit} / Pexels
              </a>
            </div>
          )}

          {sec.keyPoints?.length > 0 && (
            <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {sec.keyPoints.map((kp, j) => (
                <li key={j} style={{ padding: 'var(--space-2) var(--space-4)', background: 'var(--surface-secondary)', borderRadius: 'var(--radius-md)', borderLeft: '3px solid var(--primary)', fontSize: '0.95rem' }}>
                  ✦ {kp}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      {/* ── Le saviez-vous ── */}
      <div style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(168,85,247,0.1))', border: '1px solid rgba(99,102,241,0.25)', borderRadius: 'var(--radius-xl)', padding: 'var(--space-6)', marginBottom: 'var(--space-8)' }}>
        <strong style={{ display: 'block', marginBottom: 'var(--space-3)', color: 'var(--primary)', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          💡 Le saviez-vous ?
        </strong>
        <p style={{ lineHeight: 1.75, color: 'var(--text-secondary)', margin: 0 }}>{lesson.didYouKnow}</p>
      </div>

      {/* ── Résumé ── */}
      {lesson.summary && (
        <div style={{ background: 'var(--surface-secondary)', borderRadius: 'var(--radius-xl)', padding: 'var(--space-6)', marginBottom: 'var(--space-8)' }}>
          <strong style={{ display: 'block', marginBottom: 'var(--space-3)' }}>📋 En résumé</strong>
          <p style={{ lineHeight: 1.75, color: 'var(--text-secondary)', margin: 0 }}>{lesson.summary}</p>
        </div>
      )}

      {/* ── Sources ── */}
      {sources.length > 0 && (
        <div style={{ marginBottom: 'var(--space-8)' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-3)', color: 'var(--text-muted)' }}>📚 Sources</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {sources.map((src, i) => (
              <a
                key={i}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', padding: 'var(--space-3) var(--space-4)', background: 'var(--surface-secondary)', borderRadius: 'var(--radius-lg)', textDecoration: 'none', color: 'var(--primary)', fontSize: '0.9rem', transition: 'background 0.2s' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-hover, var(--border))')}
                onMouseLeave={e => (e.currentTarget.style.background = 'var(--surface-secondary)')}
              >
                🔗 {src.title} ↗
              </a>
            ))}
          </div>
        </div>
      )}

      {/* ── YouTube ── */}
      {youtubeUrl && (
        <div style={{ marginBottom: 'var(--space-8)' }}>
          <a
            href={youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-3)', textDecoration: 'none', width: '100%', justifyContent: 'center' }}
          >
            <span style={{ color: '#FF0000', fontSize: '1.3rem' }}>▶</span>
            Voir des vidéos sur ce sujet
          </a>
        </div>
      )}

      {/* ── Bloc d'approfondissement déroulé ── */}
      {isDeeperExpanded && deeperSections && (
        <div style={{
          marginTop: 'var(--space-6)',
          marginBottom: 'var(--space-8)',
          padding: 'var(--space-6)',
          background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08), rgba(147, 51, 234, 0.08))',
          border: '1.5px solid var(--primary)',
          borderRadius: 'var(--radius-xl)',
          animation: 'fadeIn 0.3s ease-in-out'
        }}>
          <h3 style={{ fontSize: '1.2rem', color: 'var(--primary)', marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            🚀 Approfondissement sur ce sujet
          </h3>
          {deeperSections.map((sec: any, idx: number) => (
            <div key={idx} style={{ marginBottom: 'var(--space-5)' }}>
              <h4 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 'var(--space-2)' }}>{sec.title}</h4>
              <p style={{ lineHeight: 1.8, color: 'var(--text-secondary)' }}>{sec.content}</p>
            </div>
          ))}
          <p className="text-sm badge badge-primary" style={{ marginTop: 'var(--space-2)' }}>
            💡 Quiz étendu à 6 questions débloqué !
          </p>
        </div>
      )}

      {/* ── CTAs finaux ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', paddingBottom: 'var(--space-10)', alignItems: 'stretch' }}>
        <button onClick={onComplete} className="btn btn-primary btn-lg" style={{ justifyContent: 'center' }}>
          ✅ J'ai terminé cette leçon
        </button>
        <button
          onClick={handleGoFurther}
          disabled={goFurtherLoading}
          className="btn btn-secondary btn-lg"
          style={{ justifyContent: 'center' }}
        >
          {goFurtherLoading ? '⏳ Génération...' : isDeeperExpanded ? '▲ Masquer l\'approfondissement' : '🚀 Aller plus loin sur ce sujet'}
        </button>
      </div>

      <LessonChatbot lessonContent={lesson} />
    </div>
  );
}
