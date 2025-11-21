import sqlite3 from 'sqlite3';

sqlite3.verbose();

const DEFAULT_DB_PATH = process.env.DB_PATH || 'data/network.sqlite';
const DEFAULT_TABLE = process.env.DB_TABLE || 'interactions';
const DEFAULT_PREVIEW_LIMIT = 5;
const DEFAULT_RESULT_LIMIT = Number(process.env.RESULT_LIMIT || 100);

// Column names can be customized via env to adapt to existing SQLite exports
const SOURCE_COLUMN = process.env.SOURCE_COLUMN || 'source';
const TARGET_COLUMN = process.env.TARGET_COLUMN || 'target';
const INTERACTION_COLUMN = process.env.INTERACTION_COLUMN || 'interaction';
const SCORE_COLUMN = process.env.SCORE_COLUMN || 'score';
const TYPE_COLUMN = process.env.TYPE_COLUMN || 'type';

let dbPromise: Promise<sqlite3.Database> | null = null;

const sanitizeIdentifier = (value: string) => {
  if (!value || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error('Invalid identifier supplied');
  }
  return `"${value}"`;
};

const getDb = () => {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const db = new sqlite3.Database(DEFAULT_DB_PATH, sqlite3.OPEN_READONLY, (err) => {
        if (err) reject(err);
        else resolve(db);
      });
    });
  }
  return dbPromise;
};

const runAll = <T>(db: sqlite3.Database, sql: string, params: any[] = []) => {
  return new Promise<T[]>((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
};

const getColumns = async (db: sqlite3.Database, tableName: string) => {
  const safeTable = sanitizeIdentifier(tableName);
  const pragmaRows = await runAll<{ name: string }>(db, `PRAGMA table_info(${safeTable});`);
  return pragmaRows.map((r) => r.name);
};

export const previewTable = async (tableName?: string, limit: number = DEFAULT_PREVIEW_LIMIT) => {
  const db = await getDb();
  const table = tableName || DEFAULT_TABLE;
  const safeTable = sanitizeIdentifier(table);
  const previewLimit = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.min(Number(limit), DEFAULT_RESULT_LIMIT) : DEFAULT_PREVIEW_LIMIT;
  const columns = await getColumns(db, table);
  const rows = await runAll(db, `SELECT * FROM ${safeTable} LIMIT ?;`, [previewLimit]);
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
  const safeInteraction = sanitizeIdentifier(INTERACTION_COLUMN);
  const safeScore = sanitizeIdentifier(SCORE_COLUMN);
  const safeType = sanitizeIdentifier(TYPE_COLUMN);

  const columns = await getColumns(db, table);
  ensureColumns(columns, [SOURCE_COLUMN, TARGET_COLUMN]);

  const sql = `
    SELECT ${safeSource} as source,
           ${safeTarget} as target,
           ${columns.includes(INTERACTION_COLUMN) ? `${safeInteraction} as interaction,` : `'interaction' as interaction,`}
           ${columns.includes(SCORE_COLUMN) ? `${safeScore} as score,` : `NULL as score,`}
           ${columns.includes(TYPE_COLUMN) ? `${safeType} as type` : `'protein' as type`}
    FROM ${safeTable}
    WHERE lower(${safeSource}) = lower(?) OR lower(${safeTarget}) = lower(?)
    LIMIT ?;
  `;

  const rows = await runAll<{
    source: string;
    target: string;
    interaction?: string;
    score?: number;
    type?: string;
  }>(db, sql, [proteinName, proteinName, DEFAULT_RESULT_LIMIT]);

  if (!rows.length) return null;

  return {
    id: proteinName,
    type: 'protein',
    interactions: rows.map((row) => ({
      partner: row.source.toLowerCase() === proteinName.toLowerCase() ? row.target : row.source,
      type: row.interaction || 'interaction',
      score: typeof row.score === 'number' ? row.score : undefined
    }))
  };
};
