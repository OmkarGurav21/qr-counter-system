const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const BOOLEAN_COLUMNS = new Set(['active', 'is_veg', 'ai_upsells_enabled']);

let activeDialect = null; // 'postgres' | 'sqlite'
let pgPool = null;
let sqliteDb = null;
let initPromise = null;

/**
 * Translates PostgreSQL-style positional parameters ($1, $2, ...) into SQLite '?'
 * placeholders while ignoring string literals.
 */
function translatePgSqlToSqlite(sql, params = []) {
  const expandedParams = [];
  let out = '';
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
      out += ch;
      continue;
    }

    if (!inSingleQuote && ch === '$') {
      const match = sql.slice(i + 1).match(/^(\d+)/);
      if (match) {
        const paramIndex = Number(match[1]) - 1;
        expandedParams.push(normalizeSqliteParam(params[paramIndex]));
        out += '?';
        i += match[1].length;
        continue;
      }
    }

    out += ch;
  }

  return { sql: out, params: expandedParams };
}

function normalizeSqliteParam(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function normalizeSqliteRow(row) {
  if (!row || typeof row !== 'object') return row;
  const plain = {};
  for (const [key, val] of Object.entries(row)) {
    if (BOOLEAN_COLUMNS.has(key) && (val === 0 || val === 1)) {
      plain[key] = Boolean(val);
    } else {
      plain[key] = val;
    }
  }
  return plain;
}

async function createSqliteConnection() {
  const { DatabaseSync } = require('node:sqlite');
  const configuredPath = process.env.SQLITE_PATH || './data/cafe_counter.db';
  const resolvedPath = path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(__dirname, '../..', configuredPath);

  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  return db;
}

async function tryConnectPostgres() {
  const hasConnectionString = Boolean(process.env.DATABASE_URL);
  const useSsl =
    process.env.DB_SSL === 'true' ||
    (hasConnectionString && !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL));

  const poolConfig = hasConnectionString
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 4000,
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME || 'cafe_counter_orders',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 1500,
      };

  const pool = new Pool(poolConfig);

  pool.on('error', (err) => {
    console.error('PostgreSQL pool error:', err.message);
  });

  const client = await pool.connect();
  client.release();
  return pool;
}

async function ensureConnected() {
  if (activeDialect) return activeDialect;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const requested = (process.env.DB_CLIENT || 'auto').toLowerCase();

    if (requested === 'sqlite') {
      sqliteDb = await createSqliteConnection();
      activeDialect = 'sqlite';
      return activeDialect;
    }

    if (requested === 'postgres') {
      pgPool = await tryConnectPostgres();
      activeDialect = 'postgres';
      return activeDialect;
    }

    // auto mode: prefer PostgreSQL if reachable, fall back cleanly to SQLite
    try {
      pgPool = await tryConnectPostgres();
      activeDialect = 'postgres';
      return activeDialect;
    } catch (err) {
      console.warn(
        `PostgreSQL unavailable (${err.code || err.message}). Using local SQLite database.`
      );
      sqliteDb = await createSqliteConnection();
      activeDialect = 'sqlite';
      return activeDialect;
    }
  })();

  return initPromise;
}

function executeSqliteQuery(db, rawSql, params = []) {
  const trimmed = rawSql.trim();
  const { sql, params: boundParams } = translatePgSqlToSqlite(trimmed, params);
  const stmt = db.prepare(sql);

  const returnsRows =
    /^(SELECT|WITH|PRAGMA)\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed);

  if (returnsRows) {
    const rows = stmt.all(...boundParams).map(normalizeSqliteRow);
    return { rows, rowCount: rows.length };
  }

  const info = stmt.run(...boundParams);
  return { rows: [], rowCount: info.changes || 0 };
}

async function query(sql, params = []) {
  const dialect = await ensureConnected();
  if (dialect === 'postgres') {
    return pgPool.query(sql, params);
  }
  return executeSqliteQuery(sqliteDb, sql, params);
}

async function execRaw(sql) {
  const dialect = await ensureConnected();
  if (dialect === 'postgres') {
    return pgPool.query(sql);
  }
  sqliteDb.exec(sql);
  return { rows: [], rowCount: 0 };
}

async function transaction(fn) {
  const dialect = await ensureConnected();

  if (dialect === 'postgres') {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const tx = {
        query: (sql, params = []) => client.query(sql, params),
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // SQLite synchronous transaction wrapper
  sqliteDb.exec('BEGIN IMMEDIATE');
  try {
    const tx = {
      query: async (sql, params = []) => executeSqliteQuery(sqliteDb, sql, params),
    };
    const result = await fn(tx);
    sqliteDb.exec('COMMIT');
    return result;
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    throw err;
  }
}

async function getDialect() {
  return ensureConnected();
}

async function close() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  activeDialect = null;
  initPromise = null;
}

module.exports = {
  query,
  execRaw,
  transaction,
  getDialect,
  close,
};
