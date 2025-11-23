## NetworkAnalyst Chat – Developer Guide

### What this app does
- Vite/React SPA that pairs a Gemini-powered chat with an optional network-graph side panel.
- Users ask biology/system-networks questions; the assistant can fetch interactions from SQLite and open a Cytoscape visualization.
- Gemini calls are proxied through a backend `/api/chat` so the API key never ships to the browser. SQLite stays client-side via `sql.js`.

### Project layout (key files)
- `index.html` – Tailwind CDN setup, import map, mounts `index.tsx`.
- `index.tsx` – React entry; renders `<App />` into `#root`.
- `App.tsx` – Page shell: header + chat + slide-in, resizable network canvas; holds `graphElements` state and canvas open/width.
- `components/ChatInterface.tsx` – Chat UI; calls backend `/api/chat`; updates canvas if elements are returned.
- `components/NetworkCanvas.tsx` – Cytoscape wrapper; renders nodes/edges; query nodes styled distinctly.
- `services/chatProxy.ts` – Thin fetch wrapper to backend `/api/chat`.
- `services/sqliteService.ts` – Read-only SQLite accessors (list tables, preview, and interaction queries; defaults `name1`/`name2`) using `sql.js` (WASM) in-browser.
- `types.ts` – Shared chat and Cytoscape element types.
- `vite.config.ts` – Env wiring and aliases (`@` -> project root); frontend reads `VITE_API_BASE_URL` for the proxy target.
- `public/data/` – Place your `.sqlite` file(s) here; default path is `/data/network.sqlite` when served.
- `public/sql-wasm.wasm` – wasm file required by `sql.js` (copy from `node_modules/sql.js/dist/sql-wasm.wasm` after install).
- `server/server.js` – Minimal backend proxy for `/api/chat`; holds the Gemini key server-side.

### Runtime flow
1. User types in the chat input (`ChatInterface`).
2. On send, the frontend calls the backend proxy (`/api/chat`) with the user message, history, and optional table hints (cached via `listTables` on first turn).
3. The backend calls Gemini (server-side key) and returns final text and optionally Cytoscape elements.
4. If elements are returned, the frontend updates `graphElements` and opens the canvas; the model message is appended (no client-side streaming).

### Gemini integration and tools
- Backend proxy: `server/server.js` uses `@google/genai` with `process.env.GEMINI_API_KEY`; applies the prompt; returns text (can be extended to return graph elements).
- Frontend chat: `services/chatProxy.ts` posts to `/api/chat`; no direct Gemini SDK in the browser.
- Data backing: `services/sqliteService.ts` reads from a local SQLite file in read-only mode via `sql.js` (WASM). Table hints can be passed to the backend.

### Styling and UI notes
- Tailwind pulled from CDN; fonts configured in `index.html`.
- Background grid and slide animations via Tailwind utilities in components.
- Canvas is resizable; query nodes are highlighted if `data.query=true`.

### Running locally
1. Install deps: `npm install`.
2. Copy wasm runtime: `cp node_modules/sql.js/dist/sql-wasm.wasm public/sql-wasm.wasm`.
3. Create `.env.local`:
   ```
   GEMINI_API_KEY=your_key_here          # used only by the backend proxy
   VITE_API_BASE_URL=http://localhost:3001
   # Optional overrides for client-side SQLite
   DB_PATH=/data/network.sqlite
   DB_TABLE=interactions
   SOURCE_COLUMN=name1
   TARGET_COLUMN=name2
   ```
4. Put your `.sqlite` under `public/data/` (or adjust `DB_PATH`).
5. Start backend proxy: `npm run dev:server` (defaults to http://localhost:3001/api/chat).
6. Start frontend: `npm run dev`.
7. Open the browser, chat, and use the canvas toggle. SQLite is read in-browser via `sql.js`; Gemini calls go through the backend proxy (key stays server-side).
