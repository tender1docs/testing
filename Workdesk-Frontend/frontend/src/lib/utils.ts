import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ExpiryStatus } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fmtDate(iso: string, opts?: Intl.DateTimeFormatOptions) {
  return new Date(iso).toLocaleDateString('en-GB', opts ?? { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDayMonth(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** Whole calendar days from today until `iso` (a date-only or ISO string). Negative = already past. */
export function daysUntil(iso: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const target = new Date(iso); target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** Day-to-day expiry countdown for a document's expiry date, e.g. "Expires in 89 days" / "Expired 3 days ago". */
export function fmtExpiry(iso: string): string {
  const d = daysUntil(iso);
  if (d > 1) return `Expires in ${d} days`;
  if (d === 1) return 'Expires tomorrow';
  if (d === 0) return 'Expires today';
  if (d === -1) return 'Expired yesterday';
  return `Expired ${Math.abs(d)} days ago`;
}

export function pluralize(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * Short form of a name from the initial of each word: "Hindustan Enterprises" → "HE".
 * Used for the cluster chips, where the full company/party name never fits.
 *
 * A single-word name has no initials to take — "SLD1" must stay "SLD1", not collapse to "S" —
 * so it's kept whole. Multi-word names cap at 4 letters so a long one can't blow out the chip.
 */
export function initials(name?: string | null): string {
  const words = (name ?? '').split(/[\s.\-_]+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].toUpperCase().slice(0, 6);
  return words.map((w) => w[0]).join('').toUpperCase().slice(0, 4);
}

/** "HE · Hyderabad" for a cluster chip — falls back to whichever half exists. */
export function clusterLabel(name?: string | null, city?: string | null): string {
  const short = initials(name);
  if (short && city) return `${short} · ${city}`;
  return short || city || '';
}

/**
 * Human-readable size from a raw BYTE count. Tiers B/KB/MB/GB/TB (1024-based),
 * integer for B/KB and one decimal for MB and up. Invalid/negative → "—".
 * e.g. 0→"0 B", 524288→"512 KB", 7346176→"7.0 MB", 1073741824→"1.0 GB".
 */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${Math.round(n)} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  if (gb < 1024) return `${gb.toFixed(1)} GB`;
  return `${(gb / 1024).toFixed(1)} TB`;
}

/**
 * Human-readable size from a KILOBYTE count (the frontend view-model unit; see
 * DocumentItem.sizeKb). Tiers B/KB/MB/GB, integer KB, one decimal for MB/GB.
 * Invalid/negative → "—". e.g. 0→"0 KB", 512→"512 KB", 1024→"1.0 MB",
 * 7174→"7.0 MB", 1048576→"1.0 GB".
 */
export function formatFileSize(kb: number): string {
  if (!Number.isFinite(kb) || kb < 0) return '—';
  if (kb === 0) return '0 KB';
  return formatBytes(kb * 1024);
}

/**
 * Indian financial years (Apr 1 – Mar 31) for a dropdown: the current FY plus the
 * previous 10 and next 10, newest first. Labels look like "FY 2026-27".
 */
export function financialYearOptions(): string[] {
  const now = new Date();
  // getMonth() is 0-indexed; April === 3. Before April the FY started the prior year.
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const out: string[] = [];
  for (let y = start + 10; y >= start - 10; y--) {
    out.push(`FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`);
  }
  return out;
}

/** The Indian financial year that a given date falls into, e.g. "FY 2026-27". */
export function financialYearForDate(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

/** "Valid" on the dashboard and in the Documents filter means "not expiring and not expired",
 *  which includes the documents that carry no expiry date at all — most of the library. The API's
 *  own dashboard stats count it the same way (GetDashboardStatsHandler: Valid || NoExpiry);
 *  counting only `valid` here is why the tiles read 0 while 214 documents were filed. */
export function isValidExpiry(status: ExpiryStatus): boolean {
  return status === 'valid' || status === 'none';
}
