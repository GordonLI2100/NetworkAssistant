import http from 'http';
import { GoogleGenAI } from '@google/genai';

const PORT = process.env.PORT || 3001;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.error('Missing GEMINI_API_KEY environment variable.');
  process.exit(1);
}

const client = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

const SYSTEM_PROMPT = `
You are an expert systems biologist assistant. Use the "Processing" then "Answer" format:
- Processing: short bullet-like lines describing what you did.
- Answer: clean Markdown with headings/bullets, focusing on findings. Do not repeat "Opening Network Canvas..." here.
- Do not ask for permission to run read-only queries; just do it.
`;

const readJson = (req) =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'));
      } catch (err) {
        reject(err);
      }
    });
  });

const send = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  });
  res.end(JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    send(res, 200, { ok: true });
    return;
  }

  if (req.method !== 'POST' || req.url !== '/api/chat') {
    send(res, 404, { error: 'Not found' });
    return;
  }

  try {
    const body = await readJson(req);
    const { message, tableHint, history } = body || {};
    if (!message) {
      send(res, 400, { error: 'Missing message' });
      return;
    }

    const contents = [];
    if (Array.isArray(history)) {
      history.forEach((h) => {
        if (h?.role && h?.text) {
          contents.push({ role: h.role, parts: [{ text: h.text }] });
        }
      });
    }

    const parts = [{ text: message }];
    if (tableHint) parts.push({ text: tableHint });
    contents.push({ role: 'user', parts });

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      systemInstruction: SYSTEM_PROMPT,
      contents,
    });

    const text =
      response?.response?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('') || '';

    send(res, 200, { text });
  } catch (err) {
    console.error('[server] Error', err);
    send(res, 500, { error: 'Internal error' });
  }
});

server.listen(PORT, () => {
  console.log(`Chat proxy listening on http://localhost:${PORT}/api/chat`);
});
