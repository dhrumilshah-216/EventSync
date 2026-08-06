import { CalendarDays, CloudOff } from 'lucide-react';
import useSyncStatus from '../../hooks/useSyncStatus';

/**
 * Navbar - Top navigation bar with brand, sync status summary, and
 * the OfflineBadge for network state.
 */
export default function Navbar() {
  const { isOnline, pendingCount, totalCount, isSynced } = useSyncStatus();

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight text-slate-900">
              EventSync
            </h1>
            <p className="text-xs text-slate-500">Offline-first lead capture</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-600 sm:flex">
            <CloudOff className="h-4 w-4" />
            <span>
              Pending:{' '}
              <strong className={pendingCount > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                {pendingCount}
              </strong>
              {isOnline && isSynced && (
                <span className="ml-1 text-emerald-600">· Synced</span>
              )}
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
            <strong>{totalCount}</strong> contacts saved
          </span>
        </div>
      </div>
    </header>
  );
}
