import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { authService } from '../services/authService';
import type { User } from '../types';
import { extractErrorMessage } from '../utils/formatters';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdApi;
      };
    };
  }
}

interface GoogleSignInButtonProps {
  onSuccess: (user: User) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
const IS_CONFIGURED =
  Boolean(GOOGLE_CLIENT_ID) && GOOGLE_CLIENT_ID !== 'YOUR_GOOGLE_WEB_CLIENT_ID';

export function GoogleSignInButton({
  onSuccess,
  onError,
  disabled = false,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const submittingRef = useRef(false);
  const callbacksRef = useRef({ onSuccess, onError });
  callbacksRef.current = { onSuccess, onError };

  const [isGisReady, setIsGisReady] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (!IS_CONFIGURED) return;

    let cancelled = false;
    let pollTimer: number | undefined;
    let resizeObserver: ResizeObserver | undefined;

    const handleCredentialResponse = async (response: GoogleCredentialResponse) => {
      if (submittingRef.current) return;

      const credential = response?.credential;
      if (!credential) {
        callbacksRef.current.onError(
          'Google sign-in did not return a valid credential. Please try again.'
        );
        return;
      }

      submittingRef.current = true;
      setIsVerifying(true);
      try {
        const res = await authService.googleLogin(credential);
        callbacksRef.current.onSuccess(res.user);
      } catch (err) {
        callbacksRef.current.onError(
          extractErrorMessage(err, 'Google sign-in failed. Please try again.')
        );
      } finally {
        submittingRef.current = false;
        if (!cancelled) setIsVerifying(false);
      }
    };

    const renderGoogleButton = () => {
      const gis = window.google?.accounts?.id;
      const el = containerRef.current;
      if (!gis || !el || cancelled) return false;

      gis.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredentialResponse,
        ux_mode: 'popup',
      });

      const renderSized = () => {
        if (!containerRef.current || cancelled) return;
        const width = Math.min(Math.max(containerRef.current.offsetWidth || 320, 220), 400);
        containerRef.current.innerHTML = '';
        gis.renderButton(containerRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          width,
        });
      };

      renderSized();
      setIsGisReady(true);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => renderSized());
        resizeObserver.observe(el);
      }

      return true;
    };

    if (!renderGoogleButton()) {
      let attempts = 0;
      pollTimer = window.setInterval(() => {
        attempts += 1;
        if (renderGoogleButton() || attempts >= 40) {
          window.clearInterval(pollTimer);
        }
      }, 150);
    }

    return () => {
      cancelled = true;
      if (pollTimer) window.clearInterval(pollTimer);
      resizeObserver?.disconnect();
    };
  }, []);

  const handleFallbackClick = () => {
    if (!IS_CONFIGURED) {
      onError(
        'Google Sign-In is not configured yet. Add VITE_GOOGLE_CLIENT_ID to client/.env.'
      );
      return;
    }
    onError(
      'Google Identity Services could not load. Please check your internet connection or allow accounts.google.com.'
    );
  };

  return (
    <div className="relative w-full">
      {isVerifying && (
        <div
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span>Signing in with Google...</span>
        </div>
      )}

      <div
        className={`${isVerifying ? 'hidden' : 'block'} ${
          disabled ? 'pointer-events-none opacity-60' : ''
        }`}
      >
        {/* Official Google Identity Services button mount */}
        <div
          ref={containerRef}
          className={`flex min-h-[44px] w-full items-center justify-center ${
            IS_CONFIGURED && isGisReady ? 'block' : 'hidden'
          }`}
          data-testid="google-gsi-container"
        />

        {/* Fallback styled button when GIS is loading, offline, or client ID is placeholder */}
        {(!IS_CONFIGURED || !isGisReady) && (
          <button
            type="button"
            disabled={disabled || isVerifying}
            onClick={handleFallbackClick}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>
        )}
      </div>
    </div>
  );
}

