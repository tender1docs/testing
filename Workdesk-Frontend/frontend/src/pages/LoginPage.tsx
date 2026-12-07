/**
 * WorkDesk has no login of its own — MyHE is the gate. An unauthenticated visitor is sent to the MyHE
 * dashboard to launch WorkDesk (which arrives back at /sso/callback with a one-time code). This screen
 * only shows if someone lands on WorkDesk directly without a session.
 */
const MYHE_URL = (import.meta.env.VITE_MYHE_URL as string | undefined) || 'https://myhe.in';

export default function LoginPage() {
  const go = () => { window.location.href = `${MYHE_URL.replace(/\/$/, '')}/dashboard`; };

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
      </div>
    </div>
  );
}
