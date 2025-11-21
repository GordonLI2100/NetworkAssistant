import initSqlJs, { Database, SqlJsStatic } from 'sql.js';

const DEFAULT_DB_PATH = process.env.DB_PATH || '/data/network.sqlite';
const DEFAULT_TABLE = process.env.DB_TABLE || 'interactions';
const DEFAULT_PREVIEW_LIMIT = 5;
const DEFAULT_RESULT_LIMIT = Number(process.env.RESULT_LIMIT || 100);

// Column names can be customized via env and/or per-call options to adapt to arbitrary SQLite exports
const ENV_SOURCE_COLUMN = process.env.SOURCE_COLUMN || 'source';
const ENV_TARGET_COLUMN = process.env.TARGET_COLUMN || 'target';
const ENV_INTERACTION_COLUMN = process.env.INTERACTION_COLUMN || 'interaction';
const ENV_SCORE_COLUMN = process.env.SCORE_COLUMN || 'score';
const ENV_TYPE_COLUMN = process.env.TYPE_COLUMN || 'type';

export interface QueryOptions {
  tableName?: string;
  sourceColumn?: string;
  targetColumn?: string;
  interactionColumn?: string;
  scoreColumn?: string;
  typeColumn?: string;
  limit?: number;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
let dbPromise: Promise<Database> | null = null;

const sanitizeIdentifier = (value: string) => {
  if (!value || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error('Invalid identifier supplied');
  }
  return `"${value}"`;
};

const loadSql = () => {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: (file) => `/sql-wasm.wasm`
    });
  }
  return sqlPromise;
};

const loadDatabase = async (dbPath: string) => {
  const response = await fetch(dbPath);
  if (!response.ok) {
    throw new Error(`Failed to load database at ${dbPath}`);
  }
  const buffer = await response.arrayBuffer();
  const SQL = await loadSql();
  console.log('[SQLite] Loaded database bytes:', buffer.byteLength, 'from', dbPath);
  return new SQL.Database(new Uint8Array(buffer));
};

const getDb = () => {
  if (!dbPromise) {
    dbPromise = loadDatabase(DEFAULT_DB_PATH);
  }
  return dbPromise;
};

const runQuery = (db: Database, sql: string, params: (string | number | null)[] = []) => {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: Record<string, any>[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
};

const getColumns = (db: Database, tableName: string) => {
  const safeTable = sanitizeIdentifier(tableName);
  const rows = runQuery(db, `PRAGMA table_info(${safeTable});`);
  return rows.map((r) => r.name as string);
};

export const listTables = async () => {
  const db = await getDb();
  const rows = runQuery(db, `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`);
  return rows.map((r) => r.name as string);
};

export const previewTable = async (tableName?: string, limit: number = DEFAULT_PREVIEW_LIMIT) => {
  const db = await getDb();
  const table = tableName || DEFAULT_TABLE;
  const safeTable = sanitizeIdentifier(table);
  const previewLimit = Number.isFinite(Number(limit)) && Number(limit) > 0
    ? Math.min(Number(limit), DEFAULT_RESULT_LIMIT)
    : DEFAULT_PREVIEW_LIMIT;
  const columns = getColumns(db, table);
  console.log('[SQLite] Preview table:', { table, limit: previewLimit });
  const rows = runQuery(db, `SELECT * FROM ${safeTable} LIMIT ?;`, [previewLimit]);
  return { table, columns, rows };
};

const ensureColumns = (columns: string[], required: string[]) => {
  const missing = required.filter((col) => !columns.includes(col));
  if (missing.length) {
    throw new Error(`Missing expected columns: ${missing.join(', ')}`);
  }
};

export const queryProteinInteractions = async (proteinName: string, options: QueryOptions = {}) => {
  const db = await getDb();
  const table = options.tableName || DEFAULT_TABLE;
  const safeTable = sanitizeIdentifier(table);
  const limit = Number.isFinite(Number(options.limit)) && Number(options.limit) > 0
    ? Math.min(Number(options.limit), DEFAULT_RESULT_LIMIT)
    : DEFAULT_RESULT_LIMIT;

  const columns = getColumns(db, table);

  const resolvedSource = options.sourceColumn || ENV_SOURCE_COLUMN;
  const resolvedTarget = options.targetColumn || ENV_TARGET_COLUMN;
  const resolvedInteraction = options.interactionColumn || ENV_INTERACTION_COLUMN;
  const resolvedScore = options.scoreColumn || ENV_SCORE_COLUMN;
  const resolvedType = options.typeColumn || ENV_TYPE_COLUMN;

  ensureColumns(columns, [resolvedSource, resolvedTarget]);

  const safeSource = sanitizeIdentifier(resolvedSource);
  const safeTarget = sanitizeIdentifier(resolvedTarget);
  const safeInteraction = resolvedInteraction ? sanitizeIdentifier(resolvedInteraction) : null;
  const safeScore = resolvedScore ? sanitizeIdentifier(resolvedScore) : null;
  const safeType = resolvedType ? sanitizeIdentifier(resolvedType) : null;

  const selectInteraction = safeInteraction && columns.includes(resolvedInteraction)
    ? `${safeInteraction} as interaction,`
    : `'interaction' as interaction,`;
  const selectScore = safeScore && columns.includes(resolvedScore)
    ? `${safeScore} as score,`
    : `NULL as score,`;
  const selectType = safeType && columns.includes(resolvedType)
    ? `${safeType} as type`
    : `'protein' as type`;

  const sql = `
    SELECT ${safeSource} as source,
           ${safeTarget} as target,
           ${selectInteraction}
           ${selectScore}
           ${selectType}
    FROM ${safeTable}
    WHERE lower(${safeSource}) = lower(?) OR lower(${safeTarget}) = lower(?)
    LIMIT ?;
  `;

  console.log('[SQLite] Query interactions:', {
    proteinName,
    table,
    columns: {
      source: resolvedSource,
      target: resolvedTarget,
      interaction: resolvedInteraction,
      score: resolvedScore,
      type: resolvedType
    },
    limit
  });
  const rows = runQuery(db, sql, [proteinName, proteinName, limit]);

  if (!rows.length) return null;

  return {
    id: proteinName,
    type: 'protein',
    interactions: rows.map((row) => ({
      partner: String(row.source).toLowerCase() === proteinName.toLowerCase() ? row.target : row.source,
      type: row.interaction || 'interaction',
      score: typeof row.score === 'number' ? row.score : (typeof row.score === 'string' ? Number(row.score) : undefined)
    }))
  };
};
