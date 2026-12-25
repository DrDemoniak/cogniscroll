import React from 'react';
import Link from 'next/link';
import ThemeMotif from './ThemeMotif';
import type { Theme } from '@/lib/types';

/** Un thème présenté comme une couverture de livre de poche. */
export default function ThemeCover({ theme, href, lessonCount = 0 }: { theme: Theme; href: string; lessonCount?: number }) {
  return (
    <Link href={href} className="theme-card" style={{ background: theme.gradient }}>
      <ThemeMotif themeId={theme.id} />
      <span className="theme-name">{theme.name}</span>
      <span>
        <span className="theme-desc">{theme.description}</span>
        {lessonCount > 0 && <span className="theme-progress-label" style={{ display: 'block' }}>{lessonCount} leçon{lessonCount > 1 ? 's' : ''} terminée{lessonCount > 1 ? 's' : ''}</span>}
      </span>
    </Link>
  );
}
