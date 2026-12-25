'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { getAuthErrorMessage } from '@/lib/auth-errors';
import GoogleButton from './GoogleButton';

/**
 * LoginForm
 * Formulaire de connexion.
 */
export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[LOGIN_FORM] Login with email/pass');
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      router.push('/dashboard');
    } catch (err: any) {
      console.error('[LOGIN_FORM] Erreur de connexion:', err);
      setError(getAuthErrorMessage(err, 'La connexion a échoué. Réessaie.') ?? '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-form">
      <h2>Connexion</h2>
      {error && <div className="form-error">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="email">Email</label>
          <input className="form-input" id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="password">Mot de passe</label>
          <input className="form-input" id="password" type="password" required value={password} onChange={e => setPassword(e.target.value)} />
          <Link href="/auth/forgot-password" style={{ alignSelf: 'flex-end', fontSize: '0.875rem' }}>Mot de passe oublié ?</Link>
        </div>
        <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
          {loading ? 'Connexion...' : 'Se connecter'}
        </button>
      </form>
      <div className="auth-divider">ou</div>
      <GoogleButton onError={setError} />
      <div style={{marginTop: '1rem'}}>
        Pas encore de compte ? <Link href="/auth/register">S'inscrire</Link>
      </div>
    </div>
  );
}
