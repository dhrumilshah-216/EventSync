import { useLiveQuery } from 'dexie-react-hooks';
import db from '../db/dexieDB';
import { ShieldCheck } from 'lucide-react';

/**
 * AuditLogs - Reads the local audit trail stored in IndexedDB. This
 * placeholder demonstrates live querying of an audit table.
 */
export default function AuditLogs() {
  const logs = useLiveQuery(() => db.audit.toArray(), [], []);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-slate-900">
        <ShieldCheck className="h-5 w-5 text-indigo-500" /> Audit Logs
      </h2>
      <p className="mb-4 text-xs text-slate-500">
        Immutable, local-first audit trail (sync-enabled)
      </p>

      {(!logs || logs.length === 0) ? (
        <p className="text-sm text-slate-400">No audit entries yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {logs.map((l) => (
            <li key={l.id} className="py-2">
              <span className="font-medium text-slate-800">{l.action}</span>
              <span className="ml-2 text-xs text-slate-400">
                {new Date(l.created_at).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
