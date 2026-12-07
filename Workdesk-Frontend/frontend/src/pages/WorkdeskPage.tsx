import { useEffect, useRef } from 'react';
import { mountWorkdesk } from '@/workdesk/workdesk-app';
import { WorkdeskApi, type WorkdeskDoc } from '@/services/WorkdeskApi';
import { ApiError } from '@/config/api';
import { useAuth } from '@/auth/AuthProvider';
import '@/workdesk/workdesk.css';

type Doc = Record<string, unknown>;
const toMap = (arr: WorkdeskDoc[]) => Object.fromEntries(arr.map((x) => [x.id, x.data]));

/** The storage adapter the ported app expects — the same collection/doc contract its original
 *  claude.use('db') / localStorage layer gave it, now backed by the WorkDesk REST API. */
// The settings row uses optimistic concurrency: we keep the version last seen and send it on save, so a
// stale save gets a 409 (surfaced to the island as a 'conflict'-coded error) instead of clobbering.
let settingsVersion: string | null = null;
const store = {
  async load() {
    const d = await WorkdeskApi.load();
    settingsVersion = d.settingsVersion ?? null;
    return { items: toMap(d.items), logs: toMap(d.logs), settings: d.settings };
  },
  async add(col: 'items' | 'logs', data: Doc) {
    const d = await WorkdeskApi.add(col, data);
    return d.id;
  },
  async set(col: 'items' | 'logs', id: string, data: Doc) { await WorkdeskApi.set(col, id, data); },
  async remove(col: 'items' | 'logs', id: string) { await WorkdeskApi.remove(col, id); },
  async saveSettings(data: Doc) {
    try {
      const r = await WorkdeskApi.saveSettings(data, settingsVersion);
      settingsVersion = r.version ?? settingsVersion;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) throw Object.assign(new Error(e.message), { code: 'conflict' });
      throw e;
    }
  },
  async suggestContacts(q: string, max?: number) {
    try { return await WorkdeskApi.suggestContacts(q, max); } catch { return []; }
  },
  async contactSyncStatus() {
    try { return await WorkdeskApi.contactSyncStatus(); } catch { return null; }
  },
  async syncContacts() {
    try { return await WorkdeskApi.syncContacts(); } catch { return null; }
  },
};

export default function WorkdeskPage() {
  const ref = useRef<HTMLDivElement>(null);
  const { role, user } = useAuth();
  useEffect(() => {
    if (!ref.current) return;
    return mountWorkdesk(ref.current, store, role, user?.fullName);
  }, [role, user?.fullName]);
  return <div ref={ref} />;
}
