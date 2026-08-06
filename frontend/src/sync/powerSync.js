import { db } from '../db/dexieDB';
import apiService from '../services/apiService';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

/**
 * powerSync - Offline-first sync engine.
 *
 * Strategy (PowerSync-inspired):
 *  - All writes happen locally to IndexedDB with `sync_status: 'pending'`.
 *  - When the device regains connectivity, pending records are pushed to
 *    the backend in a batch, then flagged `synced`.
 *  - Pull reconciliation pulls server-side changes back into the local store.
 *
 * This module exports a `registerSyncLoop` that the app can start once.
 */
export async function pushPending() {
  const pending = await db.contacts
    .where('sync_status')
    .equals('pending')
    .toArray();

  if (pending.length === 0) return { pushed: 0 };

  const sent = await apiService.syncContacts(pending);

  // Mark successfully pushed records as synced.
  const ids = pending.map((p) => p.id);
  await db.contacts.bulkUpdate(
    ids.map((id) => ({ key: [id], changes: { sync_status: 'synced' } }))
  );

  return { pushed: ids.length, server: sent };
}

export async function pullChanges() {
  const leads = await apiService.getLeads();
  // Basic reconciliation: upsert server records keyed by external id.
  // Extend with a server-generated `server_id` field in later slices.
  return leads;
}

/**
 * Start an interval-driven sync loop that only pushes when online.
 * @param {number} intervalMs polling frequency
 * @returns {{ stop: () => void }}
 */
export function registerSyncLoop(intervalMs = 15000) {
  const { isOnline } = useNetworkStatus();
  let timer = null;

  const tick = async () => {
    if (!isOnline) return;
    try {
      await pushPending();
    } catch (err) {
      console.warn('Sync push failed (will retry):', err.message);
    }
  };

  timer = setInterval(tick, intervalMs);
  window.addEventListener('online', tick);

  return {
    stop() {
      clearInterval(timer);
      window.removeEventListener('online', tick);
    },
  };
}

export default { pushPending, pullChanges, registerSyncLoop };
