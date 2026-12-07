import { api } from '@/config/api';

/** A stored document as the API returns it: its id and its opaque JSON payload. */
export interface WorkdeskDoc { id: string; data: Record<string, unknown>; }

export interface WorkdeskData {
  items: WorkdeskDoc[];
  logs: WorkdeskDoc[];
  settings: Record<string, unknown> | null;
  /** Optimistic-concurrency version (Postgres xmin) of the settings row, to send back on save. */
  settingsVersion?: string | null;
}

type Col = 'items' | 'logs';

/** Thin REST client for the desk. All the money logic runs in the browser; this just loads and
 *  persists the JSON documents (schedule items, register logs, settings) the API stores per org. */
export const WorkdeskApi = {
  load: () => api.get<WorkdeskData>('/workdesk/data'),

  add: (col: Col, data: Record<string, unknown>) =>
    api.post<WorkdeskDoc>(`/workdesk/${col}`, { data }),

  set: (col: Col, id: string, data: Record<string, unknown>) =>
    api.put<WorkdeskDoc>(`/workdesk/${col}/${id}`, { data }),

  remove: (col: Col, id: string) => api.del<void>(`/workdesk/${col}/${id}`),

  saveSettings: (data: Record<string, unknown>, version?: string | null) =>
    api.put<{ data: Record<string, unknown>; version: string | null }>('/workdesk/settings', { data, version }),

  /** Suggest-as-you-type from myHE's Contact Master. A blank query returns the whole cached
   *  list (up to `max`) so the party picker can show solidly instead of flickering per keystroke. */
  suggestContacts: (q: string, max = 10) =>
    api.get<ContactSuggestion[]>(`/contacts/suggest?q=${encodeURIComponent(q)}&max=${max}`),

  /** Contact Master sync status (for the Admin panel). */
  contactSyncStatus: () => api.get<ContactSyncStatus>('/contacts/sync/status'),

  /** Admin-only: force an immediate refresh of the cached Contact Master. Returns fresh status. */
  syncContacts: () => api.post<ContactSyncStatus>('/contacts/sync', {}),
};

export interface ContactSuggestion {
  name: string;
  ownerName?: string | null;
  phone1?: string | null;
}

export interface ContactSyncStatus {
  configured: boolean;
  count: number;
  syncing: boolean;
  lastSynced: string | null;
  lastError: string | null;
}
