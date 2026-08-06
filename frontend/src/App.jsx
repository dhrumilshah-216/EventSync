import { useState } from 'react';
import { Store, Sparkles } from 'lucide-react';
import Navbar from './components/common/Navbar';
import OfflineBadge from './components/common/OfflineBadge';
import StallKiosk from './components/StallKiosk';
import FieldCapture from './components/FieldCapture';
import LeadList from './views/LeadList';

const MODES = [
  { key: 'stall', label: 'Stall Kiosk', icon: Store },
  { key: 'field', label: 'Field Capture', icon: Sparkles },
];

/**
 * App - Top-level layout with a tab switcher between Stall Kiosk and
 * Field Capture modes. OfflineBadge and LeadList remain visible in both.
 */
export default function App() {
  const [mode, setMode] = useState('stall');

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl px-6 py-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Lead Capture</h2>
            <p className="text-sm text-slate-500">
              Your data saves locally first, then syncs when back online.
            </p>
          </div>
          <OfflineBadge />
        </div>

        {/* Mode switcher */}
        <div className="mb-6 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {MODES.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                mode === key
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-indigo-600'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-1">
            {mode === 'stall' ? <StallKiosk /> : <FieldCapture />}
          </div>
          <div className="lg:col-span-2">
            <LeadList />
          </div>
        </div>
      </main>
    </div>
  );
}
