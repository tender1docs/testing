import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ArrowLeft, Bell, Calendar, ChevronDown, LineChart, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { Avatar } from '@/components/ui';

const MYHE_URL = ((import.meta.env.VITE_MYHE_URL as string | undefined) || 'https://myhe.in').replace(/\/$/, '');

const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin', uploader: 'Uploader', approver: 'Approver', viewer: 'Viewer',
};

type Alert = { msg: string; kind: string; at: number; by?: string };
const ALERTS_KEY = 'pd.alerts';
const SEEN_KEY = 'pd.alerts.seen';
const loadAlerts = (): Alert[] => { try { return JSON.parse(localStorage.getItem(ALERTS_KEY) || '[]'); } catch { return []; } };

/** Sync button in the topbar. Tells the desk island to pull the latest from the server via a
 *  `workdesk:sync` event (the island owns the actual sync). Spins briefly for feedback. */
function SyncButton() {
  const [spin, setSpin] = useState(false);
  const sync = () => {
    setSpin(true);
    window.dispatchEvent(new CustomEvent('workdesk:sync'));
    setTimeout(() => setSpin(false), 900);
  };
  return (
    <button onClick={sync} title="Sync — pull the latest entries and balances from the server" aria-label="Sync"
      className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-ink">
      <RefreshCw className={`h-[18px] w-[18px] ${spin ? 'animate-spin' : ''}`} />
    </button>
  );
}

/** Notifications bell shown left of the user icon. Fed by `workdesk:alert` events the desk dispatches
 *  (save confirmations, errors). Keeps the last 30, with an unread dot until opened. */
function AlertsBell() {
  const [alerts, setAlerts] = useState<Alert[]>(loadAlerts);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<number>(() => +(localStorage.getItem(SEEN_KEY) || 0));

  useEffect(() => {
    const onAlert = (e: Event) => {
      const d = (e as CustomEvent).detail as Alert;
      if (!d || !d.msg) return;
      setAlerts((prev) => {
        const next = [{ msg: d.msg, kind: d.kind || 'info', at: d.at || Date.now(), by: d.by }, ...prev].slice(0, 30);
        try { localStorage.setItem(ALERTS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    };
    window.addEventListener('workdesk:alert', onAlert);
    return () => window.removeEventListener('workdesk:alert', onAlert);
  }, []);

  const unread = alerts.filter((a) => a.at > seen).length;
  const toggle = () => {
    setOpen((v) => {
      const nv = !v;
      if (nv) { const now = Date.now(); setSeen(now); try { localStorage.setItem(SEEN_KEY, String(now)); } catch { /* ignore */ } }
      return nv;
    });
  };
  const clear = () => { setAlerts([]); try { localStorage.removeItem(ALERTS_KEY); } catch { /* ignore */ } };

  return (
    <div className="relative" onMouseLeave={() => setOpen(false)}>
      <button onClick={toggle} title="Alerts" aria-label={`Alerts${unread ? `, ${unread} new` : ''}`}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-ink">
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-20 pt-2">
            <div className="w-80 overflow-hidden rounded-xl border border-line bg-white shadow-lift">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="text-sm font-semibold text-ink">Alerts</span>
                {alerts.length > 0 && (
                  <button onClick={clear} className="text-xs font-medium text-ink-muted hover:text-ink">Clear</button>
                )}
              </div>
              {alerts.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-ink-muted">No alerts yet.</div>
              ) : (
                <ul className="max-h-80 overflow-y-auto">
                  {alerts.map((a, i) => (
                    <li key={i} className="flex gap-2.5 border-b border-line px-4 py-2.5 last:border-0">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.kind === 'warn' ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                      <div className="min-w-0">
                        <div className="text-sm text-ink">{a.msg}</div>
                        <div className="text-xs text-ink-muted">
                          {new Date(a.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          {a.by ? ` · ${a.by}` : ''}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** The myHE chrome: a sticky monochrome top bar (app brand left · back to myHE + user right), with the desk below it. */
export function AppLayout() {
  const { user, role, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6">
          <a href="/" className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[13px] font-extrabold tracking-tight text-white"
              style={{ backgroundColor: '#0B0B0C' }}
            >
              PD
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold text-ink">Payment Desk</span>
              <span className="block text-xs text-ink-muted">Payments</span>
            </span>
          </a>

          <div className="flex items-center gap-1">
            <a href={`${MYHE_URL}/dashboard`} title="Back to myHE"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:bg-brand-50 hover:text-ink">
              <ArrowLeft className="h-4 w-4 shrink-0" /><span className="hidden sm:inline">Back to myHE</span>
            </a>
            <SyncButton />
            <a href="#calendar" title="Calendar" aria-label="Calendar"
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-ink">
              <Calendar className="h-[18px] w-[18px]" />
            </a>
            <a href="#project" title="Forecast" aria-label="Forecast"
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-ink">
              <LineChart className="h-[18px] w-[18px]" />
            </a>
            <AlertsBell />
            <div className="relative" onMouseLeave={() => setOpen(false)}>
            <button onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-brand-50">
              <Avatar initials={user?.initials ?? '?'} className="h-8 w-8" />
              <span className="hidden text-sm font-medium text-ink-soft sm:block">{user?.fullName}</span>
              <ChevronDown className="h-4 w-4 text-ink-faint" />
            </button>
            {open && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
                <div className="absolute right-0 top-full z-20 pt-2">
                  <div className="w-60 overflow-hidden rounded-xl border border-line bg-white shadow-lift">
                    <div className="border-b border-line px-4 py-3">
                      <div className="text-sm font-semibold text-ink">{user?.fullName}</div>
                      <div className="truncate text-xs text-ink-muted">{user?.email}</div>
                      {role && (
                        <div className="mt-1 inline-flex rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-700">
                          {ROLE_LABEL[role] ?? role}
                        </div>
                      )}
                    </div>
                    <button onClick={() => { setOpen(false); logout(); }}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50">
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                </div>
              </>
            )}
            </div>
          </div>
        </div>
      </header>

      <Outlet />
    </div>
  );
}

export default AppLayout;
