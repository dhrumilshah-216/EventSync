import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexieDB';
import { Activity, Users, CloudUpload, Target } from 'lucide-react';

/**
 * Dashboard - KPI overview of the local offline dataset using live queries.
 */
export default function Dashboard() {
  const total = useLiveQuery(() => db.contacts.count(), [], 0);
  const pending = useLiveQuery(
    () => db.contacts.where('sync_status').equals('pending').count(),
    [],
    0
  );
  const highIntent = useLiveQuery(
    () =>
      db.contacts
        .where('intent')
        .anyOf('high', 'medium')
        .count(),
    [],
    0
  );

  const cards = [
    { label: 'Total Leads', value: total, icon: Users, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Pending Sync', value: pending, icon: CloudUpload, color: 'text-amber-600 bg-amber-50' },
    { label: 'High/Med Intent', value: highIntent, icon: Target, color: 'text-rose-600 bg-rose-50' },
    { label: 'Sync Health', value: pending === 0 ? 'OK' : `${pending} queued`, icon: Activity, color: 'text-emerald-600 bg-emerald-50' },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg ${c.color}`}>
            <c.icon className="h-5 w-5" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{c.value}</p>
          <p className="text-xs text-slate-500">{c.label}</p>
        </div>
      ))}
    </div>
  );
}
