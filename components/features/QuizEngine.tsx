'use client';
import React, { useState } from 'react';
import { QuizQuestion } from '@/lib/types';

/**
 * QuizEngine
 * Moteur interactif pour les quiz de fin de leçon.
 */
export default function QuizEngine({ questions, onComplete, theme }: { questions: QuizQuestion[]; onComplete: (score: number, wrongAnswers: QuizQuestion[]) => void; theme: string }) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [wrongAnswers, setWrongAnswers] = useState<QuizQuestion[]>([]);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const [hasImgError, setHasImgError] = useState(false);

  console.log('[QUIZ_ENGINE] Init quiz. Questions:', questions.length);

  const handleSelect = (idx: number) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(idx);
    const isCorrect = idx === questions[currentIdx].correctIndex;
    if (isCorrect) setScore(s => s + 1);
    else setWrongAnswers(w => [...w, questions[currentIdx]]);
  };

  const handleNext = () => {
    setHasImgError(false);
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx(c => c + 1);
      setSelectedOpt(null);
    } else {
      setFinished(true);
      onComplete(score, wrongAnswers);
    }
  };

  if (finished) {
    return (
      <div className="quiz-result-card">
        <h2>Quiz terminé</h2>
        <p>Score: {score} / {questions.length}</p>
      </div>
    );
  }

  const q = questions[currentIdx];
  const progress = ((currentIdx) / questions.length) * 100;

  return (
    <div className="quiz-container">
      <div className="progress-bar"><div className="progress-bar-fill" style={{width: `${progress}%`}}></div></div>
      
      {/* Affichage du schéma en pleine largeur (Full-Width Total sans aucune coupure) */}
      {q.imageUrl && !hasImgError && (
        <div style={{ width: '100%', margin: 'var(--space-4) 0', textAlign: 'center', borderRadius: 'var(--radius-lg)', background: 'var(--surface-secondary, #f8fafc)', padding: 'var(--space-3)', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', overflow: 'visible' }}>
          <img
            src={q.imageUrl}
            alt="Schéma associé à la question"
            onLoad={() => {
              console.log(`[QUIZ_ENGINE] Schéma HD affiché en pleine largeur pour la question ${currentIdx + 1} !`);
            }}
            onError={(e) => {
              console.warn('[QUIZ_ENGINE] Image non lisible par le navigateur:', e);
              setHasImgError(true);
            }}
            style={{ width: '100%', height: 'auto', maxHeight: 'none', display: 'block', borderRadius: 'var(--radius-md)', objectFit: 'contain' }}
          />
        </div>
      )}

      <div className="quiz-question"><small className="text-muted" style={{ display: 'block', fontWeight: 400, fontSize: '0.9rem' }}>Question {currentIdx + 1} sur {questions.length}</small>{q.question}</div>
      <div className="quiz-options">
        {q.options.map((opt, i) => {
          let className = 'quiz-option';
          if (selectedOpt !== null) {
            if (i === q.correctIndex) className += ' correct';
            else if (i === selectedOpt) className += ' incorrect';
          }
          return (
            <button key={i} className={className} onClick={() => handleSelect(i)}>
              {opt}
            </button>
          );
        })}
      </div>
      {selectedOpt !== null && (
        <div className="quiz-explanation">
          <strong>Explication : </strong>{q.explanation}
          <div style={{marginTop: '1rem'}}>
            <button className="btn btn-primary" onClick={handleNext}>{currentIdx + 1 < questions.length ? 'Question suivante' : 'Voir mon résultat'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
