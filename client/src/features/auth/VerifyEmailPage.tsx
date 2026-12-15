import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { authService } from '../../services/authService';
import { extractErrorMessage } from '../../utils/formatters';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const email = searchParams.get('email');

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification link is missing a token.');
      return;
    }

    let cancelled = false;
    authService
      .verifyEmail(token, email)
      .then((res) => {
        if (!cancelled) {
          setStatus('success');
          setMessage(res.message);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatus('error');
          setMessage(extractErrorMessage(err, 'Verification link is invalid or expired.'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, email]);

  return (
    <AuthLayout
      title="Email Verification"
      subtitle="Activating your Optim clinician account"
    >
      <div className="space-y-4 py-4 text-center">
        {status === 'loading' && (
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-blue-600" />
        )}
        {status === 'success' && (
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
        )}
        {status === 'error' && (
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <XCircle className="h-6 w-6" />
          </div>
        )}

        <p className="text-sm font-medium text-slate-700">{message}</p>

        {status !== 'loading' && (
          <div className="pt-2">
            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Proceed to Sign In
            </Link>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}

