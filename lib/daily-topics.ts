/**
 * lib/daily-topics.ts
 * Tirage quotidien des sujets d'un thème (utilisable côté serveur et client).
 */

import type { Theme } from './types';

export function hashString(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Sélection locale, différente chaque jour : affichée tout de suite, et gardée si l'IA est indisponible. */
export function rotatePool(theme: Theme, date: string, count = 10): string[] {
  return theme.suggestedTopics
    .map(t => ({ t, k: hashString(date + t) }))
    .sort((a, b) => a.k - b.k)
    .slice(0, count)
    .map(x => x.t);
}
