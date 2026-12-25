/**
 * lib/use-daily-topics.ts
 * Sujets proposés pour un thème, renouvelés chaque jour.
 */

import { useEffect, useState } from 'react';
import { getTodayDateStr } from './daily-challenge';
import { rotatePool } from './daily-topics';
import type { Theme } from './types';

export function useDailyTopics(theme: Theme | undefined) {
  const [topics, setTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!theme) return;
    const date = getTodayDateStr();
    const controller = new AbortController();

    fetch(`/api/topics/${theme.id}?date=${date}`, { signal: controller.signal })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(data => setTopics(data.topics))
      .catch(err => {
        if (controller.signal.aborted) return;
        console.warn('[TOPICS] Sélection locale utilisée:', err);
        setTopics(rotatePool(theme, date));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });

    return () => controller.abort();
  }, [theme]);

  return { topics, setTopics, loading };
}
