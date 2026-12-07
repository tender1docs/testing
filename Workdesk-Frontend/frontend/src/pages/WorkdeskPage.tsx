import { useEffect, useRef } from 'react';
import { mountWorkdesk } from '@/workdesk/workdesk-app';
import { WorkdeskApi, type WorkdeskDoc } from '@/services/WorkdeskApi';
import { useAuth } from '@/auth/AuthProvider';
import '@/workdesk/workdesk.css';

type Doc = Record<string, unknown>;
const toMap = (arr: WorkdeskDoc[]) => Object.fromEntries(arr.map((x) => [x.id, x.data]));

/** The storage adapter the ported app expects — the same collection/doc contract its original
 *  claude.use('db') / localStorage layer gave it, now backed by the WorkDesk REST API. */
const store = {
  async load() {
    const d = await WorkdeskApi.load();
    return { items: toMap(d.items), logs: toMap(d.logs), settings: d.settings };
  },
  async add(col: 'items' | 'logs', data: Doc) {
    const d = await WorkdeskApi.add(col, data);
    return d.id;
  },
  async set(col: 'items' | 'logs', id: string, data: Doc) { await WorkdeskApi.set(col, id, data); },
  async remove(col: 'items' | 'logs', id: string) { await WorkdeskApi.remove(col, id); },
  async saveSettings(data: Doc) { await WorkdeskApi.saveSettings(data); },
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
