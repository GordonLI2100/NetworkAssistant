<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1fntPqlvtKAskf0FXqmGATXiHO_Czp4wR

## Run Locally

**Prerequisites:** Node.js

1) Install dependencies:
   ```bash
   npm install
   ```
2) Create `.env.local` (or copy `.env.example`) and set your Gemini key **for the backend only**:
   ```
   GEMINI_API_KEY=your_key_here
   VITE_API_BASE_URL=http://localhost:3001
   ```
3) Start the backend proxy (holds the key, serves `/api/chat`):
   ```bash
   npm run dev:server
   ```
4) In another terminal, start the frontend:
   ```bash
   npm run dev
   ```
5) Open the app (default Vite port) and chat. The browser no longer calls Gemini directly; all Gemini calls go through the backend proxy. SQLite remains client-side via `sql.js` served from `/public/data/`.
