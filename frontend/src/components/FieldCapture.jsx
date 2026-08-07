import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ScanText,
  Loader2,
  Save,
  CheckCircle2,
  Image as ImageIcon,
  X,
  Sparkles,
} from 'lucide-react';
import { addPendingContact } from '../db/dexieDB';
import { predictLeadIntent } from '../ai/nlpWorker';

/**
 * FieldCapture - On-floor capture surface for Relationship Managers (RMs).
 *
 * Pipeline:
 *   1. Upload / snap a business card image.
 *   2. Preview the image.
 *   3. Trigger OCR via a dedicated Web Worker (off the main thread).
 *      On completion the extracted fields populate `formData` immediately.
 *   4. Review / correct the extracted fields in an editable form.
 *   5. "Save to Field Leads" writes locally to Dexie with
 *      `sync_status: 'pending'`, `mode: 'field'`, and an AI-predicted
 *      intent (High / Medium / Low) derived from conversation context.
 */

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  company: '',
  tags: '',
  notes: '',
};

const INTENT_OPTIONS = [
  { value: 'high', label: 'High', color: 'bg-rose-500' },
  { value: 'medium', label: 'Medium', color: 'bg-amber-500' },
  { value: 'low', label: 'Low', color: 'bg-slate-400' },
];

export default function FieldCapture() {
  const [imagePreview, setImagePreview] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [intent, setIntent] = useState('medium');
  const [aiConfidence, setAiConfidence] = useState(null);
  const [aiKeywords, setAiKeywords] = useState([]);
  const [ocrRawLines, setOcrRawLines] = useState([]);
  const [showOcrDiagnostics, setShowOcrDiagnostics] = useState(false);
  const [fieldConfidence, setFieldConfidence] = useState({
    name: false,
    email: false,
    phone: false,
    company: false,
  });

  const fileInputRef = useRef(null);
  const workerRef = useRef(null);

  // Lazily create the OCR worker. Module worker needed for the ESM import
  // of tesseract.js inside ocrWorker.js.
  const getOCRWorker = () => {
    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL('../ai/ocrWorker.js', import.meta.url),
        { type: 'module' }
      );
    }
    return workerRef.current;
  };

  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const handleFileSelect = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setImageFile(file);
    setError('');
    setSaved(false);
    setProgress(0);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      handleFileSelect({ target: { files: [file] } });
    }
  };

  const handleExtract = () => {
    if (!imageFile) {
      setError('Please select a business card image first.');
      return;
    }
    setIsProcessing(true);
    setError('');
    setProgress(0);
    setSaved(false);

    const worker = getOCRWorker();

    const onMessage = (e) => {
      const { type, ok, result, error: msg, progress: p } = e.data || {};

      // Progress updates stream from the worker during recognition.
      if (type === 'OCR_PROGRESS' && p) {
        const pct =
          typeof p.progress === 'number' ? Math.round(p.progress * 100) : 0;
        setProgress(Math.min(pct, 100));
        return;
      }

// Final OCR result.
      if (type === 'OCR_CARD') {
        worker.removeEventListener('message', onMessage);
        setIsProcessing(false);

        if (ok && result) {
          const { name, email, phone, company, rawText, lines, confidence } =
            result;

          // If no structured email/phone was found, surface the raw OCR
          // text in the notes field so the user can still see it worked.
          const fallbackNote = !email && !phone ? rawText : '';

          setFormData({
            name: name || '',
            email: email || '',
            phone: phone || '',
            company: company || '',
            tags: '',
            notes: fallbackNote,
          });

          // Track which fields were auto-populated with high confidence so
          // the UI can flag them (green checkmark) or highlight blanks.
          const highConfidence = confidence === null || confidence >= 60;
          setFieldConfidence({
            name: highConfidence && !!name,
            email: highConfidence && !!email,
            phone: highConfidence && !!phone,
            company: highConfidence && !!company,
          });

          // Store clean OCR lines for the diagnostics panel.
          setOcrRawLines(
            Array.isArray(lines) && lines.length
              ? lines
              : rawText.split('\n').map((l) => l.trim()).filter(Boolean)
          );
          setShowOcrDiagnostics(false);
          setProgress(100);
        } else {
          setError(msg || 'OCR processing failed.');
        }
      }
    };

    worker.addEventListener('message', onMessage);
    worker.postMessage({ type: 'OCR_CARD', payload: { imageData: imageFile } });
  };

const handleChange = (field) => (e) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
  };

  // Run the AI intent classifier against the combined conversation
  // context (name + company + tags + notes) and update state.
  const handleClassifyIntent = () => {
    if (!formData.notes.trim() && !formData.tags.trim()) {
      setError('Add some conversation notes or tags to classify intent.');
      return;
    }
    const context = [
      formData.name,
      formData.company,
      formData.tags,
      formData.notes,
    ]
      .filter(Boolean)
      .join(' ');

    const prediction = predictLeadIntent(context);
    setIntent(prediction.predictedIntent.toLowerCase());
    setAiConfidence(prediction.confidence);
    setAiKeywords(prediction.matchedKeywords);
    setError('');
  };

  const handleSave = async () => {
    if (!formData.name.trim() && !formData.email.trim()) {
      setError('At least a name or email is required to save.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      await addPendingContact({
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        company: formData.company.trim(),
        intent,
        tags: formData.tags.trim(),
        notes: formData.notes.trim(),
        mode: 'field',
      });
      setSaved(true);
      setIntent('medium');
      setAiConfidence(null);
      setAiKeywords([]);
      setTimeout(() => setSaved(false), 2500);
      setImagePreview(null);
      setImageFile(null);
      setFormData(INITIAL_FORM);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setError('Failed to save lead locally: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200';

  // Build an input class for the OCR-backed fields: subtly highlight the box
  // (amber) when the field is blank after OCR so the RM remembers to verify it.
  const ocrFieldClass = (value, confident) =>
    !value
      ? 'w-full rounded-lg border border-amber-300 bg-amber-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200'
      : inputClass;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Sparkles className="h-5 w-5 text-indigo-500" /> Field Capture
        </h2>
        <p className="text-xs text-slate-500">
          Snap a card &mdash; on-device OCR extracts details instantly
        </p>
      </div>

      {/* Image upload / preview */}
      <div className="mb-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileSelect}
          className="hidden"
          id="card-upload"
        />
<div
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center"
        >
          {/* Card framing overlay: dotted rectangle guide to encourage
              horizontal framing of the card before capture. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-1/2 flex h-24 -translate-y-1/2 items-center justify-center rounded-lg border-2 border-dotted border-indigo-400/70"
          >
            <span className="rounded bg-indigo-50/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-500">
              Frame card here
            </span>
          </div>
          {imagePreview ? (
            <div className="relative w-full">
              <img
                src={imagePreview}
                alt="Business card preview"
                className="mx-auto max-h-56 rounded-lg object-contain shadow-sm"
              />
              <button
                type="button"
                onClick={() => {
                  setImagePreview(null);
                  setImageFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="absolute right-2 top-2 rounded-full bg-white p-1 shadow hover:bg-slate-100"
                aria-label="Remove image"
              >
                <X className="h-4 w-4 text-slate-600" />
              </button>
            </div>
          ) : (
            <>
              <ImageIcon className="mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">
                Drop a business card here
              </p>
              <p className="mb-3 text-xs text-slate-400">
                or use your camera to snap a photo
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Upload className="h-4 w-4" /> Upload Image
                </button>
                <label
                  htmlFor="card-upload"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-400 hover:text-indigo-600"
                >
                  <Camera className="h-4 w-4" /> Camera
                </label>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Extract trigger */}
      <button
        type="button"
        onClick={handleExtract}
        disabled={isProcessing || !imageFile}
        className="mb-1 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isProcessing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Extracting… {progress}%
          </>
        ) : (
          <>
            <ScanText className="h-4 w-4" /> Extract Details via OCR
          </>
        )}
      </button>

      {isProcessing && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-indigo-500 transition-all"
            style={{ width: `${Math.max(progress, 4)}%` }}
          />
        </div>
      )}

      {error && (
        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {saved && (
        <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> Saved to Field Leads (pending sync)
        </p>
      )}

      {/* Editable form */}
      <div className="mt-5 space-y-4">
<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-600">
              Name
              {fieldConfidence.name && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={handleChange('name')}
              placeholder="e.g. Jane Doe"
              className={ocrFieldClass(formData.name, fieldConfidence.name)}
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-600">
              Email
              {fieldConfidence.email && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={handleChange('email')}
              placeholder="jane@company.com"
              className={ocrFieldClass(formData.email, fieldConfidence.email)}
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-600">
              Phone
              {fieldConfidence.phone && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
            </label>
            <input
              type="tel"
              value={formData.phone}
              onChange={handleChange('phone')}
              placeholder="+1 555 000 1234"
              className={ocrFieldClass(formData.phone, fieldConfidence.phone)}
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-600">
              Company
              {fieldConfidence.company && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
            </label>
            <input
              type="text"
              value={formData.company}
              onChange={handleChange('company')}
              placeholder="Acme Inc."
              className={ocrFieldClass(formData.company, fieldConfidence.company)}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Conversation Tags
          </label>
          <input
            type="text"
            value={formData.tags}
            onChange={handleChange('tags')}
            placeholder="e.g. budget-approver, interested-in-platform"
            className={inputClass}
          />
        </div>

<div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            RM Quick Notes
          </label>
          <textarea
            rows={3}
            value={formData.notes}
            onChange={handleChange('notes')}
            placeholder="Key discussion points, follow-up action…"
            className={inputClass}
          />
        </div>

        {/* OCR Raw Diagnostics */}
        {ocrRawLines.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setShowOcrDiagnostics((v) => !v)}
              className="flex w-full items-center justify-between bg-slate-50 px-3 py-2 text-left text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
            >
              <span className="flex items-center gap-1.5">
                <ScanText className="h-3.5 w-3.5 text-slate-400" />
                OCR Raw Diagnostics
              </span>
              <span className="text-slate-400">{showOcrDiagnostics ? '−' : '+'}</span>
            </button>
            {showOcrDiagnostics && (
              <div className="border-t border-slate-100">
                <ol className="max-h-40 divide-y divide-slate-100 overflow-y-auto bg-white px-3 py-1 text-xs text-slate-700">
                  {ocrRawLines.map((line, idx) => (
                    <li
                      key={idx}
                      className="break-words py-1.5 hover:bg-slate-50"
                    >
                      {line}
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(ocrRawLines.join('\n'))}
                  className="w-full border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-left text-[11px] font-medium text-indigo-600 transition hover:bg-slate-100"
                >
                  Copy all lines
                </button>
              </div>
            )}
          </div>
        )}

        {/* AI Intent Classifier */}
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" /> AI Lead Priority
            </label>
            <button
              type="button"
              onClick={handleClassifyIntent}
              className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              Auto-classify
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {INTENT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setIntent(opt.value);
                  setAiConfidence(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm font-medium transition ${
                  intent === opt.value
                    ? 'border-indigo-500 bg-white text-indigo-700 ring-2 ring-indigo-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <span className={`inline-block h-2 w-2 rounded-full ${opt.color}`} />
                {opt.label}
              </button>
            ))}
          </div>

          {aiConfidence !== null && (
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <span className="font-medium text-emerald-600">
                Confidence {aiConfidence}%
              </span>
              {aiKeywords.length > 0 && (
                <span className="truncate">
                  &middot; matched: {aiKeywords.join(', ')}
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Saving…
            </>
          ) : (
            <>
              <Save className="h-4 w-4" /> Save to Field Leads
            </>
          )}
        </button>
      </div>
    </section>
  );
}
