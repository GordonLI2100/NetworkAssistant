import initSqlJs, { Database, SqlJsStatic } from 'sql.js';

const DEFAULT_DB_PATH = process.env.DB_PATH || '/data/network.sqlite';
const DEFAULT_TABLE = process.env.DB_TABLE || 'interactions';
const DEFAULT_PREVIEW_LIMIT = 5;
const DEFAULT_RESULT_LIMIT = Number(process.env.RESULT_LIMIT || 100);

// Column names can be customized via env to adapt to existing SQLite exports
const SOURCE_COLUMN = process.env.SOURCE_COLUMN || 'source';
const TARGET_COLUMN = process.env.TARGET_COLUMN || 'target';
const INTERACTION_COLUMN = process.env.INTERACTION_COLUMN || 'interaction';
const SCORE_COLUMN = process.env.SCORE_COLUMN || 'score';
const TYPE_COLUMN = process.env.TYPE_COLUMN || 'type';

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

export const previewTable = async (tableName?: string, limit: number = DEFAULT_PREVIEW_LIMIT) => {
  const db = await getDb();
  const table = tableName || DEFAULT_TABLE;
  const safeTable = sanitizeIdentifier(table);
  const previewLimit = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.min(Number(limit), DEFAULT_RESULT_LIMIT) : DEFAULT_PREVIEW_LIMIT;
  const columns = getColumns(db, table);
  const rows = runQuery(db, `SELECT * FROM ${safeTable} LIMIT ?;`, [previewLimit]);
  return { table, columns, rows };
};

const ensureColumns = (columns: string[], required: string[]) => {
  const missing = required.filter((col) => !columns.includes(col));
  if (missing.length) {
    throw new Error(`Missing expected columns: ${missing.join(', ')}`);
  }
};

export const queryProteinInteractions = async (proteinName: string, tableName?: string) => {
  const db = await getDb();
  const table = tableName || DEFAULT_TABLE;
  const safeTable = sanitizeIdentifier(table);
  const safeSource = sanitizeIdentifier(SOURCE_COLUMN);
  const safeTarget = sanitizeIdentifier(TARGET_COLUMN);
  const safeInteraction = INTERACTION_COLUMN ? sanitizeIdentifier(INTERACTION_COLUMN) : null;
  const safeScore = SCORE_COLUMN ? sanitizeIdentifier(SCORE_COLUMN) : null;
  const safeType = TYPE_COLUMN ? sanitizeIdentifier(TYPE_COLUMN) : null;

  const columns = getColumns(db, table);
  ensureColumns(columns, [SOURCE_COLUMN, TARGET_COLUMN]);

  const selectInteraction = safeInteraction && columns.includes(INTERACTION_COLUMN)
    ? `${safeInteraction} as interaction,`
    : `'interaction' as interaction,`;
  const selectScore = safeScore && columns.includes(SCORE_COLUMN)
    ? `${safeScore} as score,`
    : `NULL as score,`;
  const selectType = safeType && columns.includes(TYPE_COLUMN)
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

  const rows = runQuery(db, sql, [proteinName, proteinName, DEFAULT_RESULT_LIMIT]);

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
