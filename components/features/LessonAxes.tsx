'use client';

import React, { useState } from 'react';
import LessonSectionView from './LessonBody';
import { apiError, errorMessage } from '@/lib/ai-errors';
import { lessonDigest } from '@/lib/lesson-format';
import type { LessonAxis, LessonContent } from '@/lib/types';

interface Props {
  lesson: LessonContent;
  onPatch: (patch: (l: LessonContent) => LessonContent) => void;
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw await apiError(res, 'La génération a échoué. Réessaie.');
  return res.json();
}

/** Fin de leçon : trois axes inédits, chacun développé à la demande sous les cartes. */
export default function LessonAxes({ lesson, onPatch }: Props) {
  const [loading, setLoading] = useState<number | 'axes' | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState('');
  const axes = lesson.axes ?? [];

  const run = async (key: number | 'axes', task: () => Promise<void>) => {
    if (loading !== null) return;
    setError('');
    setLoading(key);
    try {
      await task();
    } catch (err) {
      console.error('[AXES] Erreur:', err);
      setError(errorMessage(err, 'La génération a échoué. Réessaie.'));
    } finally {
      setLoading(null);
    }
  };

  const suggest = () => run('axes', async () => {
    const data: { axes: LessonAxis[] } = await post('/api/generate-axes', { topic: lesson.topic, covered: lessonDigest(lesson.sections) });
    onPatch(l => ({ ...l, axes: data.axes }));
  });

  const explore = (i: number) => {
    if (axes[i].sections) {
      setOpen(open === i ? null : i);
      return;
    }
    run(i, async () => {
      // On transmet la leçon et les axes déjà explorés, pour que rien ne soit répété
      const read = [...lesson.sections, ...axes.flatMap(a => a.sections ?? [])];
      const data = await post('/api/generate-lesson', {
        mode: 'axe', theme: lesson.theme, topic: lesson.topic,
        axis: { title: axes[i].title, question: axes[i].question }, covered: lessonDigest(read),
      });
      onPatch(l => ({ ...l, axes: l.axes?.map((a, j) => (j === i ? { ...a, sections: data.sections } : a)) }));
      setOpen(i);
    });
  };

  const current = open !== null ? axes[open] : null;

  return (
    <section className="lesson-axes">
      <h2>Aller plus loin</h2>
      {axes.length === 0 ? (
        <>
          <p>Trois pistes que cette leçon n&apos;a pas abordées.</p>
          <button className="btn btn-secondary" onClick={suggest} disabled={loading !== null}>
            {loading === 'axes' ? 'Recherche des pistes...' : 'Proposer trois axes'}
          </button>
        </>
      ) : (
        <div className="axes-grid">
          {axes.map((axis, i) => (
            <button key={i} type="button" className={`axis-card ${open === i ? 'is-open' : ''}`} onClick={() => explore(i)}
              disabled={loading !== null} aria-expanded={open === i}>
              {axis.discipline && <span className="axis-discipline">{axis.discipline}</span>}
              <span className="axis-title">{axis.title}</span>
              <span className="axis-question">{axis.question}</span>
              <span className="axis-action">{loading === i ? 'Rédaction en cours...' : open === i ? 'Refermer' : axis.sections ? 'Relire' : 'Explorer'}</span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {current?.sections && (
        <div className="axis-content">
          <h2>{current.title}</h2>
          {current.sections.map((s, i) => <LessonSectionView key={i} section={s} level={3} />)}
        </div>
      )}
    </section>
  );
}
