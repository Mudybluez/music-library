import { useState, type FormEvent } from 'react';
import { APP_NAME } from '../config';
import { IconClose, IconEye, IconEyeOff } from '../icons';

export type AuthMode = 'login' | 'register';

interface AuthModalProps {
  open: boolean;
  onClose(): void;
  onSubmit(mode: AuthMode, username: string, password: string): Promise<void>;
}

export function AuthModal({ open, onClose, onSubmit }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const validate = (): string => {
    if (username.trim().length < 3) return 'Username must be at least 3 characters.';
    if (password.length < 6) return 'Password must be at least 6 characters.';
    return '';
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setLoading(true);
    try {
      await onSubmit(mode, username.trim(), password);
      setUsername('');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close icon-btn" onClick={onClose} aria-label="Close">
          <IconClose size={18} />
        </button>

        <div className="modal-brand">
          <img src="/favicon.svg" alt="" />
          <h2>{mode === 'login' ? 'Welcome back' : `Join ${APP_NAME}`}</h2>
          <p>{mode === 'login' ? 'Sign in to access your library.' : 'Create an account to save music.'}</p>
        </div>

        <form onSubmit={submit} className="modal-form">
          <input
            type="text"
            className="modal-input"
            placeholder="Username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <div className="password-wrap">
            <input
              type={showPassword ? 'text' : 'password'}
              className="modal-input"
              placeholder="Password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="icon-btn password-eye"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <IconEyeOff size={17} /> : <IconEye size={17} />}
            </button>
          </div>

          {error && <div className="modal-error" role="alert">{error}</div>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="modal-switch">
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button
            className="btn-text"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
          >
            {mode === 'login' ? 'Sign Up' : 'Sign In'}
          </button>
        </div>
      </div>
    </div>
  );
}
