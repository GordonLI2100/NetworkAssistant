## NetworkAnalyst Chat – Developer Guide

### What this app does
- Single-page Vite/React app that pairs a Gemini-powered chat with an optional network-graph side panel.
- Users ask biology/system-networks questions; the assistant can fetch protein interactions from SQLite, stream replies, and open a Cytoscape visualization of the network it just described.

### Project layout (key files)
- `index.html` – Tailwind CDN setup, import map, mounts `index.tsx`.
- `index.tsx` – React entry; renders `<App />` into `#root`.
- `App.tsx` – Page shell: header + chat + slide-in network canvas + footer; holds `graphElements` state and whether the canvas is open.
- `components/Header.tsx` / `Footer.tsx` – Static chrome.
- `components/ChatInterface.tsx` – Chat UI, streaming loop, tool handling, and triggers for the network canvas.
- `components/NetworkCanvas.tsx` – Cytoscape wrapper; renders nodes/edges provided by chat.
- `services/geminiService.ts` – Gemini client/session factory and tool definitions (list tables + table preview + interaction queries + canvas render).
- `services/sqliteService.ts` – Read-only SQLite accessors (list tables, table preview, and interaction queries; defaults to `name1`/`name2` columns) using `sql.js` (WASM) in-browser.
- `types.ts` – Shared chat and Cytoscape element types.
- `vite.config.ts` – Env wiring and aliases (`@` -> project root); exposes `GEMINI_API_KEY` as `process.env.API_KEY`.
- `public/data/` – Place your `.sqlite` file(s) here; default path is `/data/network.sqlite` when served.
- `public/sql-wasm.wasm` – wasm file required by `sql.js` (copy from `node_modules/sql.js/dist/sql-wasm.wasm` after install).

### Runtime flow
1. User types in the chat input (`ChatInterface`).
2. On send, the message is streamed through a Gemini chat session created in `geminiService`. A temporary “streaming” model message is added to state.
3. Streaming loop:
   - Text chunks append to the current model message in real time.
   - If Gemini emits function calls, each call is executed locally (in-browser via `sql.js`):
     - `listTables` → returns available tables.
     - `inspectTablePreview` → `previewTable` (returns columns + first few rows).
     - `fetchInteractionPartners` → `queryProteinInteractions` (SQLite lookup; read-only) using column mappings inferred from previews (defaults assume `name1`/`name2`). The JSON result is returned to Gemini.
     - `renderNetworkGraph` → updates `graphElements` in `App` and opens the canvas via `onOpenCanvas`.
   - The tool results are sent back into `sendMessageStream`, allowing Gemini to continue its reasoning and produce final text.
   - Optimization: on the first user turn, the app caches table names via `listTables` and sends them as a hidden hint alongside the initial user message to reduce extra tool calls.
4. When the model finishes, the streaming flag is cleared; the conversation stays in state.

### Network visualization
- `NetworkCanvas` initializes Cytoscape once, then reacts to `elements` prop changes.
- On update it clears existing elements, adds the new nodes/edges, and runs a `cose` layout.
- Nodes are styled by `type` (`transcription_factor` gets a diamond; default proteins are blue ellipses); edges are directed with arrowheads.
- Toolbar actions: fit-to-screen, zoom in/out, and close (signals `App` to hide the panel).

- Client creation: `createGeminiClient` uses `process.env.API_KEY` (injected from `GEMINI_API_KEY` via Vite).
- Chat session: `createChatSession` binds to `gemini-2.5-flash`, sets a systems-biology oriented instruction, and exposes four function tools:
  - `listTables` (discover available tables).
  - `inspectTablePreview` (column names + first rows to infer schema).
  - `fetchInteractionPartners` (protein lookup via SQLite; accepts table/column overrides inferred from previews; defaults to `name1`/`name2`).
  - `renderNetworkGraph` (expects Cytoscape-style `elements`; also cue to open the canvas).
- Data backing: `services/sqliteService.ts` reads from a local SQLite file in read-only mode via `sql.js` (WASM). No mock data is used.

### Styling and UI notes
- Tailwind is pulled from CDN (no local PostCSS/Vite plugin). Colors and fonts (Roboto/Lora) are configured inline in `index.html`.
- Background grid and slide animations are defined via Tailwind utility classes directly in components.
- No standalone CSS file is present despite `index.html` referencing `/index.css`.

### Running locally and adding your Gemini key
1. Install deps: `npm install`.
2. Copy the wasm runtime required by `sql.js` into `public/`:
   - `cp node_modules/sql.js/dist/sql-wasm.wasm public/sql-wasm.wasm`
3. Create `.env.local` in the project root with your key and (optional) DB config:
   ```
   GEMINI_API_KEY=your_key_here
   # Optional overrides (defaults shown)
   DB_PATH=/data/network.sqlite
   DB_TABLE=interactions
   SOURCE_COLUMN=name1
   TARGET_COLUMN=name2
   ```
   Vite loads this file and defines both `process.env.API_KEY` and `process.env.GEMINI_API_KEY`; `geminiService` reads `process.env.API_KEY`.
4. Put your `.sqlite` file under `public/data/` (or point `DB_PATH` at your preferred location; should be a served path, e.g., `/data/myfile.sqlite`).
5. Start dev server: `npm run dev` (defaults to `http://localhost:3000`).
6. Open the browser, chat, and use the canvas toggle button (network icon) to view rendered graphs. SQLite is read in-browser via `sql.js`, so the DB must be fetchable over HTTP from the app.
