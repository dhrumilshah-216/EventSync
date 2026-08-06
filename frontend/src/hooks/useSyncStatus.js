import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexieDB';
import { useNetworkStatus } from './useNetworkStatus';

/**
 * useSyncStatus - Derives the current sync health of local data.
 *
 * Counts how many contacts are still pending synchronisation and reports
 * whether the device is online (which gates actual sync attempts).
 *
 * @returns {{
 *   isOnline: boolean,
 *   pendingCount: number,
 *   totalCount: number,
 *   isSynced: boolean
 * }}
 */
export function useSyncStatus() {
  const { isOnline } = useNetworkStatus();

  const totalCount = useLiveQuery(() => db.contacts.count(), [], 0);
  const pendingCount = useLiveQuery(
    () => db.contacts.where('sync_status').equals('pending').count(),
    [],
    0
  );

  const [isSynced, setIsSynced] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setIsSynced(false);
      return;
    }
    // When online and nothing is pending, we consider the store synced.
    setIsSynced(pendingCount === 0);
  }, [isOnline, pendingCount]);

  return {
    isOnline,
    pendingCount: pendingCount ?? 0,
    totalCount: totalCount ?? 0,
    isSynced,
  };
}

export default useSyncStatus;
