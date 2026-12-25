'use client';

import React, { useState } from 'react';
import Icon from '@/components/ui/Icon';
import type { LessonVideo as Video } from '@/lib/types';

const duration = (s: number) => `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;

/**
 * Vidéo YouTube lue dans la leçon. Le lecteur n'est chargé qu'au clic :
 * la page reste légère et YouTube ne reçoit rien tant qu'on ne lance pas la vidéo.
 */
export default function LessonVideo({ videos }: { videos: Video[] }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const video = videos[index];
  if (!video) return null;

  return (
    <figure className={`lesson-video ${video.vertical ? 'is-vertical' : ''}`}>
      <div className="lesson-video-frame">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}?autoplay=1&playsinline=1&rel=0&hl=fr`}
            title={video.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`Lire la vidéo : ${video.title}`}>
            <img src={`https://i.ytimg.com/vi/${encodeURIComponent(video.id)}/hqdefault.jpg`} alt="" loading="lazy" />
            <span className="lesson-video-play"><Icon name="play" size={26} filled /></span>
          </button>
        )}
      </div>
      <figcaption>
        <strong>{video.title}</strong>
        <span>{video.channel}, {duration(video.seconds)}</span>
        {videos.length > 1 && (
          <button type="button" className="link-button" onClick={() => { setIndex(i => (i + 1) % videos.length); setPlaying(false); }}>
            Voir une autre vidéo
          </button>
        )}
      </figcaption>
    </figure>
  );
}
