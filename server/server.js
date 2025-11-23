import http from 'http';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, FunctionDeclaration, Type } from '@google/genai';
import sqlite3 from 'sqlite3';

const PORT = process.env.PORT || 3001;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'public', 'data', 'network.sqlite');
const DEFAULT_TABLE = process.env.DB_TABLE || 'interactions';
const DEFAULT_SOURCE = process.env.SOURCE_COLUMN || 'name1';
const DEFAULT_TARGET = process.env.TARGET_COLUMN || 'name2';
const DEFAULT_LIMIT = Number(process.env.RESULT_LIMIT || 100);

if (!GEMINI_API_KEY) {
  console.error('Missing GEMINI_API_KEY environment variable.');
  process.exit(1);
}

if (!fs.existsSync(DB_PATH)) {
  console.warn(`[server] Warning: DB file not found at ${DB_PATH}. Preview/query tools will fail until a DB is placed there.`);
}

const client = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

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

// SQLite helpers (Node-only)
const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
  if (err) console.error('[SQLite] Error opening DB', err);
  else console.log('[SQLite] Opened DB at', DB_PATH);
});

const allAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const listTables = async () => {
  const rows = await allAsync(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`);
  return rows.map((r) => r.name);
};

const inspectTablePreview = async (tableName = DEFAULT_TABLE, limit = 5) => {
  const previewLimit = Math.max(1, Math.min(Number(limit) || 5, DEFAULT_LIMIT));
  const columns = await allAsync(`PRAGMA table_info(${tableName});`);
  const rows = await allAsync(`SELECT * FROM ${tableName} LIMIT ?;`, [previewLimit]);
  return { table: tableName, columns: columns.map((c) => c.name), rows };
};

const queryInteractions = async ({
  proteinName,
  tableName = DEFAULT_TABLE,
  sourceColumn = DEFAULT_SOURCE,
  targetColumn = DEFAULT_TARGET,
  limit = DEFAULT_LIMIT,
}) => {
  const columns = await allAsync(`PRAGMA table_info(${tableName});`);
  const columnNames = columns.map((c) => c.name);
  if (!columnNames.includes(sourceColumn) || !columnNames.includes(targetColumn)) {
    throw new Error(`Missing expected columns: ${sourceColumn}, ${targetColumn}`);
  }
  const sql = `
    SELECT ${sourceColumn} as source, ${targetColumn} as target
    FROM ${tableName}
    WHERE lower(${sourceColumn}) = lower(?) OR lower(${targetColumn}) = lower(?)
    LIMIT ?;
  `;
  const rows = await allAsync(sql, [proteinName, proteinName, limit]);
  if (!rows.length) return null;
  return {
    id: proteinName,
    type: 'protein',
    interactions: rows.map((row) => ({
      partner: String(row.source).toLowerCase() === proteinName.toLowerCase() ? row.target : row.source,
    })),
  };
};

// Tool definitions
const fetchInteractionPartnersTool = {
  name: 'fetchInteractionPartners',
  description: 'Searches the database for interaction partners of a specific gene or protein.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      proteinName: { type: Type.STRING },
      tableName: { type: Type.STRING },
      sourceColumn: { type: Type.STRING },
      targetColumn: { type: Type.STRING },
      limit: { type: Type.INTEGER },
    },
    required: ['proteinName'],
  },
};

const listTablesTool = {
  name: 'listTables',
  description: 'Lists available tables.',
  parameters: { type: Type.OBJECT, properties: {} },
};

const inspectTablePreviewTool = {
  name: 'inspectTablePreview',
  description: 'Reads column names and first few rows from a table.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      tableName: { type: Type.STRING },
      limit: { type: Type.INTEGER },
    },
  },
};

const renderNetworkGraphTool = {
  name: 'renderNetworkGraph',
  description: 'Returns graph elements to render a network visualization.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      elements: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            group: { type: Type.STRING },
            data: { type: Type.OBJECT },
          },
        },
      },
    },
    required: ['elements'],
  },
};

const SYSTEM_PROMPT = `
You are an expert systems biologist assistant within NetworkAnalyst.
- Use tools autonomously; do not ask for permission for read-only operations.
- Treat listing tables, inspecting schemas, and querying interactions as internal steps.
- Structure replies into two sections: 
  Processing: short bullet-like steps you performed (e.g., listing tables, inspecting schema, querying, opening canvas).
  Answer: clean Markdown with findings; do not repeat "Opening Network Canvas..." here.
- When visualizing, set data.query=true on query nodes; mention canvas opening in Processing only.
`;

const runChat = async ({ message, tableHint, history }) => {
  const chat = client.chats.create({
    model: 'gemini-2.5-flash',
    config: {
      systemInstruction: SYSTEM_PROMPT,
      tools: [{ functionDeclarations: [listTablesTool, inspectTablePreviewTool, fetchInteractionPartnersTool, renderNetworkGraphTool] }],
    },
    history: Array.isArray(history)
      ? history
          .filter((h) => h?.role && h?.text)
          .map((h) => ({ role: h.role, parts: [{ text: h.text }] }))
      : [],
  });

  let current = await chat.sendMessageStream({
    message: tableHint ? [{ text: message }, { text: tableHint }] : { text: message },
  });

  let accumulatedText = '';
  let elements = null;

  while (true) {
    const functionCallsToProcess = [];
    for await (const chunk of current) {
      const parts = chunk.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.text) accumulatedText += part.text;
        if (part.functionCall) functionCallsToProcess.push(part.functionCall);
      }
    }

    if (!functionCallsToProcess.length) break;

    const functionResponseParts = [];
    for (const call of functionCallsToProcess) {
      let result = {};
      try {
        if (call.name === 'listTables') {
          result = { result: JSON.stringify(await listTables()) };
        } else if (call.name === 'inspectTablePreview') {
          const args = call.args || {};
          result = { result: JSON.stringify(await inspectTablePreview(args.tableName, args.limit)) };
        } else if (call.name === 'fetchInteractionPartners') {
          const args = call.args || {};
          const data = await queryInteractions({
            proteinName: args.proteinName,
            tableName: args.tableName,
            sourceColumn: args.sourceColumn,
            targetColumn: args.targetColumn,
            limit: args.limit,
          });
          result = { result: data ? JSON.stringify(data) : 'No data found for this protein.' };
        } else if (call.name === 'renderNetworkGraph') {
          const args = call.args || {};
          if (args.elements) {
            elements = args.elements;
          }
          result = { result: 'Canvas elements captured.' };
        }
      } catch (err) {
        console.error('[tool error]', call.name, err);
        result = { error: err?.message || 'Tool error' };
      }

      functionResponseParts.push({
        functionResponse: {
          name: call.name,
          response: result,
          id: call.id,
        },
      });
    }

    current = await chat.sendMessageStream({ message: functionResponseParts });
  }

  return { text: accumulatedText || '', elements };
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
    const result = await runChat({ message, tableHint, history });
    send(res, 200, result);
  } catch (err) {
    console.error('[server] Error', err);
    send(res, 500, { error: 'Internal error' });
  }
});

server.listen(PORT, () => {
  console.log(`Chat proxy listening on http://localhost:${PORT}/api/chat`);
});
