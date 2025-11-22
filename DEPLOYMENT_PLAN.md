## Deployment Plan – Frontend + Gemini Proxy

This plan keeps SQLite + tools in the browser, but moves all Gemini API calls behind a tiny backend proxy so the API key never ships to users. It is aimed at a short-lived public demo and a public GitHub repo.

---

## 1. Goals and Constraints

- Allow anyone to open the app in a browser and chat with the assistant.
- Prevent the Gemini API key from ever appearing in the shipped frontend bundle.
- Keep changes minimal: reuse current tool logic and SQLite-in-browser design.
- Support a quick tear-down: easy to revoke keys and shut down the proxy after the demo.

---

## 2. High-Level Architecture

- **Frontend (this repo, Vite/React)**  
  - Still serves a static SPA (chat UI + network canvas).  
  - Continues to run SQLite via `sql.js` in the browser.  
  - No longer imports `@google/genai` directly; instead, it calls a backend endpoint for chat.

- **Backend (new, small service)**  
  - Exposes an endpoint such as `POST /api/chat`.  
  - Holds the Gemini API key as a server-side environment variable.  
  - Uses `@google/genai` on the server to talk to Gemini.  
  - For the **first iteration**, can implement a simpler, non-streaming API: user message in → tool loop (if you want it backend-side) → final answer and graph data out.

- **Key idea:** the browser never sees the Gemini API key; only the backend does.

---

## 3. Minimal Changes in This Repo

### 3.1. Configuration and Env

- **Do not commit any real keys**:
  - Use `.env.local` for local development keys.
  - Add `.env`, `.env.*`, and `.env.local` to `.gitignore` if not already there.
- Replace references to `process.env.API_KEY` in the frontend with:
  - A config constant for your backend URL (e.g., `VITE_API_BASE_URL`), or
  - Use relative calls like `/api/chat` when front and backend are deployed together.

### 3.2. Frontend Code Changes

1. **Refactor `services/geminiService.ts`**  
   - Remove the direct `GoogleGenAI` client usage from the browser.  
   - Replace `createGeminiClient` / `createChatSession` with thin wrappers that call your backend endpoint:
     - e.g., `sendChatMessage(message, context)` that does a `fetch('/api/chat', { ... })`.  
   - Return a consistent shape: `{ text: string; elements?: CytoscapeElement[]; }` (or similar).

2. **Adapt `components/ChatInterface.tsx`**  
   - Replace calls to `chatSessionRef.current.sendMessageStream(...)` with calls to the new frontend service method (`sendChatMessage`).  
   - For a first pass, it’s fine to drop streaming and just:
     - Show a “typing…” indicator,
     - Await the full response from the backend, then
     - Append the final model message.
   - If the backend also returns graph elements, call `onUpdateGraph` and `onOpenCanvas` based on that response (rather than via Gemini tools).

3. **Keep SQLite client-side (for now)**  
   - No changes required to `services/sqliteService.ts` or the tool handling logic if you keep tools in the client.  
   - The “full” design would move tool execution to the backend, but that’s a larger change; for a quick demo, you can still let the browser fetch and inspect the SQLite file.

---

## 4. Backend Proxy (Outline Only)

You can implement the backend in any of these ways:

- **Vercel Serverless Function** in the same repo (if you convert to a Vercel project).
- **Cloudflare Worker** or **Google Cloud Run** service.
- A very small Express/Fastify/Koa app hosted anywhere.

**Responsibilities of `/api/chat`:**

- Read the user message (and optionally prior context) from the request body.
- Call Gemini using the server-side SDK:
  - Initialize the `GoogleGenAI` client with `process.env.GEMINI_API_KEY`.  
  - Use `gemini-2.5-flash` (or your chosen model).  
  - Optionally replicate the same system prompt you have now.
- Decide where the **tools run**:
  - **Option A (simpler, faster to ship):** No tools in backend. Use the backend only as a text chat proxy. Leave tool planning + SQLite access as-is in the browser.  
  - **Option B (more robust):** Move the full tool loop to the backend. The backend:
    - Receives user message,
    - Handles Gemini tool calls and SQLite queries,
    - Returns final text and graph elements to the frontend.
- Return JSON to the frontend:
  - e.g., `{ text: string; elements?: CytoscapeElement[]; debug?: any }`.

For a short demo, **Option A** is the minimal step to hide the key, but **Option B** is architecturally cleaner long-term.

---

## 5. Deployment Steps (Quick Demo)

1. **Prepare env and repo**
   - Ensure `.env.local` is git-ignored.  
   - Put your demo Gemini key in server-side config only (not in this repo).

2. **Deploy frontend**
   - Build: `npm run build`.  
   - Deploy `dist/` to a static host (Vercel, Netlify, Cloudflare Pages, etc.).

3. **Deploy backend proxy**
   - Choose a platform (Vercel function, Cloud Run, etc.).  
   - Set `GEMINI_API_KEY` as a secret/env variable on that platform.  
   - Point your frontend to the backend endpoint (`/api/chat` or a full URL).

4. **Verify**
   - Open the site, use the chat, and confirm:
     - Network tab shows only calls to your backend, not to Google directly with an embedded key.  
     - The deployed JS bundle doesn’t contain the API key string (search the built `dist` files).

5. **Tear-down after demo window**
   - Revoke the Gemini API key in the provider console.  
   - Disable or delete the backend service.  
   - Optionally, leave the frontend up but with a message that the demo has ended.

---

## 6. Publishing to GitHub – API Key Safety

When making this repo public:

- **Never commit secrets**
  - Ensure `.env`, `.env.local`, and any `.env.*` files are in `.gitignore`.  
  - Use example files instead, e.g. `.env.example` with placeholder values:
    - `GEMINI_API_KEY=your_demo_key_here` (but don’t commit a real key).

- **Scan history before pushing**
  - If the key was ever committed previously, rotate/revoke it:
    - Generate a new Gemini key for the demo.  
    - Delete the old one.

- **Document how others run it**
  - Add a short section in `README.md`:
    - How to set up `.env.local`.  
    - How to run the backend proxy with their own Gemini key.  
    - A clear warning: “Do not expose your key directly in the browser; always use a backend.”

---

## 7. Optional Enhancements for a Safer Demo

- **Rate limiting** on the backend (per IP or per session).
- **CORS restrictions** so only your demo domain can call the API.
- **Usage logging** (basic token counts, error logs) for the demo window.
- Support **short-lived keys** or plan a date to manually revoke the demo key.

---

## 8. Suggested Branch Workflow

- Create a feature branch, e.g. `feature/gemini-proxy-deploy`.
- Implement minimal backend proxy + frontend wiring as described above.
- Update `README.md` with:
  - New architecture diagram/description.
  - Local dev instructions (frontend + backend).
  - Deployment notes.
- After manual testing, merge into main and tag a release for the public demo.

