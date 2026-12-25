/**
 * lib/lesson-format.ts
 * Nettoie la leçon renvoyée par l'IA : on ne garde que des blocs complets et affichables.
 * Contrainte Firestore : jamais de tableau directement imbriqué dans un tableau.
 */

import type { LessonAxis, LessonBlock, LessonSection } from './types';

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

function normalizeBlock(raw: any): LessonBlock | null {
  const text = str(raw?.text);
  const items = list(raw?.items)
    .map(i => ({ label: str(i?.label), text: str(i?.text) }))
    .filter(i => i.label && i.text);

  switch (raw?.type) {
    case 'texte':
      return text ? { type: 'texte', text } : null;
    case 'definition':
      return text && str(raw.term) ? { type: 'definition', term: str(raw.term), text } : null;
    case 'exemple':
      return text ? { type: 'exemple', title: str(raw.title) || 'Exemple', text } : null;
    case 'citation':
      return text && str(raw.author) ? { type: 'citation', text, author: str(raw.author) } : null;
    case 'chronologie':
    case 'etapes':
    case 'chiffres':
    case 'debat':
      return items.length >= 2 ? { type: raw.type, items } : null;
    case 'comparaison': {
      const columns = list(raw.columns).map(str).filter(Boolean);
      const rows = list(raw.rows)
        .map(r => ({ label: str(r?.label), cells: list(r?.cells).map(str) }))
        .filter(r => r.label && r.cells.length === columns.length);
      return columns.length >= 2 && rows.length >= 2 ? { type: 'comparaison', columns, rows } : null;
    }
    default:
      return null;
  }
}

/** Version texte d'un bloc : sert au quiz, au chat et à la lecture audio. */
export function blockToText(b: LessonBlock): string {
  switch (b.type) {
    case 'texte': return b.text;
    case 'definition': return `${b.term} : ${b.text}`;
    case 'exemple': return `${b.title} : ${b.text}`;
    case 'citation': return `« ${b.text} », ${b.author}.`;
    case 'comparaison':
      return b.rows.map(r => `${r.label} : ${r.cells.map((c, i) => `${b.columns[i]}, ${c}`).join(' ; ')}.`).join(' ');
    default: return b.items.map(i => `${i.label} : ${i.text}`).join(' ');
  }
}

export function normalizeSections(raw: unknown): LessonSection[] {
  return list(raw)
    .map(s => {
      const blocks = list(s?.blocks).map(normalizeBlock).filter((b): b is LessonBlock => b !== null);
      return {
        title: str(s?.title),
        content: blocks.map(blockToText).join('\n\n'),
        keyPoints: list(s?.keyPoints).map(str).filter(Boolean),
        blocks,
      };
    })
    .filter(s => s.title && s.blocks.length > 0);
}

export function normalizeAxes(raw: unknown): LessonAxis[] {
  return list(raw)
    .map(a => ({ title: str(a?.title), question: str(a?.question), discipline: str(a?.discipline) }))
    .filter(a => a.title && a.question)
    .slice(0, 3);
}

/** Temps de lecture réel, à 200 mots par minute. */
export function readingMinutes(sections: LessonSection[]): number {
  const words = sections.reduce((n, s) => n + s.content.split(/\s+/).length, 0);
  return Math.max(2, Math.round(words / 200));
}

/** Ce que l'élève a déjà lu, transmis à l'IA pour éviter les redites. */
export function lessonDigest(sections: LessonSection[], maxChars = 9000): string {
  const perSection = Math.floor(maxChars / Math.max(1, sections.length));
  return sections.map(s => `## ${s.title}\n${s.content.slice(0, perSection)}`).join('\n\n');
}
