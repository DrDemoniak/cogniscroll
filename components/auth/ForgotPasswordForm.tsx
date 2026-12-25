'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { getAuthErrorMessage } from '@/lib/auth-errors';

/**
 * ForgotPasswordForm
 * Envoie un email de réinitialisation du mot de passe.
 */
export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const { resetPassword } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await resetPassword(email.trim());
      setSent(true);
    } catch (err) {
      console.error('[FORGOT_PASSWORD] Erreur:', err);
      setError(getAuthErrorMessage(err, "L'email n'a pas pu être envoyé. Réessaie.") ?? '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-form">
      <h2>Mot de passe oublié</h2>
      {sent ? (
        <p role="status">
          Si un compte existe pour <strong>{email.trim()}</strong>, un email vient d&apos;être envoyé avec
          un lien pour choisir un nouveau mot de passe. Pense à regarder dans tes spams.
        </p>
      ) : (
        <>
          <p>Entre ton email : tu recevras un lien pour choisir un nouveau mot de passe.</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="email">Email</label>
              <input className="form-input" id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-lg" style={{ marginTop: '1rem' }} disabled={loading}>
              {loading ? 'Envoi...' : 'Envoyer le lien'}
            </button>
          </form>
        </>
      )}
      <Link href="/auth/login">Retour à la connexion</Link>
    </div>
  );
}
