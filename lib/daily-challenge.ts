/**
 * lib/daily-challenge.ts
 * Utilitaires pour le mode "Défi du Jour".
 * Le sujet est déterministe par date : tous les utilisateurs
 * obtiennent le même thème/topic le même jour.
 */

import { THEMES } from './themes';

/** Résultat du tirage quotidien */
export interface DailyTopicResult {
  themeId: string;
  themeName: string;
  emoji: string;
  topic: string;
  gradient: string;
}

/**
 * Génère un topic déterministe basé sur la date du jour.
 * Même résultat pour tous les utilisateurs à la même date.
 * @param dateStr - 'YYYY-MM-DD'
 */
export function getDailyTopic(dateStr: string): DailyTopicResult {
  // Hash djb2 simple sur la chaîne de date
  let hash = 5381;
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) + hash) + dateStr.charCodeAt(i);
    hash |= 0; // Force 32-bit int
  }
  const absHash = Math.abs(hash);

  // Sélection déterministe du thème
  const themeIndex = absHash % THEMES.length;
  const theme = THEMES[themeIndex];

  // Sélection déterministe du topic dans ce thème
  const topicIndex = (absHash >> 3) % theme.suggestedTopics.length;
  const topic = theme.suggestedTopics[topicIndex];

  console.log(`[DAILY_CHALLENGE] Date=${dateStr} → thème="${theme.name}" topic="${topic}"`);

  return {
    themeId: theme.id,
    themeName: theme.name,
    emoji: theme.emoji,
    topic,
    gradient: theme.gradient,
  };
}

/**
 * Retourne le nombre de secondes restantes avant minuit (heure locale).
 */
export function getSecondsUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return Math.floor((midnight.getTime() - now.getTime()) / 1000);
}

/**
 * Formate un nombre de secondes en string "HH:MM:SS".
 */
export function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
}

/**
 * Retourne la date du jour au format 'YYYY-MM-DD'.
 */
export function getTodayDateStr(): string {
  return new Date().toISOString().split('T')[0];
}
