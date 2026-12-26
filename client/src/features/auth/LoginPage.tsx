import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, AlertCircle, Send, Sparkles } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { Button } from '../../components/Button';
import { GoogleSignInButton } from '../../components/GoogleSignInButton';
import { authService } from '../../services/authService';
import { useAuth } from './AuthContext';
import { useToast } from '../../components/Toast';
import { extractErrorMessage } from '../../utils/formatters';
import type { User } from '../../types';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);

  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/dashboard';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNeedsVerification(false);

    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }

    setIsLoading(true);
    try {
      const data = await authService.login({ email: email.trim(), password });
      setUser(data.user);
      showToast(`Welcome back, ${data.user.name}`);
      navigate(from, { replace: true });
    } catch (err: unknown) {
      const msg = extractErrorMessage(err, 'Unable to sign in');
      setError(msg);
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
      if (code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) return;
    setResending(true);
    try {
      const res = await authService.resendVerification(email.trim());
      showToast(res.message);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to resend verification email'), 'error');
    } finally {
      setResending(false);
    }
  };

  const handleGoogleSuccess = (loggedInUser: User) => {
    setError('');
    setNeedsVerification(false);
    setUser(loggedInUser);
    showToast(`Welcome, ${loggedInUser.name}`);
    navigate(from, { replace: true });
  };

  const handleGoogleError = (message: string) => {
    setNeedsVerification(false);
    setError(message);
  };

  const handleDemoLogin = async () => {
    if (isLoading || demoLoading) return;
    setError('');
    setNeedsVerification(false);
    setDemoLoading(true);
    try {
      const data = await authService.demoLogin();
      setUser(data.user);
      showToast(`Signed in to Optim Demo (${data.user.name})`);
      navigate(from, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in with the demo account'));
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to Optim"
      subtitle="Access your retinal screening & patient EHR workspace"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            {needsVerification && (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 underline"
              >
                <Send className="h-3.5 w-3.5" />
                {resending ? 'Sending link...' : 'Resend verification email'}
              </button>
            )}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="doctor@hospital.org"
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isLoading}
          disabled={demoLoading}
        >
          Sign In
        </Button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="mx-3 shrink-0 text-xs font-semibold uppercase tracking-wider text-slate-400">
            or
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <GoogleSignInButton
          onSuccess={handleGoogleSuccess}
          onError={handleGoogleError}
          disabled={isLoading || demoLoading}
        />

        <div className="space-y-2 pt-1">
          <Button
            type="button"
            variant="teal"
            size="lg"
            className="w-full"
            isLoading={demoLoading}
            disabled={isLoading}
            onClick={handleDemoLogin}
            icon={<Sparkles className="h-4 w-4" />}
          >
            Login as Demo User
          </Button>
          <p className="text-center text-xs text-slate-500">
            Explore Optim without creating an account.
          </p>
          <p className="text-center text-[11px] leading-relaxed text-slate-400">
            Shared demo account — use anonymized or synthetic retinal images only; do not upload
            real patient information.
          </p>
        </div>

        <p className="pt-2 text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-semibold text-blue-600 hover:text-blue-700">
            Create clinician account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

