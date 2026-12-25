'use client';

/**
 * components/features/LessonReader.tsx
 * Lecteur de leçon : sections à structure libre, vidéo intégrée, audio, partage, axes « aller plus loin ».
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import LessonAxes from './LessonAxes';
import LessonChatbot from './LessonChatbot';
import LessonSectionView from './LessonBody';
import LessonVideo from './LessonVideo';
import Icon from '@/components/ui/Icon';
import ThemeMotif from '@/components/ui/ThemeMotif';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/lib/auth-context';
import { shareLesson } from '@/lib/firestore';
import { getThemeById } from '@/lib/themes';
import type { LessonContent } from '@/lib/types';

interface LessonReaderProps {
  lesson: LessonContent;
  themeId: string;
  lessonId: string;
  isFavorite: boolean;
  isCompleted: boolean;
  onFavoriteToggle: () => void;
  onComplete: () => void;
  onQuiz: () => void;
  onPatch: (patch: (l: LessonContent) => LessonContent) => void;
}

/** Découpe le texte en morceaux que l'API vocale accepte (5000 octets), sans couper une phrase. */
function audioChunks(lesson: LessonContent): string[] {
  const text = [
    `${lesson.title}.`,
    ...lesson.sections.map(s => `${s.title}. ${s.content}`),
    lesson.didYouKnow && `Le saviez-vous ? ${lesson.didYouKnow}`,
    lesson.summary && `En résumé : ${lesson.summary}`,
  ].filter(Boolean).join(' ');

  const chunks: string[] = [];
  let current = '';
  for (const sentence of text.match(/[^.!?]+[.!?]*\s*/g) ?? [text]) {
    if (current && current.length + sentence.length > 4000) {
      chunks.push(current);
      current = '';
    }
    current += sentence;
  }
  return current ? [...chunks, current] : chunks;
}

function useLessonAudio(lesson: LessonContent) {
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const runRef = useRef(0); // change à chaque arrêt : une lecture périmée s'interrompt d'elle-même

  const stop = useCallback(() => {
    runRef.current++;
    if (audioRef.current) {
      audioRef.current.pause();
      URL.revokeObjectURL(audioRef.current.src);
      audioRef.current = null;
    }
    setState('idle');
  }, []);

  useEffect(() => () => { runRef.current++; audioRef.current?.pause(); }, []);

  const play = useCallback(async () => {
    const run = ++runRef.current;
    setState('loading');
    for (const text of audioChunks(lesson)) {
      const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      if (!res.ok) throw new Error(`TTS ${res.status}`);
      const { audioContent } = await res.json();
      if (run !== runRef.current) return;

      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(audioContent), c => c.charCodeAt(0))], { type: 'audio/mp3' }));
      const audio = new Audio(url);
      audioRef.current = audio;
      await audio.play();
      setState('playing');
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('Lecture audio impossible'));
      });
      URL.revokeObjectURL(url);
      if (run !== runRef.current) return;
    }
    stop();
  }, [lesson, stop]);

  return { state, play, stop };
}

export default function LessonReader({
  lesson, themeId, lessonId, isFavorite, isCompleted, onFavoriteToggle, onComplete, onQuiz, onPatch,
}: LessonReaderProps) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const theme = getThemeById(themeId);
  const audio = useLessonAudio(lesson);

  const [scrollProgress, setScrollProgress] = useState(0);
  const [isChallenge, setIsChallenge] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareLoading, setShareLoading] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  useEffect(() => {
    setIsChallenge(sessionStorage.getItem('isChallenge') === 'true');
  }, [lessonId]);

  useEffect(() => {
    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
      if (scrollHeight > clientHeight) setScrollProgress((scrollTop / (scrollHeight - clientHeight)) * 100);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Cherche la vidéo une seule fois, puis la garde avec la leçon
  const needsVideo = lesson.videos === undefined;
  const { topic, youtubeQuery } = lesson;
  useEffect(() => {
    if (!needsVideo) return;
    const controller = new AbortController();
    fetch('/api/lesson-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, query: youtubeQuery }),
      signal: controller.signal,
    })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(({ videos }) => onPatch(l => ({ ...l, videos })))
      .catch(err => { if (!controller.signal.aborted) console.warn('[LESSON_READER] Pas de vidéo:', err); });
    return () => controller.abort();
  }, [needsVideo, topic, youtubeQuery, onPatch]);

  const handleAudio = () => {
    if (audio.state !== 'idle') return audio.stop();
    audio.play().catch(err => {
      console.error('[LESSON_READER] Erreur audio:', err);
      audio.stop();
      addToast("La lecture audio n'est pas disponible.", 'error');
    });
  };

  const handleShare = async () => {
    if (!user) return;
    if (shareUrl) return setShowShareModal(true);
    setShareLoading(true);
    try {
      const id = await shareLesson(lesson, user.uid, lesson.theme);
      setShareUrl(`${window.location.origin}/share/${id}`);
      setShowShareModal(true);
    } catch (err) {
      console.error('[LESSON_READER] Erreur partage:', err);
      addToast("Le partage n'a pas fonctionné. Réessaie.", 'error');
    } finally {
      setShareLoading(false);
    }
  };

  const images = lesson.images ?? [];
  const sources = lesson.sources ?? [];
  const middle = Math.floor(lesson.sections.length / 2);

  const figure = (image: (typeof images)[number]) => (
    <figure className="lesson-figure">
      <img src={image.url} alt={image.alt} loading="lazy" />
      <figcaption>Photo : <a href={image.creditUrl} target="_blank" rel="noopener noreferrer">{image.credit}</a>, Pexels</figcaption>
    </figure>
  );

  return (
    <article className="lesson-reader">
      <div className="lesson-progress-bar"><div className="lesson-progress-fill" style={{ width: `${scrollProgress}%` }} /></div>

      <header className="lesson-cover" style={{ background: theme?.gradient ?? 'var(--primary)' }}>
        <ThemeMotif themeId={themeId} />
        <p className="lesson-cover-meta">
          {theme?.name ?? lesson.theme}{isChallenge && ', défi du jour (XP doublés)'}
        </p>
        <h1>{lesson.title}</h1>
        <p className="lesson-cover-meta">
          {lesson.estimatedMinutes} min de lecture, niveau {lesson.difficulty}
        </p>
      </header>

      <div className="lesson-tools">
        <button onClick={handleAudio} className="btn btn-secondary btn-sm">
          <Icon name={audio.state === 'idle' ? 'play' : 'stop'} size={16} />
          {audio.state === 'loading' ? 'Préparation...' : audio.state === 'playing' ? 'Arrêter' : 'Écouter'}
        </button>
        <button onClick={onFavoriteToggle} className="btn btn-secondary btn-sm" aria-pressed={isFavorite}>
          <Icon name="heart" size={16} filled={isFavorite} /> {isFavorite ? 'Dans tes favoris' : 'Ajouter aux favoris'}
        </button>
        <button onClick={handleShare} className="btn btn-secondary btn-sm" disabled={shareLoading}>
          <Icon name="share" size={16} /> {shareLoading ? 'Création du lien...' : 'Partager'}
        </button>
      </div>

      <div className="lesson-prose">
        {images[0] && figure(images[0])}
        {lesson.sections.map((section, i) => (
          <React.Fragment key={i}>
            <LessonSectionView section={section} />
            {i === 0 && lesson.videos && lesson.videos.length > 0 && <LessonVideo videos={lesson.videos} />}
            {i === middle && i > 0 && images[1] && figure(images[1])}
          </React.Fragment>
        ))}

        {lesson.didYouKnow && <aside className="did-you-know"><h2>Le saviez-vous ?</h2><p>{lesson.didYouKnow}</p></aside>}
        {lesson.summary && <section className="lesson-summary"><h2>En résumé</h2><p>{lesson.summary}</p></section>}
        {sources.length > 0 && (
          <section className="lesson-sources">
            <h2>Sources</h2>
            <ul>{sources.map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul>
          </section>
        )}
      </div>

      <LessonAxes lesson={lesson} onPatch={onPatch} />

      <div className="lesson-end">
        {isCompleted ? (
          <button className="btn btn-primary btn-lg" onClick={onQuiz}>Passer au quiz</button>
        ) : (
          <button className="btn btn-primary btn-lg" onClick={onComplete}>J&apos;ai terminé cette leçon</button>
        )}
      </div>

      {showShareModal && shareUrl && (
        <div className="modal-backdrop" onClick={() => setShowShareModal(false)}>
          <div className="modal" role="dialog" aria-label="Partager cette leçon" onClick={e => e.stopPropagation()}>
            <h3>Partager cette leçon</h3>
            <p>Ce lien permet à n&apos;importe qui de lire ta leçon, sans compte.</p>
            <input className="form-input" readOnly value={shareUrl} onFocus={e => e.target.select()} aria-label="Lien de partage" />
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setShowShareModal(false)}>Fermer</button>
              <button className="btn btn-primary" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => addToast('Lien copié'))}>Copier le lien</button>
            </div>
          </div>
        </div>
      )}

      <LessonChatbot lessonContent={lesson} />
    </article>
  );
}
