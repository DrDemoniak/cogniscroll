import React from 'react';
import type { LessonBlock, LessonSection } from '@/lib/types';

function Block({ block }: { block: LessonBlock }) {
  switch (block.type) {
    case 'texte':
      return <p>{block.text}</p>;
    case 'definition':
      return <p className="lb-definition"><dfn>{block.term}</dfn> {block.text}</p>;
    case 'exemple':
      return <aside className="lb-example"><h3>{block.title}</h3><p>{block.text}</p></aside>;
    case 'citation':
      return <blockquote className="lb-quote"><p>« {block.text.replace(/^[«"“]\s*|\s*[»"”]$/g, '')} »</p><cite>{block.author}</cite></blockquote>;
    case 'chronologie':
    case 'chiffres':
    case 'debat':
      return (
        <dl className={`lb-${block.type}`}>
          {block.items.map((item, i) => <div key={i}><dt>{item.label}</dt><dd>{item.text}</dd></div>)}
        </dl>
      );
    case 'etapes':
      return <ol className="lb-etapes">{block.items.map((item, i) => <li key={i}><strong>{item.label}</strong> {item.text}</li>)}</ol>;
    case 'comparaison':
      return (
        <div className="lb-table">
          <table>
            <thead><tr><td />{block.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
            <tbody>{block.rows.map((r, i) => <tr key={i}><th scope="row">{r.label}</th>{r.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
  }
}

/** Section d'une leçon. Les anciennes leçons, sans blocs, s'affichent à partir de leur texte. */
export default function LessonSectionView({ section, level = 2 }: { section: LessonSection; level?: 2 | 3 }) {
  const Heading = level === 2 ? 'h2' : 'h3';
  const blocks: LessonBlock[] = section.blocks?.length
    ? section.blocks
    : (section.content || '').split(/\n{2,}/).map(text => ({ type: 'texte', text }));

  return (
    <section className="lesson-section">
      <Heading>{section.title}</Heading>
      {blocks.map((b, i) => <Block key={i} block={b} />)}
      {section.keyPoints?.length > 0 && (
        <ul className="key-points">{section.keyPoints.map((k, i) => <li key={i}>{k}</li>)}</ul>
      )}
    </section>
  );
}
