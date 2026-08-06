import { useState } from 'react';
import { UserPlus, Loader2, CheckCircle2 } from 'lucide-react';
import { addPendingContact } from '../db/dexieDB';
import useNetworkStatus from '../hooks/useNetworkStatus';

const INTENT_OPTIONS = [
  { value: 'high', label: 'High', color: 'bg-rose-500' },
  { value: 'medium', label: 'Medium', color: 'bg-amber-500' },
  { value: 'low', label: 'Low', color: 'bg-slate-400' },
];

const INITIAL_FORM = { name: '', email: '', company: '', intent: 'medium' };

/**
 * StallKiosk - Offline-first lead capture form. On submit the record is
 * written directly to Dexie IndexedDB with `sync_status: 'pending'`.
 * No network request is made.
 */
export default function StallKiosk() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState(null);
  const { isOnline } = useNetworkStatus();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) return;

    setSaving(true);
    setSavedId(null);
    try {
      // Local-only insert; works entirely offline.
      const id = await addPendingContact(form);
      setSavedId(id);
      setForm(INITIAL_FORM);
    } catch (err) {
      console.error('Failed to save contact locally:', err);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Stall Kiosk</h2>
          <p className="text-xs text-slate-500">
            Capture leads locally — works fully offline
          </p>
        </div>
        {!isOnline && (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold uppercase text-amber-700">
            Offline save
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Name
          </label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="Jane Doe"
            required
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Email
          </label>
          <input
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder="jane@company.com"
            required
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Company
          </label>
          <input
            type="text"
            name="company"
            value={form.company}
            onChange={handleChange}
            placeholder="Acme Inc."
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Investment Intent
          </label>
          <div className="grid grid-cols-3 gap-2">
            {INTENT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setForm((p) => ({ ...p, intent: opt.value }))}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  form.intent === opt.value
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-200'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${opt.color}`} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Saving…
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" /> Save Lead Locally
            </>
          )}
        </button>

        {savedId !== null && (
          <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Saved to local DB (id: {savedId}) — queued for sync
          </p>
        )}
      </form>
    </section>
  );
}
