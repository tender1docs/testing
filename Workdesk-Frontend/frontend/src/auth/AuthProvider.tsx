import {
  createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
} from "react";
import { isAuthenticated, clearAuth, api } from "@/config/api";
import { normalizeRole, type Role } from "@/types";

/** The MyHE hub the user is sent to for sign-in and when their access level changes mid-session. */
const MYHE_URL = (import.meta.env.VITE_MYHE_URL as string | undefined) || "https://myhe.in";

export interface SessionUser {
  id: string;
  fullName: string;
  initials: string;
  email: string;
  role: string;
  organizationName: string;
}

const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin", approver: "Approver", uploader: "Uploader", viewer: "Viewer",
};

/** Admin + Uploader may edit the desk; Approver + Viewer are read-only (matches the API guard). */
export const canEdit = (role: Role | null) => role === "admin" || role === "uploader";

interface AuthContextValue {
  authed: boolean;
  ready: boolean;          // true once the session's user + role are loaded
  user: SessionUser | null;
  role: Role | null;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState<boolean>(() => isAuthenticated());
  const [user, setUser] = useState<SessionUser | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [newRole, setNewRole] = useState<Role | null>(null);
  const [expired, setExpired] = useState(false);

  const clearSession = useCallback(() => {
    clearAuth();
    setAuthed(false);
    setUser(null);
    setRole(null);
  }, []);

  useEffect(() => {
    const onExpired = () => setExpired(true);
    window.addEventListener("auth:session-expired", onExpired);
    return () => window.removeEventListener("auth:session-expired", onExpired);
  }, []);

  // Load the signed-in user (name, role) — on boot and on any refresh of an existing session.
  useEffect(() => {
    if (!authed || user) return;
    let cancelled = false;
    api.get<SessionUser>("/auth/me")
      .then((u) => { if (!cancelled) { setUser(u); setRole(normalizeRole(u.role)); } })
      .catch(() => { if (!cancelled) clearSession(); });
    return () => { cancelled = true; };
  }, [authed, user, clearSession]);

  // A role changed in MyHE only takes effect on a fresh token, so poll /auth/me (and on tab focus)
  // and bounce the user back to MyHE to re-launch with the new role.
  useEffect(() => {
    if (!authed || !role || newRole) return;
    let stop = false;
    let last = 0;
    const check = async () => {
      last = Date.now();
      try {
        const u = await api.get<SessionUser>("/auth/me");
        if (stop) return;
        const live = normalizeRole(u.role);
        if (live !== role) setNewRole(live);
      } catch { /* transient — ignore */ }
    };
    const id = window.setInterval(check, 30000);
    // focus + visibilitychange both fire on a single tab switch — throttle to one call per 30s
    const onFocus = () => { if (document.visibilityState === "visible" && Date.now() - last > 30000) check(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      stop = true;
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [authed, role, newRole]);

  const goToMyHe = useCallback(() => {
    clearAuth();
    window.location.href = `${MYHE_URL.replace(/\/$/, "")}/dashboard`;
  }, []);

  useEffect(() => {
    if (!newRole) return;
    const t = window.setTimeout(goToMyHe, 6000);
    return () => window.clearTimeout(t);
  }, [newRole, goToMyHe]);

  const value = useMemo<AuthContextValue>(
    () => ({ authed, ready: role !== null, user, role, logout: clearSession }),
    [authed, role, user, clearSession],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {newRole && <RoleChangedOverlay newRole={newRole} onContinue={goToMyHe} />}
      {expired && authed && (
        <SessionExpiredOverlay onSignIn={() => { setExpired(false); clearSession(); }} />
      )}
    </AuthContext.Provider>
  );
}

function SessionExpiredOverlay({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-lift">
        <h2 className="text-lg font-semibold text-ink">Your session has expired</h2>
        <p className="mt-2 text-sm text-ink-soft">
          You&apos;ve been signed out for security. Please sign in again to continue.
        </p>
        <button onClick={onSignIn}
          className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700">
          Sign in again
        </button>
      </div>
    </div>
  );
}

function RoleChangedOverlay({ newRole, onContinue }: { newRole: Role; onContinue: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-lift">
        <h2 className="text-lg font-semibold text-ink">Your access level was updated</h2>
        <p className="mt-2 text-sm text-ink-soft">
          An administrator changed your role to <span className="font-semibold">{ROLE_LABEL[newRole]}</span>.
          We&apos;ll take you back to your myHE dashboard — reopen Payment Desk to continue with your new access.
        </p>
        <button onClick={onContinue}
          className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700">
          Go to myHE
        </button>
      </div>
    </div>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
