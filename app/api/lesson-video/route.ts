/**
 * app/api/lesson-video/route.ts
 * Trouve une ou deux vidéos YouTube courtes, lisibles dans la leçon, via l'API officielle.
 * Nécessite « YouTube Data API v3 » activée sur le projet Google de la clé.
 * Coût : environ 101 unités par recherche ; le résultat est gardé 7 jours.
 */

import { NextRequest, NextResponse } from 'next/server';
import type { LessonVideo } from '@/lib/types';

const API = 'https://www.googleapis.com/youtube/v3';
const WEEK = 7 * 24 * 3600;
const STOP_WORDS = new Set(['les', 'des', 'une', 'est', 'sur', 'par', 'aux', 'qui', 'que', 'son', 'ses', 'dans', 'naissance', 'origine', 'pour', 'avec', 'sans', 'entre', 'histoire', 'comment', 'pourquoi', 'explication', 'explique', 'video', 'cette', 'leur', 'leurs', 'sont']);

const words = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP_WORDS.has(w));

function toSeconds(iso: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  return m ? +(m[1] || 0) * 86400 + +(m[2] || 0) * 3600 + +(m[3] || 0) * 60 + +(m[4] || 0) : 0;
}

async function youtube(path: string, params: Record<string, string>, key: string) {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    headers: { 'x-goog-api-key': key },
    next: { revalidate: WEEK },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`YouTube ${res.status} : ${data.error?.message || 'erreur inconnue'}`);
  return data;
}

export async function POST(request: NextRequest) {
  try {
    const { topic, query } = await request.json();
    if (!topic) return NextResponse.json({ error: 'Paramètre manquant : topic requis' }, { status: 400 });

    const key = process.env.YOUTUBE_API_KEY || process.env.GOOGLE_TTS_API_KEY;
    if (!key) {
      console.error('[VIDEO] YOUTUBE_API_KEY manquante');
      return NextResponse.json({ error: 'Vidéos non configurées' }, { status: 503 });
    }

    const search = await youtube('search', {
      part: 'id', type: 'video', q: String(query || topic).slice(0, 120), maxResults: '12',
      videoDuration: 'short', videoEmbeddable: 'true', videoSyndicated: 'true',
      relevanceLanguage: 'fr', regionCode: 'FR', safeSearch: 'strict',
    }, key);
    const ids: string[] = (search.items || []).map((i: any) => i.id?.videoId).filter(Boolean);
    if (ids.length === 0) return NextResponse.json({ videos: [] });

    // maxHeight fait renvoyer les dimensions du lecteur : on sait ainsi si la vidéo est verticale
    const details = await youtube('videos', {
      part: 'snippet,contentDetails,status,player', id: ids.join(','), maxHeight: '720',
    }, key);

    const wanted = new Set(words(`${topic} ${query || ''}`));
    const videos: LessonVideo[] = (details.items || [])
      .map((v: any) => {
        const seconds = toSeconds(v.contentDetails?.duration || '');
        const vertical = Number(v.player?.embedHeight) > Number(v.player?.embedWidth);
        const lang: string = v.snippet?.defaultAudioLanguage || v.snippet?.defaultLanguage || '';
        const matches = new Set(words(`${v.snippet?.title} ${(v.snippet?.tags || []).join(' ')}`).filter(w => wanted.has(w))).size;
        return {
          usable: v.status?.embeddable && seconds >= 20 && matches > 0 && (!lang || lang.startsWith('fr'))
            && !v.contentDetails?.regionRestriction?.blocked?.includes('FR'),
          // Pertinence d'abord, puis préférence aux formats courts, verticaux et déclarés en français
          score: matches * 3 - ids.indexOf(v.id) * 0.5 + (seconds <= 180 ? 2 : 0) + (vertical ? 1 : 0) + (lang ? 1 : 0),
          video: { id: v.id, title: v.snippet?.title || '', channel: v.snippet?.channelTitle || '', seconds, vertical },
        };
      })
      .filter((c: any) => c.usable)
      .sort((a: any, b: any) => b.score - a.score)
      .slice(0, 2)
      .map((c: any) => c.video);

    return NextResponse.json({ videos });
  } catch (err: any) {
    console.error('[VIDEO] Erreur:', err?.message);
    return NextResponse.json({ error: 'Vidéos indisponibles' }, { status: 503 });
  }
}
