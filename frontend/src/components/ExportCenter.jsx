import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexieDB';
import { Download, FileJson, FileSpreadsheet } from 'lucide-react';

/**
 * ExportCenter - Exports the local offline dataset to CSV or JSON.
 * Fully client-side, works without network.
 */
export default function ExportCenter() {
  const [format, setFormat] = useState('csv');
  const contacts = useLiveQuery(() => db.contacts.toArray(), [], []);

  const handleExport = () => {
    const data = contacts ?? [];
    let blob;
    let filename;

    if (format === 'json') {
      blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      filename = 'eventsync-contacts.json';
    } else {
      const header = ['id', 'name', 'email', 'company', 'intent', 'sync_status', 'created_at'];
      const rows = data.map((c) =>
        header.map((h) => `"${(c[h] ?? '').toString().replace(/"/g, '""')}"`).join(',')
      );
      blob = new Blob([[header.join(','), ...rows].join('\n')], {
        type: 'text/csv',
      });
      filename = 'eventsync-contacts.csv';
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-1 text-lg font-semibold text-slate-900">Export Center</h2>
      <p className="mb-4 text-xs text-slate-500">
        Export {contacts?.length ?? 0} local records offline
      </p>

      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setFormat('csv')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${
            format === 'csv'
              ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
              : 'border-slate-300 text-slate-600'
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" /> CSV
        </button>
        <button
          onClick={() => setFormat('json')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${
            format === 'json'
              ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
              : 'border-slate-300 text-slate-600'
          }`}
        >
          <FileJson className="h-4 w-4" /> JSON
        </button>
      </div>

      <button
        onClick={handleExport}
        disabled={(contacts?.length ?? 0) === 0}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        <Download className="h-4 w-4" /> Download Export
      </button>
    </section>
  );
}
