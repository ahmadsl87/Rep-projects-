//! LedgerLab desktop core: Tauri commands over SQLite connections.
//!
//! Two connections can be open at once, each under a handle:
//! - `company`: the open company file (default for every command);
//! - `app`: the app database with learning progress, in the OS app-data folder.

pub mod db;

use serde_json::{Map, Value as Json};
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{Manager, State};

#[derive(Default)]
pub struct Connections(Mutex<HashMap<String, rusqlite::Connection>>);

const DEFAULT_HANDLE: &str = "company";
const APP_DB_FILE: &str = "ledgerlab-app.db";

fn handle_of(handle: Option<String>) -> Result<String, String> {
    let h = handle.unwrap_or_else(|| DEFAULT_HANDLE.to_string());
    match h.as_str() {
        "company" | "app" => Ok(h),
        other => Err(format!("unknown database handle: {other}")),
    }
}

fn with_conn<T>(state: &State<'_, Connections>, handle: Option<String>, f: impl FnOnce(&rusqlite::Connection) -> Result<T, String>) -> Result<T, String> {
    let h = handle_of(handle)?;
    let guard = state.0.lock().map_err(|_| "database lock poisoned".to_string())?;
    let conn = guard.get(&h).ok_or_else(|| if h == "company" { "no company file is open".to_string() } else { "the app database is not open".to_string() })?;
    f(conn)
}

fn put(state: &State<'_, Connections>, handle: String, conn: rusqlite::Connection) -> Result<(), String> {
    state.0.lock().map_err(|_| "database lock poisoned".to_string())?.insert(handle, conn);
    Ok(())
}

#[tauri::command]
fn db_open(state: State<'_, Connections>, path: String, create: Option<bool>, read_only: Option<bool>, handle: Option<String>) -> Result<(), String> {
    let h = handle_of(handle)?;
    let conn = db::open(&path, create.unwrap_or(false), read_only.unwrap_or(false))?;
    put(&state, h, conn)
}

/// Open (creating if needed) the app database in the per-user app-data folder.
#[tauri::command]
fn app_db_open(app: tauri::AppHandle, state: State<'_, Connections>) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| format!("no app-data folder: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("could not create {}: {e}", dir.display()))?;
    let path = dir.join(APP_DB_FILE);
    let p = path.to_str().ok_or("app-data path is not valid UTF-8")?.to_string();
    let conn = db::open_or_create(&p)?;
    put(&state, "app".into(), conn)?;
    Ok(p)
}

#[tauri::command]
fn db_close(state: State<'_, Connections>, handle: Option<String>) -> Result<(), String> {
    let h = handle_of(handle)?;
    state.0.lock().map_err(|_| "database lock poisoned".to_string())?.remove(&h);
    Ok(())
}

#[tauri::command]
fn db_query(state: State<'_, Connections>, sql: String, params: Option<Vec<Json>>, handle: Option<String>) -> Result<Vec<Map<String, Json>>, String> {
    with_conn(&state, handle, |c| db::query(c, &sql, &params.unwrap_or_default()))
}

#[tauri::command]
fn db_run(state: State<'_, Connections>, sql: String, params: Option<Vec<Json>>, handle: Option<String>) -> Result<(), String> {
    with_conn(&state, handle, |c| db::run(c, &sql, &params.unwrap_or_default()))
}

#[tauri::command]
fn db_batch(state: State<'_, Connections>, statements: Vec<db::Statement>, handle: Option<String>) -> Result<(), String> {
    with_conn(&state, handle, |c| db::batch(c, &statements))
}

#[tauri::command]
fn db_exec(state: State<'_, Connections>, script: String, handle: Option<String>) -> Result<(), String> {
    with_conn(&state, handle, |c| db::exec(c, &script))
}

/// File types the app may write or read outside company files (exports, assignment packs, results).
const EXPORT_EXTENSIONS: &[&str] = &["llpack", "csv", "xlsx", "pdf"];
const MAX_READ_BYTES: u64 = 10 * 1024 * 1024;

fn check_extension(path: &str) -> Result<(), String> {
    let ext = std::path::Path::new(path).extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase());
    match ext {
        Some(e) if EXPORT_EXTENSIONS.contains(&e.as_str()) => Ok(()),
        _ => Err(format!("LedgerLab can only save or open {} files here.", EXPORT_EXTENSIONS.join(", "))),
    }
}

/// Write an export (the path comes from a native save dialog).
#[tauri::command]
fn write_export(path: String, contents: Vec<u8>) -> Result<(), String> {
    check_extension(&path)?;
    std::fs::write(&path, contents).map_err(|e| format!("Could not save the file: {e}"))
}

/// Read an assignment pack or results file (the path comes from a native open dialog).
#[tauri::command]
fn read_import(path: String) -> Result<String, String> {
    check_extension(&path)?;
    let meta = std::fs::metadata(&path).map_err(|e| format!("Could not open the file: {e}"))?;
    if meta.len() > MAX_READ_BYTES {
        return Err("The file is too large.".into());
    }
    std::fs::read_to_string(&path).map_err(|e| format!("Could not read the file as text: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Connections::default())
        .invoke_handler(tauri::generate_handler![db_open, app_db_open, db_close, db_query, db_run, db_batch, db_exec, write_export, read_import])
        .run(tauri::generate_context!())
        .expect("error while running LedgerLab");
}

#[cfg(test)]
mod tests {
    use super::{check_extension, handle_of};

    #[test]
    fn exports_are_limited_to_known_file_types() {
        assert!(check_extension("/tmp/results.CSV").is_ok());
        assert!(check_extension("/tmp/pack.llpack").is_ok());
        assert!(check_extension("/tmp/company.llco").is_err());
        assert!(check_extension("/etc/passwd").is_err());
        assert!(check_extension("/tmp/x.sh").is_err());
    }

    #[test]
    fn only_known_handles_are_accepted() {
        assert_eq!(handle_of(None).unwrap(), "company");
        assert_eq!(handle_of(Some("app".into())).unwrap(), "app");
        assert!(handle_of(Some("../etc".into())).is_err());
    }
}
