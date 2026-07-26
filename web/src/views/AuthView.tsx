import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';

export function AuthView() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') await signIn(email.trim(), password);
      else await signUp(email.trim(), password, name.trim() || email.split('@')[0]);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not reach the server. Make sure the API is running.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="card auth-card">
        <div className="auth-brand" style={{ flexDirection: 'column', gap: 4, textAlign: 'center' }}>
          <img
            src="/logo.png"
            alt="ajwa-in"
            width={132}
            height={132}
            style={{ objectFit: 'contain' }}
          />
        </div>

        <h1 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.008em', marginBottom: 4 }}>
          {mode === 'signin' ? 'Sign in' : 'Create your account'}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>
          {mode === 'signin'
            ? 'Pick up where you left off.'
            : 'You start with a sample semester so the board is never empty.'}
        </p>

        {error && <div className="auth-error">{error}</div>}

        {mode === 'signup' && (
          <div className="field">
            <label htmlFor="name">Name</label>
            <input
              id="name"
              className="input"
              value={name}
              placeholder="Rohan"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            placeholder="you@school.edu"
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            className="input"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            placeholder={mode === 'signup' ? 'At least 8 characters' : ''}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submit();
            }}
          />
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 6 }}
          onClick={() => void submit()}
          disabled={busy}
        >
          {busy ? 'Working…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>

        <p className="auth-switch">
          {mode === 'signin' ? 'No account yet?' : 'Already have an account?'}
          <button
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError('');
            }}
          >
            {mode === 'signin' ? 'Create one' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}
