//! SQLite access for the desktop app.
//!
//! The TypeScript `TauriDriver` (packages/db/src/drivers/tauri.ts) calls these
//! functions through Tauri commands. One connection is held per open company
//! file, so a batch really is a single transaction.
//!
//! Errors are returned as plain strings. When a database trigger raised one of
//! LedgerLab's own codes (e.g. `JE_IMMUTABLE`), the string is exactly that
//! code, so the TypeScript side can explain it in plain language.

use rusqlite::types::{Value, ValueRef};
use rusqlite::{params_from_iter, Connection, OpenFlags};
use serde::Deserialize;
use serde_json::{Map, Number, Value as Json};
use std::path::Path;

#[derive(Debug, Deserialize)]
pub struct Statement {
    pub sql: String,
    #[serde(default)]
    pub params: Vec<Json>,
}

/// Turn a rusqlite error into the message the TypeScript side expects.
pub fn error_text(e: rusqlite::Error) -> String {
    match e {
        // RAISE(ABORT, 'CODE') arrives as a SQLite failure carrying the message.
        rusqlite::Error::SqliteFailure(_, Some(msg)) => msg,
        other => other.to_string(),
    }
}

/// JSON parameter → SQLite value. Binary data arrives as `{"$blob": [bytes]}`.
pub fn json_to_sql(v: &Json) -> Result<Value, String> {
    Ok(match v {
        Json::Null => Value::Null,
        Json::Bool(b) => Value::Integer(i64::from(*b)),
        Json::Number(n) => {
            if let Some(i) = n.as_i64() {
                Value::Integer(i)
            } else if let Some(f) = n.as_f64() {
                Value::Real(f)
            } else {
                return Err(format!("unsupported number parameter: {n}"));
            }
        }
        Json::String(s) => Value::Text(s.clone()),
        Json::Object(o) => match o.get("$blob") {
            Some(Json::Array(items)) => Value::Blob(
                items
                    .iter()
                    .map(|x| x.as_u64().filter(|b| *b <= 255).map(|b| b as u8).ok_or("blob items must be bytes"))
                    .collect::<Result<Vec<u8>, _>>()?,
            ),
            _ => return Err("object parameters must be {\"$blob\": [...]}".into()),
        },
        Json::Array(_) => return Err("array parameters are not supported".into()),
    })
}

/// SQLite value → JSON. Integers beyond JavaScript's safe range are refused
/// rather than silently losing precision.
pub fn sql_to_json(v: ValueRef<'_>) -> Result<Json, String> {
    const MAX_SAFE: i64 = 9_007_199_254_740_991;
    Ok(match v {
        ValueRef::Null => Json::Null,
        ValueRef::Integer(i) => {
            if !(-MAX_SAFE..=MAX_SAFE).contains(&i) {
                return Err(format!("integer {i} is outside JavaScript's safe range"));
            }
            Json::Number(Number::from(i))
        }
        ValueRef::Real(f) => Number::from_f64(f).map(Json::Number).unwrap_or(Json::Null),
        ValueRef::Text(t) => Json::String(String::from_utf8_lossy(t).into_owned()),
        ValueRef::Blob(b) => {
            let mut m = Map::new();
            m.insert("$blob".into(), Json::Array(b.iter().map(|x| Json::from(*x)).collect()));
            Json::Object(m)
        }
    })
}

fn params(values: &[Json]) -> Result<Vec<Value>, String> {
    values.iter().map(json_to_sql).collect()
}

/// Open a company file. `create` starts a fresh, empty file (replacing any
/// file the user chose to overwrite in the save dialog).
pub fn open(path: &str, create: bool, read_only: bool) -> Result<Connection, String> {
    if create {
        for suffix in ["", "-wal", "-shm"] {
            let p = format!("{path}{suffix}");
            if Path::new(&p).exists() {
                std::fs::remove_file(&p).map_err(|e| format!("could not replace {p}: {e}"))?;
            }
        }
    } else if !Path::new(path).exists() {
        return Err(format!("file not found: {path}"));
    }
    let flags = if read_only {
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX
    } else {
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_CREATE | OpenFlags::SQLITE_OPEN_NO_MUTEX
    };
    let conn = Connection::open_with_flags(path, flags).map_err(error_text)?;
    conn.execute_batch("PRAGMA foreign_keys = ON;").map_err(error_text)?;
    if !read_only {
        // journal_mode returns a row, so it is read with query_row.
        conn.query_row("PRAGMA journal_mode = WAL", [], |_| Ok(())).map_err(error_text)?;
    }
    Ok(conn)
}

/// Open an existing database, or create an empty one (never replaces data).
pub fn open_or_create(path: &str) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(error_text)?;
    conn.execute_batch("PRAGMA foreign_keys = ON;").map_err(error_text)?;
    conn.query_row("PRAGMA journal_mode = WAL", [], |_| Ok(())).map_err(error_text)?;
    Ok(conn)
}

pub fn query(conn: &Connection, sql: &str, values: &[Json]) -> Result<Vec<Map<String, Json>>, String> {
    let mut stmt = conn.prepare(sql).map_err(error_text)?;
    let names: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();
    let mut rows = stmt.query(params_from_iter(params(values)?)).map_err(error_text)?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(error_text)? {
        let mut obj = Map::new();
        for (i, name) in names.iter().enumerate() {
            obj.insert(name.clone(), sql_to_json(row.get_ref(i).map_err(error_text)?)?);
        }
        out.push(obj);
    }
    Ok(out)
}

/// Run one statement; any rows it returns are discarded.
pub fn run(conn: &Connection, sql: &str, values: &[Json]) -> Result<(), String> {
    let mut stmt = conn.prepare(sql).map_err(error_text)?;
    let mut rows = stmt.query(params_from_iter(params(values)?)).map_err(error_text)?;
    while rows.next().map_err(error_text)?.is_some() {}
    Ok(())
}

/// All statements in one `BEGIN IMMEDIATE … COMMIT`; any failure rolls back everything.
pub fn batch(conn: &Connection, statements: &[Statement]) -> Result<(), String> {
    conn.execute_batch("BEGIN IMMEDIATE").map_err(error_text)?;
    let result = statements.iter().try_for_each(|s| run(conn, &s.sql, &s.params));
    match result {
        Ok(()) => conn.execute_batch("COMMIT").map_err(error_text),
        Err(e) => {
            let _ = conn.execute_batch("ROLLBACK");
            Err(e)
        }
    }
}

pub fn exec(conn: &Connection, script: &str) -> Result<(), String> {
    conn.execute_batch(script).map_err(error_text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn mem() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        c
    }

    fn stmt(sql: &str, params: Vec<Json>) -> Statement {
        Statement { sql: sql.into(), params }
    }

    #[test]
    fn round_trips_values_through_json() {
        let c = mem();
        exec(&c, "CREATE TABLE t (i INTEGER, r REAL, s TEXT, b BLOB, n)").unwrap();
        run(&c, "INSERT INTO t VALUES (?, ?, ?, ?, ?)", &[json!(123456789012345_i64), json!(1.5), json!("héllo"), json!({"$blob": [0, 255, 7]}), Json::Null]).unwrap();
        let rows = query(&c, "SELECT * FROM t", &[]).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["i"], json!(123456789012345_i64));
        assert_eq!(rows[0]["r"], json!(1.5));
        assert_eq!(rows[0]["s"], json!("héllo"));
        assert_eq!(rows[0]["b"], json!({"$blob": [0, 255, 7]}));
        assert_eq!(rows[0]["n"], Json::Null);
    }

    #[test]
    fn refuses_integers_javascript_cannot_represent() {
        let c = mem();
        let err = query(&c, "SELECT 9007199254740993 AS big", &[]).unwrap_err();
        assert!(err.contains("safe range"), "{err}");
    }

    #[test]
    fn batch_is_atomic() {
        let c = mem();
        exec(&c, "CREATE TABLE t (x INTEGER NOT NULL)").unwrap();
        let err = batch(&c, &[stmt("INSERT INTO t VALUES (1)", vec![]), stmt("INSERT INTO t VALUES (NULL)", vec![])]).unwrap_err();
        assert!(err.contains("NOT NULL"), "{err}");
        assert_eq!(query(&c, "SELECT COUNT(*) AS n FROM t", &[]).unwrap()[0]["n"], json!(0));
        batch(&c, &[stmt("INSERT INTO t VALUES (?)", vec![json!(1)]), stmt("INSERT INTO t VALUES (?)", vec![json!(2)])]).unwrap();
        assert_eq!(query(&c, "SELECT COUNT(*) AS n FROM t", &[]).unwrap()[0]["n"], json!(2));
    }

    #[test]
    fn trigger_codes_come_back_verbatim() {
        let c = mem();
        exec(&c, "CREATE TABLE t (x); CREATE TRIGGER no BEFORE INSERT ON t BEGIN SELECT RAISE(ABORT, 'JE_IMMUTABLE'); END;").unwrap();
        assert_eq!(run(&c, "INSERT INTO t VALUES (1)", &[]).unwrap_err(), "JE_IMMUTABLE");
        assert_eq!(batch(&c, &[stmt("INSERT INTO t VALUES (1)", vec![])]).unwrap_err(), "JE_IMMUTABLE");
    }

    #[test]
    fn rejects_malformed_parameters() {
        assert!(json_to_sql(&json!([1, 2])).is_err());
        assert!(json_to_sql(&json!({"x": 1})).is_err());
        assert!(json_to_sql(&json!({"$blob": [256]})).is_err());
        assert_eq!(json_to_sql(&json!(true)).unwrap(), Value::Integer(1));
    }

    #[test]
    fn create_replaces_file_and_vacuum_into_backs_up() {
        let dir = std::env::temp_dir().join(format!("ledgerlab-rs-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("c.llco");
        let p = path.to_str().unwrap();
        std::fs::write(&path, b"old junk").unwrap();
        let c = open(p, true, false).unwrap();
        exec(&c, "CREATE TABLE t (x); INSERT INTO t VALUES (42);").unwrap();
        let backup = dir.join("b.llco");
        run(&c, "VACUUM INTO ?", &[json!(backup.to_str().unwrap())]).unwrap();
        drop(c);
        let ro = open(backup.to_str().unwrap(), false, true).unwrap();
        assert_eq!(query(&ro, "SELECT x FROM t", &[]).unwrap()[0]["x"], json!(42));
        assert!(run(&ro, "INSERT INTO t VALUES (1)", &[]).is_err(), "read-only connection must refuse writes");
        assert!(open(dir.join("missing.llco").to_str().unwrap(), false, false).is_err());
        // open_or_create keeps existing data and creates missing files
        let app = dir.join("app.db");
        exec(&open_or_create(app.to_str().unwrap()).unwrap(), "CREATE TABLE p (x); INSERT INTO p VALUES (7);").unwrap();
        assert_eq!(query(&open_or_create(app.to_str().unwrap()).unwrap(), "SELECT x FROM p", &[]).unwrap()[0]["x"], json!(7));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
