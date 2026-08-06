import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexieDB';
import { Inbox, Search } from 'lucide-react';

const STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-700',
  synced: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-rose-100 text-rose-700',
};

const INTENT_STYLES = {
  high: 'bg-rose-100 text-rose-700',
  medium: 'bg-amber-100 text-amber-700',
  low: 'bg-slate-100 text-slate-600',
};

const MODE_STYLES = {
  stall: 'bg-indigo-100 text-indigo-700',
  field: 'bg-violet-100 text-violet-700',
};

/**
 * LeadList - Live-updating table of locally saved contacts, powered by
 * Dexie's useLiveQuery. Reflects inserts instantly with no refetch.
 */
export default function LeadList() {
  const [query, setQuery] = useState('');

  const contacts = useLiveQuery(
    async () => {
      const all = await db.contacts.toArray();
      const term = query.trim().toLowerCase();
      if (!term) return all;
      return all.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(term) ||
          (c.email || '').toLowerCase().includes(term) ||
          (c.company || '').toLowerCase().includes(term)
      );
    },
    [query],
    []
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Saved Leads</h2>
          <p className="text-xs text-slate-500">
            Live view of your offline IndexedDB
          </p>
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-48 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>
      </div>

      {contacts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 py-12 text-center">
          <Inbox className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">
            No leads captured yet
          </p>
          <p className="text-xs text-slate-400">
            Use the Stall Kiosk to add your first contact.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">Name</th>
                <th className="py-2 pr-3 font-semibold">Email</th>
                <th className="py-2 pr-3 font-semibold">Phone</th>
                <th className="py-2 pr-3 font-semibold">Company</th>
                <th className="py-2 pr-3 font-semibold">Mode</th>
                <th className="py-2 pr-3 font-semibold">Sync</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="py-2.5 pr-3 text-slate-400">{c.id}</td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {c.name}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{c.email}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{c.phone || '—'}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{c.company || '—'}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        MODE_STYLES[c.mode] || MODE_STYLES.stall
                      }`}
                    >
                      {c.mode || 'stall'}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        STATUS_STYLES[c.sync_status] || STATUS_STYLES.pending
                      }`}
                    >
                      {c.sync_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
