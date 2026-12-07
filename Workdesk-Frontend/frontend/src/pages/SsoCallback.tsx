/**
 * Handles the MyHE redirect (…/sso/callback?code=...). Posts the code to /api/auth/sso, stores the
 * returned Workdesk session with the existing setAuthTokens() helper, then enters the app — no
 * separate Workdesk login step. Reachable regardless of session state; see main.tsx's Gate().
 */
import { useEffect, useState } from 'react';
import { API_BASE_URL, setAuthTokens } from '@/config/api';

const MYHE_URL = (import.meta.env.VITE_MYHE_URL as string | undefined) || 'https://myhe.in';

export default function SsoCallback() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('code');
    if (!code) {
      setError('This sign-in link is missing its code.');
      return;
    }

    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/sso`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.detail || body.title || 'Sign-in failed.');
        }
        const data = await res.json();
        setAuthTokens(data.accessToken, data.refreshToken);
        window.location.replace('/'); // hard nav so the app re-reads /auth/me with the new session
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Sign-in failed.');
      }
    })();
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas dark:bg-[#0B0F12]">
      <div className="text-center">
        {!error ? (
          <>
            <div className="mx-auto mb-4 h-7 w-7 animate-spin rounded-full border-[3px] border-brand-200 border-t-brand-600" />
            <p className="text-sm text-ink-muted">Signing you in…</p>
          </>
        ) : (
          <>
            <p className="mb-3 text-sm text-rose-600">{error}</p>
            <a href={MYHE_URL} className="text-sm font-medium text-brand-600 hover:underline">Back to MyHE</a>
          </>
        )}
      </div>
    </div>
  );
}
