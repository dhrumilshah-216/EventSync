import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexieDB';
import { User, ArrowLeft } from 'lucide-react';

/**
 * LeadDetail - Detail view for a single contact. Reads directly from the
 * local Dexie store and updates live.
 */
export default function LeadDetail() {
  const { id } = useParams();
  const contact = useLiveQuery(() => db.contacts.get(Number(id)), [id], null);

  if (!contact) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10 text-center">
        <p className="text-sm text-slate-500">Lead not found.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-8">
      <a href="/" className="mb-4 inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back
      </a>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
            <User className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{contact.name}</h1>
            <p className="text-sm text-slate-500">{contact.company || '—'}</p>
          </div>
        </div>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between border-b border-slate-100 py-2">
            <dt className="text-slate-500">Email</dt>
            <dd className="font-medium text-slate-800">{contact.email || '—'}</dd>
          </div>
          <div className="flex justify-between border-b border-slate-100 py-2">
            <dt className="text-slate-500">Intent</dt>
            <dd className="font-medium capitalize text-slate-800">{contact.intent}</dd>
          </div>
          <div className="flex justify-between border-b border-slate-100 py-2">
            <dt className="text-slate-500">Sync status</dt>
            <dd className="font-medium capitalize text-slate-800">{contact.sync_status}</dd>
          </div>
          <div className="flex justify-between py-2">
            <dt className="text-slate-500">Captured</dt>
            <dd className="font-medium text-slate-800">
              {new Date(contact.created_at).toLocaleString()}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
