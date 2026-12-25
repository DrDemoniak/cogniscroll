import React from 'react';

/** Motif géométrique propre à chaque thème, dessiné sur les couvertures. */
const MOTIFS: Record<string, React.ReactNode> = {
  films: (
    <>
      <circle cx="140" cy="70" r="62" /><circle cx="140" cy="70" r="10" />
      {[0, 72, 144, 216, 288].map(a => (
        <circle key={a} cx={+(140 + 36 * Math.sin((a * Math.PI) / 180)).toFixed(2)} cy={+(70 - 36 * Math.cos((a * Math.PI) / 180)).toFixed(2)} r="13" />
      ))}
    </>
  ),
  histoire: <>{[58, 44, 30, 16].map(r => <path key={r} d={`M${135 - r} 140V${74}a${r} ${r} 0 0 1 ${2 * r} 0V140`} />)}</>,
  litterature: <>{[92, 70, 100, 84, 40, 96, 78, 60].map((w, i) => <path key={i} d={`M${190 - w} ${18 + i * 15}H190`} />)}</>,
  musique: <>{[0, 1, 2, 3, 4].map(i => <path key={i} d={`M60 ${100 + i * 9}C110 ${100 + i * 9} 110 ${20 + i * 9} 200 ${28 + i * 9}`} />)}<circle cx="112" cy="84" r="8" fill="currentColor" /><circle cx="158" cy="42" r="8" fill="currentColor" /></>,
  philosophie: <>{[62, 48, 35, 23, 12].map((r, i) => <ellipse key={r} cx={138 + i * 7} cy={70 + i * 5} rx={r} ry={r * 0.86} />)}</>,
  psychologie: <><circle cx="112" cy="70" r="46" /><circle cx="156" cy="70" r="46" />{[-24, -12, 0, 12, 24].map(d => <path key={d} d={`M${134 - Math.sqrt(46 * 46 - d * d) + 22} ${70 + d}H${134 + Math.sqrt(46 * 46 - d * d) - 22}`} />)}</>,
  religion: <><circle cx="140" cy="140" r="30" />{Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (i * Math.PI) / 12; return <path key={i} d={`M${(140 + 40 * Math.cos(a)).toFixed(2)} ${(140 + 40 * Math.sin(a)).toFixed(2)}L${(140 + (i % 2 ? 78 : 112) * Math.cos(a)).toFixed(2)} ${(140 + (i % 2 ? 78 : 112) * Math.sin(a)).toFixed(2)}`} />; })}</>,
  science: <>{[0, 60, 120].map(a => <ellipse key={a} cx="140" cy="70" rx="62" ry="22" transform={`rotate(${a} 140 70)`} />)}<circle cx="140" cy="70" r="6" fill="currentColor" /></>,
};

export default function ThemeMotif({ themeId }: { themeId: string }) {
  return (
    <svg className="theme-motif" viewBox="0 0 200 140" preserveAspectRatio="xMaxYMax meet" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      {MOTIFS[themeId] ?? MOTIFS.litterature}
    </svg>
  );
}
