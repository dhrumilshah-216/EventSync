# EventSync

**Offline-first event lead capture and synchronization platform.**

EventSync lets your stall teams capture leads with zero network dependency. Data is written to a local IndexedDB instantly, then synchronized to the backend as soon as connectivity returns. It pairs an offline-first React + Vite frontend with a FastAPI backend and PowerSync-style conflict resolution.

---

## Architecture

```
EventSync/
├── frontend/          # React 18 + Vite + Dexie (IndexedDB) + Tailwind
│   ├── public/        # PWA shell, service worker, manifest
│   └── src/
│       ├── components # StallKiosk, FieldCapture, OfflineBadge, Navbar…
│       ├── views/     # Dashboard, LeadList, LeadDetail
│       ├── hooks/     # useNetworkStatus, useSyncStatus
│       ├── services/  # apiService (HTTP seam for sync)
│       ├── db/        # dexieDB (EventSyncDB schema)
│       ├── ai/        # OCR / Speech / NLP web workers
│       └── sync/      # powerSync engine + syncRules.yaml
├── backend/           # FastAPI + SQLAlchemy + PostgreSQL
├── database/          # schema.sql, knowledge_graph.sql, triggers.sql
└── models/            # whisper / tesseract / finbert model weights
```

### Offline-first data flow

1. **Capture** – Stall Kiosk writes a contact to `EventSyncDB` (IndexedDB) with `sync_status: 'pending'`. **No network call is made.**
2. **Store** – `LeadList` renders live from Dexie via `useLiveQuery`.
3. **Sync** – When the device comes back online, `powerSync` batches pending records and pushes them to the backend, flipping the status to `synced`.

---

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 (Vite dev server).

The app is fully functional offline — all lead capture and listing happen in the browser's IndexedDB.

### Manual offline test (no server needed)

1. Start the dev server: `npm run dev`.
2. Open http://localhost:5173 in Chrome.
3. Add a few leads via the **Stall Kiosk** — they appear instantly in the **Saved Leads** table.
4. Open **DevTools** (`F12`) → **Network** tab.
5. In the **Network** dropdown, select **Offline** (or use the Wi-Fi kill switch). The badge flips to **OFFLINE (Local Mode)**.
6. Keep adding leads while offline — each one is saved locally with a `pending` status and still shows in the table.
7. Turn the network back **Online**. The badge returns to **ONLINE** and pending records are queued for background sync.

> Tip: In DevTools, also check the **Application** tab → **IndexedDB** → `EventSyncDB` → `contacts` to inspect the local records.

---

## Backend Setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# Start PostgreSQL, then apply the schema:
psql -U postgres -d eventsync -f ../database/schema.sql
psql -U postgres -d eventsync -f ../database/triggers.sql

uvicorn app.main:app --reload --port 8000
```

API docs are served at http://localhost:8000/docs.

### Docker (backend only)

```bash
cd backend
docker build -t eventsync-backend .
docker run -p 8000:8000 eventsync-backend
```

---

## Database

- `database/schema.sql` – core `contacts` and `audit_logs` tables.
- `database/knowledge_graph.sql` – nodes/edges for the analytics recommendation layer.
- `database/triggers.sql` – auto `created_at` and audit logging triggers.

---

## AI Models (`models/`)

Scaffold directories for offline model weights used by the web workers in `frontend/src/ai/`:

| Model     | Directory          | Consumer        |
|-----------|--------------------|-----------------|
| Whisper   | `models/whisper/`  | `speechWorker`  |
| Tesseract | `models/tesseract/`| `ocrWorker`     |
| FinBERT   | `models/finbert/`  | `nlpWorker`     |

**Note:** Model weights are intentionally not committed. See each directory's `.gitkeep` for the expected file format.

---

## License

Private / internal project. See your organization's licensing policy.
