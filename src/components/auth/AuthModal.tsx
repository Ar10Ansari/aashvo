import React, { useId, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import {
  X,
  User as UserIcon,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { TurnstileWidget, isTurnstileClientEnabled } from '../security/TurnstileWidget';
import {
  signInWithBackend,
  signInWithGoogleBackend,
  signUpWithBackend,
  forgotPasswordWithBackend,
  resetPasswordWithBackend,
  resendVerificationWithBackend,
  isValidPassword,
  isValidEmail,
} from '../../services/authService';

interface AuthModalProps {
  onClose: () => void;
}

type AuthMode = 'signin' | 'signup' | 'forgot' | 'recovery';

// Inline legal links inside the registration consent line. Always underlined so they
// are distinguishable from the surrounding sentence by more than colour alone.
const LEGAL_LINK_CLASS =
  'inline font-semibold text-forest-700 underline underline-offset-2 hover:text-forest-900 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-600';

export const AuthModal: React.FC<AuthModalProps> = ({ onClose }) => {
  const { setCurrentUser, authModalMode, setAuthModalMode, openLegalModal, isLegalModalOpen } =
    useApp();
  const [mode, setMode] = useState<AuthMode>((authModalMode as AuthMode) || 'signin');
  const panelRef = useRef<HTMLDivElement>(null);
  const pressStartedOnScrim = useRef(false);
  const fieldId = useId();
  // Scroll lock, focus trap, Escape (top dialog only) and focus return to the opener.
  useDialog(panelRef, { onClose });

  // The legal modal stacks above this dialog. While it is open this dialog is inert (no
  // keyboard or screen-reader access to the covered form); on close, focus returns to the
  // consent link that opened it.
  const legalTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const openLegalFromConsent =
    (tab: 'terms' | 'privacy' | 'safety') => (e: React.MouseEvent<HTMLButtonElement>) => {
      legalTriggerRef.current = e.currentTarget;
      openLegalModal(tab);
    };
  React.useEffect(() => {
    if (isLegalModalOpen || !legalTriggerRef.current) return;
    legalTriggerRef.current.focus();
    legalTriggerRef.current = null;
  }, [isLegalModalOpen]);

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [emailUnconfirmed, setEmailUnconfirmed] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  // Sync with global authModalMode
  React.useEffect(() => {
    if (authModalMode) {
      setMode(authModalMode);
    }
  }, [authModalMode]);

  // Password validation hint
  const passwordValidation = password.length > 0 ? isValidPassword(password) : null;

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!isValidEmail(email)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setLoading(true);
    setEmailUnconfirmed(false);
    try {
      const res = await signInWithBackend(email, password);
      if (res.success && res.user) {
        setCurrentUser(res.user);
        onClose();
      } else {
        setErrorMessage(res.error || 'Invalid email or password.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!isValidEmail(email)) {
      setErrorMessage('Please enter your email address to resend verification.');
      return;
    }
    setResendingEmail(true);
    try {
      const res = await resendVerificationWithBackend(email);
      if (res.success) {
        setSuccessMessage(res.message || 'Verification email resent! Please check your inbox.');
      } else {
        setErrorMessage(res.error || 'Failed to resend verification email.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to resend verification email.');
    } finally {
      setResendingEmail(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!fullName.trim() || fullName.trim().length < 2) {
      setErrorMessage('Please enter your full name (at least 2 characters).');
      return;
    }

    if (!isValidEmail(email)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    const check = isValidPassword(password);
    if (!check.valid) {
      setErrorMessage(check.reason || 'Password does not meet requirements.');
      return;
    }

    if (isTurnstileClientEnabled() && !turnstileToken) {
      setErrorMessage('Please complete the human verification check first.');
      return;
    }

    setLoading(true);
    try {
      const res = await signUpWithBackend(
        {
          email,
          password,
          fullName,
        },
        'renter',
        turnstileToken,
      );

      if (res.success && res.user) {
        setCurrentUser(res.user);
        onClose();
      } else {
        setErrorMessage(res.error || 'Registration failed.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!isValidEmail(email)) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }

    if (isTurnstileClientEnabled() && !turnstileToken) {
      setErrorMessage('Please complete the human verification check first.');
      return;
    }

    setLoading(true);
    try {
      const res = await forgotPasswordWithBackend(email, turnstileToken);
      if (res.success) {
        setSuccessMessage(
          'If an account exists with this email, password reset instructions have been sent to your inbox.',
        );
      } else {
        setErrorMessage(res.error || 'Failed to request password reset.');
      }
    } catch {
      setSuccessMessage(
        'If an account exists with this email, password reset instructions have been sent.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const check = isValidPassword(password);
    if (!check.valid) {
      setErrorMessage(check.reason || 'Password does not meet requirements.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const recoveryToken = urlParams.get('token') || '';
    if (!recoveryToken) {
      setErrorMessage(
        'Missing password reset token in URL. Please open the link received in your reset email.',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await resetPasswordWithBackend(recoveryToken, password);
      if (res.success) {
        setSuccessMessage(
          'Your password has been updated successfully! Please sign in with your new password.',
        );
        setTimeout(() => {
          setMode('signin');
          setAuthModalMode('signin');
          setPassword('');
          setConfirmPassword('');
          setSuccessMessage(null);
        }, 2500);
      } else {
        setErrorMessage(res.error || 'Password update failed.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Password update failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!googleClientId) {
      setErrorMessage(
        'Google OAuth is not configured in this environment (missing VITE_GOOGLE_CLIENT_ID). Please sign in or register with your email and password.',
      );
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);

      if (typeof window !== 'undefined' && !(window as any).google?.accounts?.id) {
        await new Promise<void>((resolve, reject) => {
          const existing = document.getElementById('google-gsi-script');
          if (existing) {
            existing.addEventListener('load', () => resolve());
            existing.addEventListener('error', () =>
              reject(new Error('Failed to load Google Identity Services.')),
            );
            return;
          }
          const script = document.createElement('script');
          script.id = 'google-gsi-script';
          script.src = 'https://accounts.google.com/gsi/client';
          script.async = true;
          script.defer = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Google Identity Services.'));
          document.head.appendChild(script);
        });
      }

      const google = (window as any).google;
      if (!google?.accounts?.id) {
        throw new Error('Google Identity Services SDK could not be initialized.');
      }

      google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) {
            setErrorMessage('Google authentication did not return a credential.');
            setLoading(false);
            return;
          }
          try {
            setLoading(true);
            const res = await signInWithGoogleBackend(response.credential);
            if (res.success && res.user) {
              setCurrentUser(res.user);
              onClose();
            } else {
              setErrorMessage(res.error || 'Google sign-in failed.');
            }
          } catch (err: unknown) {
            setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
          } finally {
            setLoading(false);
          }
        },
      });

      google.accounts.id.prompt((notification: any) => {
        if (
          notification?.isNotDisplayed?.() ||
          notification?.isSkippedMoment?.() ||
          notification?.isDismissedMoment?.()
        ) {
          setLoading(false);
          if (notification?.isNotDisplayed?.()) {
            const reason =
              typeof notification.getNotDisplayedReason === 'function'
                ? notification.getNotDisplayedReason()
                : '';
            if (reason === 'unregistered_origin') {
              setErrorMessage(
                'Google Sign-In failed: This origin is not authorized in Google Cloud Console. Please check Authorized JavaScript Origins.',
              );
            } else if (reason === 'opt_out_or_nested_iframe' || reason === 'suppressed_by_user') {
              setErrorMessage(
                'Google Sign-In prompt was suppressed by browser settings. Please sign in or register with your email and password.',
              );
            }
          }
        }
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to initialize Google Sign-In.');
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-scrim flex items-end sm:items-center justify-center sm:p-6"
      onMouseDown={(e) => {
        pressStartedOnScrim.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // Close only for a press that both starts and ends on the scrim, so a text
        // selection dragged out of a field does not dismiss the form.
        if (pressStartedOnScrim.current && e.target === e.currentTarget) onClose();
        pressStartedOnScrim.current = false;
      }}
      {...(isLegalModalOpen ? { inert: '' } : {})}
    >
      <div
        ref={panelRef}
        className="bg-surface w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] overflow-y-auto pb-safe border border-charcoal-900/10"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-auth-title"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 px-5 sm:px-6 py-4 border-b border-charcoal-900/10 flex items-center justify-between gap-3 bg-canvas">
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="text-caption font-bold uppercase tracking-wider text-forest-700">
                Aashvo Account
              </span>
            </div>
            <h2
              id="modal-auth-title"
              className="font-serif text-lg sm:text-xl font-bold text-forest-900 mt-0.5"
            >
              {mode === 'signin' && 'Welcome Back'}
              {mode === 'signup' && 'Create Your Account'}
              {mode === 'forgot' && 'Reset Password'}
              {mode === 'recovery' && 'Set New Password'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center text-charcoal-500 hover:text-charcoal-800 rounded-full hover:bg-ivory-300 transition-colors duration-200"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 sm:px-6 pt-1 border-b border-charcoal-900/10 flex items-center justify-between text-sm font-semibold text-charcoal-600 bg-surface">
          <div className="flex space-x-4">
            <button
              type="button"
              aria-pressed={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`min-h-[44px] px-1 border-b-2 transition-colors duration-200 ${
                mode === 'signin'
                  ? 'border-forest-700 text-forest-900 font-bold'
                  : 'border-transparent text-charcoal-500 hover:text-charcoal-800'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              aria-pressed={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`min-h-[44px] px-1 border-b-2 transition-colors duration-200 ${
                mode === 'signup'
                  ? 'border-forest-700 text-forest-900 font-bold'
                  : 'border-transparent text-charcoal-500 hover:text-charcoal-800'
              }`}
            >
              Register
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6">
          {/* Alerts */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 flex flex-col space-y-2"
            >
              <div className="flex items-start space-x-2">
                <AlertCircle
                  className="w-4 h-4 text-danger flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
              {emailUnconfirmed && (
                <div className="pl-6 pt-1">
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={resendingEmail}
                    className="min-h-[44px] text-sm bg-forest-800 hover:bg-forest-900 text-white font-semibold px-4 py-1.5 rounded-xl shadow-sm transition-colors duration-200 disabled:opacity-50"
                  >
                    {resendingEmail ? 'Sending Link...' : 'Resend Verification Link'}
                  </button>
                </div>
              )}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-4 p-3 bg-success/10 border border-success/20 rounded-xl text-sm text-success flex items-start space-x-2"
            >
              <CheckCircle2
                className="w-4 h-4 text-success flex-shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{successMessage}</span>
            </div>
          )}

          {/* 1. SIGN IN FORM */}
          {mode === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label
                  htmlFor={`${fieldId}-email-address`}
                  className="block text-xs font-semibold text-charcoal-700 mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-email-address`}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. yourname@example.com"
                    required
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={`${fieldId}-password`}
                    className="block text-xs font-semibold text-charcoal-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setErrorMessage(null);
                      setSuccessMessage(null);
                    }}
                    className="min-h-[44px] inline-flex items-center text-sm font-medium text-forest-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-password`}
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] w-full py-3 bg-forest-800 hover:bg-forest-900 active:bg-forest-950 text-white rounded-xl text-sm font-semibold shadow-md transition-colors duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-charcoal-900/10" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-surface px-2 text-charcoal-500 font-semibold">Or</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="min-h-[44px] w-full py-2.5 border border-charcoal-900/10 hover:bg-ivory-100 rounded-xl text-sm font-semibold text-charcoal-800 transition-colors duration-200 flex items-center justify-center space-x-2"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </form>
          )}

          {/* 2. REGISTER FORM */}
          {mode === 'signup' && (
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <label
                  htmlFor={`${fieldId}-full-name`}
                  className="block text-xs font-semibold text-charcoal-700 mb-1"
                >
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-full-name`}
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    required
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`${fieldId}-email-address-2`}
                  className="block text-xs font-semibold text-charcoal-700 mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-email-address-2`}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. priya@university.ac.in"
                    required
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`${fieldId}-password-2`}
                  className="block text-xs font-semibold text-charcoal-700 mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-password-2`}
                    aria-describedby={passwordValidation ? `${fieldId}-password-hint` : undefined}
                    aria-invalid={passwordValidation ? !passwordValidation.valid : undefined}
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    required
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
                {passwordValidation && !passwordValidation.valid && (
                  <p id={`${fieldId}-password-hint`} className="text-caption text-amber-800 mt-1">
                    {passwordValidation.reason}
                  </p>
                )}
                {passwordValidation && passwordValidation.valid && (
                  <p
                    id={`${fieldId}-password-hint`}
                    className="text-caption text-success mt-1 flex items-center space-x-1"
                  >
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    <span>Strong password</span>
                  </p>
                )}
              </div>

              {/* Consent line: each policy with a tab in the legal modal opens it on that tab.
                  The legal modal stacks above this one, so the typed form values are kept. */}
              <p className="text-caption text-charcoal-500 leading-relaxed">
                By registering, you agree to Aashvo&apos;s{' '}
                <button
                  type="button"
                  onClick={openLegalFromConsent('terms')}
                  aria-haspopup="dialog"
                  className={LEGAL_LINK_CLASS}
                >
                  Terms of Service
                </button>
                ,{' '}
                <button
                  type="button"
                  onClick={openLegalFromConsent('privacy')}
                  aria-haspopup="dialog"
                  className={LEGAL_LINK_CLASS}
                >
                  Privacy Policy
                </button>
                , Community Guidelines and{' '}
                <button
                  type="button"
                  onClick={openLegalFromConsent('safety')}
                  aria-haspopup="dialog"
                  className={LEGAL_LINK_CLASS}
                >
                  Zero-Advance-Payment Safety Policy
                </button>
                .
              </p>

              <TurnstileWidget action="register" onTokenChange={setTurnstileToken} />

              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] w-full py-3 bg-forest-800 hover:bg-forest-900 active:bg-forest-950 text-white rounded-xl text-sm font-semibold shadow-md transition-colors duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-charcoal-900/10" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-surface px-2 text-charcoal-500 font-semibold">Or</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="min-h-[44px] w-full py-2.5 border border-charcoal-900/10 hover:bg-ivory-100 rounded-xl text-sm font-semibold text-charcoal-800 transition-colors duration-200 flex items-center justify-center space-x-2"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Sign up with Google</span>
              </button>
            </form>
          )}

          {/* 3. FORGOT PASSWORD */}
          {mode === 'forgot' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <p className="text-sm text-charcoal-500 leading-relaxed">
                Enter your registered email address. If an account exists, we will send instructions
                to reset your password.
              </p>

              <div>
                <label
                  htmlFor={`${fieldId}-registered-email`}
                  className="block text-xs font-semibold text-charcoal-700 mb-1"
                >
                  Registered Email
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-registered-email`}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. yourname@example.com"
                    required
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
              </div>

              <TurnstileWidget action="forgot_password" onTokenChange={setTurnstileToken} />

              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] w-full py-3 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold shadow-md transition-colors duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                <span>{loading ? 'Sending...' : 'Send Reset Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="min-h-[44px] w-full text-center text-sm text-forest-700 hover:underline font-medium"
              >
                ← Back to Sign In
              </button>
            </form>
          )}

          {/* 4. RECOVERY (SET NEW PASSWORD) */}
          {mode === 'recovery' && (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <p className="text-sm text-charcoal-500 leading-relaxed">
                Create a strong new password for your Aashvo account.
              </p>

              <div>
                <label
                  htmlFor={`${fieldId}-new-password`}
                  className="block text-xs font-semibold text-charcoal-700 mb-1"
                >
                  New Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-new-password`}
                    aria-describedby={passwordValidation ? `${fieldId}-password-hint` : undefined}
                    aria-invalid={passwordValidation ? !passwordValidation.valid : undefined}
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    required
                    disabled={loading}
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
                {passwordValidation && !passwordValidation.valid && (
                  <p id={`${fieldId}-password-hint`} className="text-caption text-amber-800 mt-1">
                    {passwordValidation.reason}
                  </p>
                )}
                {passwordValidation && passwordValidation.valid && (
                  <p
                    id={`${fieldId}-password-hint`}
                    className="text-caption text-success mt-1 flex items-center space-x-1"
                  >
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    <span>Strong password</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${fieldId}-confirm-new-password`}
                  className="block text-xs font-semibold text-charcoal-700 mb-1"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id={`${fieldId}-confirm-new-password`}
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    required
                    disabled={loading}
                    className="min-h-[44px] w-full pl-10 pr-4 py-2.5 bg-ivory-50 rounded-xl border border-charcoal-200 text-base sm:text-sm text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-600 focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] w-full py-3 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold shadow-md transition-colors duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                <span>{loading ? 'Updating Password...' : 'Save New Password'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="min-h-[44px] w-full text-center text-sm text-forest-700 hover:underline font-medium"
              >
                ← Back to Sign In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
