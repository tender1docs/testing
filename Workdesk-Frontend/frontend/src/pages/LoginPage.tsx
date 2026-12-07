/**
 * WorkDesk has no login of its own — MyHE is the gate. An unauthenticated visitor is sent to the MyHE
 * dashboard to launch WorkDesk (which arrives back at /sso/callback with a one-time code). This screen
 * only shows if someone lands on WorkDesk directly without a session.
 */
import { API_BASE_URL, setAuthTokens } from '@/config/api';

const MYHE_URL = (import.meta.env.VITE_MYHE_URL as string | undefined) || 'https://myhe.in';
// DEV/TEST ONLY — baked in at build time. When "true" the screen also shows per-role dev-login buttons.
const DEV_AUTH = import.meta.env.VITE_DEV_AUTH === 'true';
const DEV_ROLES = ['Admin', 'Uploader', 'Approver', 'Viewer'] as const;

export default function LoginPage() {
  const go = () => { window.location.href = `${MYHE_URL.replace(/\/$/, '')}/dashboard`; };

  const devLogin = async (role: string) => {
    const res = await fetch(`${API_BASE_URL}/auth/dev-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) { alert(`Dev login failed (${res.status}). Is DevAuth enabled on the API?`); return; }
    const data = await res.json();
    setAuthTokens(data.accessToken, data.refreshToken);
    window.location.href = '/';   // full reload so AuthProvider re-reads /auth/me with the new token
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-white p-8 text-center shadow-card">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-900 text-lg font-bold text-white">
          P
        </div>
        <h1 className="text-xl font-semibold text-ink">Payment Desk</h1>
        <p className="mt-1 text-sm text-ink-muted">Payables &amp; receivables for the HE Group accounts team.</p>
        <button
          onClick={go}
          className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
        >
          Sign in with myHE
        </button>
        <p className="mt-4 text-xs text-ink-faint">You&apos;ll be returned here once myHE signs you in.</p>

        {DEV_AUTH && (
          <div className="mt-6 border-t border-line pt-5 text-left">
            <p className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-amber-600">
              Dev login — testing only
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEV_ROLES.map((role) => (
                <button
                  key={role}
                  onClick={() => devLogin(role)}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink transition-colors hover:bg-canvas"
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
