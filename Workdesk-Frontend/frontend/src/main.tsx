import { StrictMode, lazy, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import { ConfirmProvider } from '@/components/ui/confirm';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { router } from '@/routes';
import { applyStoredTheme } from '@/hooks';
import './styles.css';

applyStoredTheme();

// After a redeploy, a tab on the previous build holds stale chunk names; reload once to pick up fresh ones.
window.addEventListener('vite:preloadError', () => {
  const now = Date.now();
  const last = Number(sessionStorage.getItem('chunkReloadedAt') || '0');
  if (now - last < 15_000) return;
  sessionStorage.setItem('chunkReloadedAt', String(now));
  window.location.reload();
});

const LoginPage = lazy(() => import('@/pages/LoginPage'));
const SsoCallback = lazy(() => import('@/pages/SsoCallback'));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
});

const ScreenFallback = () => <div className="min-h-screen bg-canvas" />;

/** Sign-in via MyHE SSO only. Access is whatever role MyHE granted; any signed-in user is in. */
function Gate() {
  const { authed, ready } = useAuth();
  useEffect(() => { if (!authed) queryClient.clear(); }, [authed]);

  // MyHE SSO handoff — reachable regardless of session state (the browser lands here signed OUT of
  // WorkDesk even though it's already signed into MyHE).
  if (window.location.pathname === '/sso/callback') {
    return <Suspense fallback={<ScreenFallback />}><SsoCallback /></Suspense>;
  }
  if (!authed) {
    return <Suspense fallback={<ScreenFallback />}><LoginPage /></Suspense>;
  }
  if (!ready) {
    return <ScreenFallback />;   // briefly loading the session's user + role
  }
  return <RouterProvider router={router} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <Gate />
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
