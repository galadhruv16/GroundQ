import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthSession } from '../../hooks/useAuthSession';
import { getSupabaseClient } from '../../lib/supabase';
import { generationManager } from '../services/generation-manager';
import { clearAllSessionCaches } from '../services/session-store';
import {
  AuthShell,
  GoogleButton,
  Icon,
  PortalDivider,
  PortalField,
} from '../components/ui';

function resolveSafeRedirect(rawRedirect: string | null): string {
  if (
    rawRedirect &&
    rawRedirect.startsWith('/') &&
    !rawRedirect.startsWith('//')
  ) {
    return rawRedirect;
  }
  return '/app';
}

function buildAuthSwitchPath(
  pathname: '/sign-in' | '/sign-up',
  rawRedirect: string | null,
): string {
  if (!rawRedirect) return pathname;
  const params = new URLSearchParams({ redirectTo: rawRedirect });
  return `${pathname}?${params.toString()}`;
}

function evaluatePassword(password: string) {
  const hasMinLen = password.length >= 8;
  const hasMixedCase = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasSymbolOrDigit = /[^A-Za-z0-9]/.test(password) || /\d/.test(password);
  const strengthScore =
    password.length === 0
      ? 0
      : (hasMinLen ? 2 : 1) +
        (hasMixedCase ? 1 : 0) +
        (hasSymbolOrDigit ? 1 : 0);
  const strengthClass =
    strengthScore === 0
      ? ''
      : strengthScore <= 1
        ? 'is-weak'
        : strengthScore <= 3
          ? 'is-fair'
          : 'is-strong';
  const strengthLabel =
    strengthScore === 0
      ? ''
      : strengthScore <= 1
        ? 'Weak'
        : strengthScore <= 3
          ? 'Fair'
          : 'Strong';

  return {
    hasMinLen,
    hasMixedCase,
    hasSymbolOrDigit,
    strengthScore,
    strengthClass,
    strengthLabel,
  };
}

function AuthModeTabs({
  activeMode,
  rawRedirect,
}: {
  activeMode: 'sign-in' | 'sign-up';
  rawRedirect: string | null;
}) {
  return (
    <nav aria-label="Authentication mode" className="auth-tabs">
      {activeMode === 'sign-in' ? (
        <span aria-current="page" className="is-active">
          Sign in
        </span>
      ) : (
        <Link to={buildAuthSwitchPath('/sign-in', rawRedirect)}>Sign in</Link>
      )}
      {activeMode === 'sign-up' ? (
        <span aria-current="page" className="is-active">
          Create account
        </span>
      ) : (
        <Link to={buildAuthSwitchPath('/sign-up', rawRedirect)}>
          Create account
        </Link>
      )}
    </nav>
  );
}

function PasswordStrengthMeter({
  password,
  showRules = false,
}: {
  password: string;
  showRules?: boolean;
}) {
  const {
    hasMinLen,
    hasMixedCase,
    hasSymbolOrDigit,
    strengthScore,
    strengthClass,
    strengthLabel,
  } = evaluatePassword(password);

  const rules = [
    { label: '8+ characters', met: hasMinLen },
    { label: 'Upper & lowercase', met: hasMixedCase },
    { label: 'Number or symbol', met: hasSymbolOrDigit },
  ];

  return (
    <div className="password-feedback">
      {password.length > 0 && (
        <div aria-label="Password strength" className="password-meter">
          {[1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className={strengthScore >= bar ? strengthClass : ''}
            />
          ))}
          <small className={strengthClass}>{strengthLabel}</small>
        </div>
      )}
      {showRules && (
        <ul aria-label="Password requirements" className="password-rules">
          {rules.map((rule) => (
            <li key={rule.label} className={rule.met ? 'is-met' : ''}>
              <Icon name="check" size={12} />
              <span>{rule.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SignInPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirectTo');
  const redirectTo = resolveSafeRedirect(rawRedirect);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const isBusy = isSubmitting || isGoogleLoading;

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const { error: signInError } =
        await getSupabaseClient().auth.signInWithPassword({
          email,
          password,
        });
      if (signInError) throw signInError;
      navigate(redirectTo);
    } catch (authError) {
      setError(
        authError instanceof Error ? authError.message : 'Unable to sign in.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const signInWithGoogle = async () => {
    setError(null);
    setIsGoogleLoading(true);
    try {
      const { error: oauthError } =
        await getSupabaseClient().auth.signInWithOAuth({
          options: { redirectTo: `${window.location.origin}${redirectTo}` },
          provider: 'google',
        });
      if (oauthError) throw oauthError;
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : 'Unable to start Google sign-in.',
      );
      setIsGoogleLoading(false);
    }
  };

  return (
    <AuthShell>
      <section aria-labelledby="sign-in-title" className="portal-card">
        <AuthModeTabs activeMode="sign-in" rawRedirect={rawRedirect} />
        <div className="portal-card-heading">
          <h1 id="sign-in-title">Welcome back</h1>
          <p>Sign in to access your study materials and question sets.</p>
        </div>
        <GoogleButton
          disabled={isBusy}
          isLoading={isGoogleLoading}
          onClick={signInWithGoogle}
        />
        <PortalDivider />
        <form onSubmit={signIn}>
          <PortalField
            id="sign-in-email"
            inputProps={{
              autoComplete: 'email',
              onChange: (event) => setEmail(event.target.value),
              required: true,
              value: email,
            }}
            label="Email"
            placeholder="you@example.com"
            type="email"
          />
          <PortalField
            action={{ label: 'Forgot password?', to: '/password-recovery' }}
            id="sign-in-password"
            inputProps={{
              autoComplete: 'current-password',
              onChange: (event) => setPassword(event.target.value),
              required: true,
              value: password,
            }}
            label="Password"
            placeholder="Enter your password"
            type="password"
          />
          {error && (
            <p className="portal-error" role="alert">
              {error}
            </p>
          )}
          <button className="portal-submit" disabled={isBusy} type="submit">
            {isSubmitting ? 'Signing in…' : 'Sign in'}{' '}
            <Icon name="arrow" size={16} />
          </button>
        </form>
        <p className="portal-switch">
          Don&apos;t have an account?{' '}
          <Link to={buildAuthSwitchPath('/sign-up', rawRedirect)}>
            Create account
          </Link>
        </p>
      </section>
    </AuthShell>
  );
}

export function CreateAccountPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirectTo');
  const redirectTo = resolveSafeRedirect(rawRedirect);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const isBusy = isSubmitting || isGoogleLoading;
  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const createAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    try {
      const { data, error: signUpError } =
        await getSupabaseClient().auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}${redirectTo}`,
          },
        });
      if (signUpError) throw signUpError;
      if (data.session) {
        navigate(redirectTo);
      } else {
        setNotice('Check your email to confirm your account, then sign in.');
      }
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : 'Unable to create your account.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const signUpWithGoogle = async () => {
    setError(null);
    setIsGoogleLoading(true);
    try {
      const { error: oauthError } =
        await getSupabaseClient().auth.signInWithOAuth({
          options: { redirectTo: `${window.location.origin}${redirectTo}` },
          provider: 'google',
        });
      if (oauthError) throw oauthError;
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : 'Unable to start Google sign-up.',
      );
      setIsGoogleLoading(false);
    }
  };

  return (
    <AuthShell>
      <section aria-labelledby="create-account-title" className="portal-card">
        <AuthModeTabs activeMode="sign-up" rawRedirect={rawRedirect} />
        <div className="portal-card-heading">
          <h1 id="create-account-title">Create your account</h1>
          <p>
            Start organizing your sources and generating grounded questions.
          </p>
        </div>
        <GoogleButton
          disabled={isBusy}
          isLoading={isGoogleLoading}
          onClick={signUpWithGoogle}
        />
        <PortalDivider />
        <form onSubmit={createAccount}>
          <PortalField
            id="full-name"
            inputProps={{
              autoComplete: 'name',
              onChange: (event) => setFullName(event.target.value),
              required: true,
              value: fullName,
            }}
            label="Full name"
            placeholder="Your full name"
          />
          <PortalField
            id="create-email"
            inputProps={{
              autoComplete: 'email',
              onChange: (event) => setEmail(event.target.value),
              required: true,
              value: email,
            }}
            label="Email"
            placeholder="you@example.com"
            type="email"
          />
          <PortalField
            id="create-password"
            inputProps={{
              autoComplete: 'new-password',
              minLength: 8,
              onChange: (event) => setPassword(event.target.value),
              required: true,
              value: password,
            }}
            label="Password"
            placeholder="Create a password"
            type="password"
          />
          <PasswordStrengthMeter password={password} showRules />
          <PortalField
            id="confirm-password"
            inputProps={{
              autoComplete: 'new-password',
              minLength: 8,
              onChange: (event) => setConfirmPassword(event.target.value),
              required: true,
              value: confirmPassword,
            }}
            label="Confirm password"
            placeholder="Re-enter your password"
            type="password"
          />
          {passwordsMismatch && (
            <p className="portal-field-hint is-error">
              Passwords do not match yet.
            </p>
          )}
          {error && (
            <p className="portal-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="portal-notice" role="status">
              {notice}
            </p>
          )}
          <button className="portal-submit" disabled={isBusy} type="submit">
            {isSubmitting ? 'Creating account…' : 'Create account'}{' '}
            <Icon name="arrow" size={16} />
          </button>
        </form>
        <p className="portal-switch">
          Already have an account?{' '}
          <Link to={buildAuthSwitchPath('/sign-in', rawRedirect)}>Sign in</Link>
        </p>
      </section>
    </AuthShell>
  );
}

export function PasswordRecoveryPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      const { error: resetError } =
        await getSupabaseClient().auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/update-password`,
        });
      if (resetError) throw resetError;
      setNotice(
        'If an account exists for this email, a reset link has been sent.',
      );
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : 'Unable to send a reset link.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <section aria-labelledby="recovery-title" className="portal-card">
        <div className="portal-card-heading">
          <h1 id="recovery-title">Reset your password</h1>
          <p>
            Enter the email address for your account and we&apos;ll send you a
            password reset link.
          </p>
        </div>
        <form onSubmit={resetPassword}>
          <PortalField
            id="recovery-email"
            inputProps={{
              autoComplete: 'email',
              onChange: (event) => setEmail(event.target.value),
              required: true,
              value: email,
            }}
            label="Email"
            placeholder="you@example.com"
            type="email"
          />
          {error && (
            <p className="portal-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="portal-notice" role="status">
              {notice}
            </p>
          )}
          <button
            className="portal-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Sending…' : 'Send reset link'}{' '}
            <Icon name="arrow" size={16} />
          </button>
        </form>
        <div className="portal-back-wrap">
          <Link className="portal-back-link" to="/sign-in">
            <Icon name="arrow" size={14} /> Back to sign in
          </Link>
        </div>
      </section>
    </AuthShell>
  );
}

export function UpdatePasswordPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuthSession();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const updatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!isLoading && !isAuthenticated) {
      setError(
        'Your password recovery link is missing or expired. Request a new reset link.',
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { error: updateError } = await getSupabaseClient().auth.updateUser({
        password,
      });
      if (updateError) throw updateError;
      clearAllSessionCaches();
      generationManager.clearAll();
      await getSupabaseClient().auth.signOut();
      navigate('/sign-in', { replace: true });
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : 'Unable to update your password.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <section aria-labelledby="update-password-title" className="portal-card">
        <div className="portal-card-heading">
          <h1 id="update-password-title">Choose a new password</h1>
          <p>Enter a new password for your GroundQ account.</p>
        </div>
        {!isLoading && !isAuthenticated && (
          <p className="portal-notice" role="status">
            Open this page from your password reset email link to authorize a
            password change.
          </p>
        )}
        <form onSubmit={updatePassword}>
          <PortalField
            id="new-password"
            inputProps={{
              autoComplete: 'new-password',
              minLength: 8,
              onChange: (event) => setPassword(event.target.value),
              required: true,
              value: password,
            }}
            label="New password"
            placeholder="Enter a new password"
            type="password"
          />
          <PasswordStrengthMeter password={password} />
          <PortalField
            id="confirm-new-password"
            inputProps={{
              autoComplete: 'new-password',
              minLength: 8,
              onChange: (event) => setConfirmPassword(event.target.value),
              required: true,
              value: confirmPassword,
            }}
            label="Confirm new password"
            placeholder="Re-enter your new password"
            type="password"
          />
          {passwordsMismatch && (
            <p className="portal-field-hint is-error">
              Passwords do not match yet.
            </p>
          )}
          {error && (
            <p className="portal-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="portal-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Updating…' : 'Update password'}{' '}
            <Icon name="arrow" size={16} />
          </button>
        </form>
        <div className="portal-back-wrap">
          <Link className="portal-back-link" to="/sign-in">
            <Icon name="arrow" size={14} /> Back to sign in
          </Link>
        </div>
      </section>
    </AuthShell>
  );
}
