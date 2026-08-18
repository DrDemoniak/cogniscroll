'use client';

/**
 * app/share/[shareId]/page.tsx
 * Page publique de lecture d'une leçon partagée.
 * Accessible sans compte. Affiche la leçon en lecture seule
 * avec un bandeau CTA pour inciter à l'inscription.
 */

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { getSharedLesson, incrementShareViewCount } from '@/lib/firestore';
import type { SharedLesson } from '@/lib/types';

export default function SharedLessonPage() {
  const params = useParams<{ shareId: string }>();
  const shareId = params.shareId;

  const [lesson, setLesson] = useState<SharedLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // ── Chargement de la leçon partagée ────────────────────────────────────
  useEffect(() => {
    async function load() {
      if (!shareId) return;
      console.log('[SHARE] Chargement leçon partagée:', shareId);
      try {
        const data = await getSharedLesson(shareId);
        if (!data) {
          setNotFound(true);
          return;
        }
        setLesson(data);
        // Incrémenter le compteur de vues en arrière-plan
        incrementShareViewCount(shareId);
      } catch (err) {
        console.error('[SHARE] Erreur chargement:', err);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [shareId]);

  // ── Chargement ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 16,
        background: 'var(--background, #0d0d0d)',
      }}>
        <div style={{ width: 40, height: 40, border: '3px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--primary, #7c3aed)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <span style={{ color: '#888', fontSize: '0.9rem' }}>Chargement de la leçon...</span>
      </div>
    );
  }

  // ── Non trouvé ──────────────────────────────────────────────────────────
  if (notFound || !lesson) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 16,
        background: 'var(--background, #0d0d0d)', padding: 24,
        textAlign: 'center',
      }}>
        <div style={{ fontSize: '4rem' }}>🔍</div>
        <h1 style={{ color: '#fff', margin: 0 }}>Leçon introuvable</h1>
        <p style={{ color: '#888', maxWidth: 380 }}>
          Ce lien de partage n'existe pas ou a expiré.
        </p>
        <Link href="/" style={{
          background: 'oklch(0.55 0.22 270)', color: '#fff',
          padding: '10px 24px', borderRadius: 8, textDecoration: 'none', fontWeight: 600,
        }}>
          Découvrir CogniScroll
        </Link>
      </div>
    );
  }

  const { lessonContent: lc } = lesson;

  return (
    <>
      {/* ── Barre de navigation légère ─────────────────────────────────── */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(13,13,13,0.85)', backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', height: 56,
      }}>
        <Link href="/" style={{ fontWeight: 800, fontSize: '1.1rem', textDecoration: 'none' }}>
          <span style={{ background: 'linear-gradient(135deg, #a78bfa, #60a5fa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            CogniScroll
          </span>
        </Link>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link href="/auth/login" style={{
            padding: '6px 16px', borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.15)',
            color: '#ccc', textDecoration: 'none', fontSize: '0.85rem',
          }}>
            Se connecter
          </Link>
          <Link href="/auth/register" style={{
            padding: '6px 16px', borderRadius: 8,
            background: 'oklch(0.55 0.22 270)',
            color: '#fff', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 600,
          }}>
            S'inscrire
          </Link>
        </div>
      </nav>

      {/* ── Contenu de la leçon ──────────────────────────────────────────── */}
      <main style={{
        maxWidth: 760, margin: '0 auto',
        padding: '48px 24px 120px',
        background: 'var(--background, #0d0d0d)',
        minHeight: '100vh',
      }}>
        {/* Header */}
        <div style={{ marginBottom: 40 }}>
          {/* Badges */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
            <span style={{
              background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.1)',
              padding: '3px 12px', borderRadius: 999, fontSize: '0.75rem', color: '#aaa',
            }}>
              ⏱️ {lc.estimatedMinutes} min
            </span>
            <span style={{
              background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.1)',
              padding: '3px 12px', borderRadius: 999, fontSize: '0.75rem', color: '#aaa',
            }}>
              💪 {lc.difficulty}
            </span>
            <span style={{
              background: 'rgba(124,58,237,0.2)', border: '1px solid rgba(124,58,237,0.3)',
              padding: '3px 12px', borderRadius: 999, fontSize: '0.75rem', color: '#a78bfa',
            }}>
              📚 {lc.theme}
            </span>
            <span style={{
              background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)',
              padding: '3px 12px', borderRadius: 999, fontSize: '0.75rem', color: '#818cf8',
            }}>
              👁 {(lesson.viewCount || 0) + 1} vue{(lesson.viewCount || 0) > 0 ? 's' : ''}
            </span>
          </div>

          <h1 style={{
            fontSize: 'clamp(1.6rem, 4vw, 2.4rem)',
            fontWeight: 800, color: '#f5f5f5',
            lineHeight: 1.25, margin: '0 0 12px',
          }}>
            {lc.title}
          </h1>
          <p style={{ color: '#666', fontSize: '0.85rem' }}>
            Partagée via CogniScroll · {new Date(lesson.createdAt?.seconds ? lesson.createdAt.seconds * 1000 : Date.now()).toLocaleDateString('fr-FR')}
          </p>
        </div>

        {/* Sections */}
        {lc.sections.map((sec, i) => (
          <section key={i} style={{ marginBottom: 40 }}>
            <h2 style={{
              fontSize: '1.3rem', fontWeight: 700, color: '#a78bfa',
              marginBottom: 16, paddingBottom: 8,
              borderBottom: '1px solid rgba(167,139,250,0.2)',
            }}>
              {sec.title}
            </h2>
            <p style={{ lineHeight: 1.85, color: '#c8c8c8', fontSize: '1rem', marginBottom: 16 }}>
              {sec.content}
            </p>
            {sec.keyPoints && sec.keyPoints.length > 0 && (
              <div style={{
                background: 'rgba(124,58,237,0.08)',
                border: '1px solid rgba(124,58,237,0.2)',
                borderRadius: 12, padding: 16,
              }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#a78bfa', marginBottom: 8, letterSpacing: '0.06em' }}>
                  POINTS CLÉS
                </div>
                <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {sec.keyPoints.map((pt, j) => (
                    <li key={j} style={{ color: '#c8c8c8', fontSize: '0.9rem', lineHeight: 1.5 }}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ))}

        {/* Le saviez-vous */}
        {lc.didYouKnow && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(250,204,21,0.1), rgba(251,146,60,0.08))',
            border: '1px solid rgba(250,204,21,0.2)',
            borderRadius: 16, padding: 24, marginBottom: 40,
          }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fbbf24', marginBottom: 10, letterSpacing: '0.08em' }}>
              💡 LE SAVIEZ-VOUS ?
            </div>
            <p style={{ margin: 0, color: '#d1d5db', lineHeight: 1.7 }}>{lc.didYouKnow}</p>
          </div>
        )}

        {/* Résumé */}
        {lc.summary && (
          <div style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 16, padding: 24, marginBottom: 40,
          }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#9ca3af', marginBottom: 10, letterSpacing: '0.08em' }}>
              📝 EN RÉSUMÉ
            </div>
            <p style={{ margin: 0, color: '#d1d5db', lineHeight: 1.7 }}>{lc.summary}</p>
          </div>
        )}
      </main>

      {/* ── Bandeau CTA sticky en bas ───────────────────────────────────── */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100,
        background: 'rgba(13,13,13,0.95)', backdropFilter: 'blur(16px)',
        borderTop: '1px solid rgba(255,255,255,0.1)',
        padding: '16px 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 16, flexWrap: 'wrap',
      }}>
        <div>
          <div style={{ fontWeight: 700, color: '#f5f5f5', fontSize: '0.95rem' }}>
            📚 Tu as aimé cette leçon ?
          </div>
          <div style={{ color: '#888', fontSize: '0.8rem', marginTop: 2 }}>
            Crée un compte gratuit pour faire le quiz, gagner des XP et suivre ta progression.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
          <Link href="/auth/login" style={{
            padding: '8px 18px', borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.2)',
            color: '#ccc', textDecoration: 'none', fontSize: '0.85rem',
          }}>
            Se connecter
          </Link>
          <Link href="/auth/register" style={{
            padding: '8px 18px', borderRadius: 8,
            background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
            color: '#fff', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 700,
            boxShadow: '0 4px 15px rgba(124,58,237,0.4)',
          }}>
            🚀 S'inscrire gratuitement
          </Link>
        </div>
      </div>
    </>
  );
}
