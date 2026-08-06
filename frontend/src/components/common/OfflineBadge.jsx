import { Wifi, WifiOff, Database } from 'lucide-react';
import useNetworkStatus from '../../hooks/useNetworkStatus';

/**
 * OfflineBadge - A clean status badge that reflects the current network
 * state. Green "ONLINE" when connected, red "OFFLINE (Local Mode)" when
 * offline. Also shows the local DB indicator.
 */
export default function OfflineBadge() {
  const { isOnline } = useNetworkStatus();

  return (
    <div className="flex items-center gap-3">
      <span
        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase shadow-sm transition-colors ${
          isOnline
            ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300'
            : 'bg-rose-100 text-rose-700 ring-1 ring-rose-300'
        }`}
      >
        {isOnline ? (
          <Wifi className="h-4 w-4" />
        ) : (
          <WifiOff className="h-4 w-4" />
        )}
        {isOnline ? 'ONLINE' : 'OFFLINE (Local Mode)'}
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
        <Database className="h-3.5 w-3.5" />
        Local DB active
      </span>
    </div>
  );
}
