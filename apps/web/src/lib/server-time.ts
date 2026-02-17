/**
 * Server time sync — fetches server time once, calculates offset,
 * then uses local clock + offset for all subsequent calls.
 * This ensures all transaction dates come from server time, not client clock.
 */

let offsetMs = 0; // server - client (milliseconds)
let synced = false;
let syncPromise: Promise<void> | null = null;

async function doSync(): Promise<void> {
  try {
    const before = Date.now();
    const res = await fetch('/api/auth/time');
    const after = Date.now();
    if (!res.ok) return;
    const data = await res.json();
    const rtt = after - before;
    const serverTime = data.timestamp as number;
    // Estimate server time at midpoint of request
    const clientMid = before + rtt / 2;
    offsetMs = serverTime - clientMid;
    synced = true;
  } catch {
    // If sync fails, offset stays 0 (use local clock as fallback)
  }
}

/** Sync with server. Call once on app load. Safe to call multiple times. */
export function syncServerTime(): Promise<void> {
  if (!syncPromise) {
    syncPromise = doSync();
  }
  return syncPromise;
}

/** Returns true if server time has been synced at least once. */
export function isTimeSynced(): boolean {
  return synced;
}

/** Get current server-adjusted Date. */
export function getServerNow(): Date {
  return new Date(Date.now() + offsetMs);
}

/** Get server-adjusted today as YYYY-MM-DD string. */
export function getServerToday(): string {
  return getServerNow().toISOString().slice(0, 10);
}

/** Get a date N days ago from server time, as YYYY-MM-DD. */
export function getServerDaysAgo(days: number): string {
  const d = getServerNow();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}
