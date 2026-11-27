//! LedgerLab desktop core: Tauri commands over a single SQLite connection.

pub mod db;

use serde_json::{Map, Value as Json};
use std::sync::Mutex;
use tauri::State;

/// The open company file (at most one per window).
#[derive(Default)]
pub struct OpenFile(Mutex<Option<rusqlite::Connection>>);

fn with_conn<T>(state: &State<'_, OpenFile>, f: impl FnOnce(&rusqlite::Connection) -> Result<T, String>) -> Result<T, String> {
    let guard = state.0.lock().map_err(|_| "database lock poisoned".to_string())?;
    let conn = guard.as_ref().ok_or("no company file is open")?;
    f(conn)
}

#[tauri::command]
fn db_open(state: State<'_, OpenFile>, path: String, create: Option<bool>, read_only: Option<bool>) -> Result<(), String> {
    let conn = db::open(&path, create.unwrap_or(false), read_only.unwrap_or(false))?;
    *state.0.lock().map_err(|_| "database lock poisoned".to_string())? = Some(conn);
    Ok(())
}

#[tauri::command]
fn db_close(state: State<'_, OpenFile>) -> Result<(), String> {
    state.0.lock().map_err(|_| "database lock poisoned".to_string())?.take();
    Ok(())
}

#[tauri::command]
fn db_query(state: State<'_, OpenFile>, sql: String, params: Option<Vec<Json>>) -> Result<Vec<Map<String, Json>>, String> {
    with_conn(&state, |c| db::query(c, &sql, &params.unwrap_or_default()))
}

#[tauri::command]
fn db_run(state: State<'_, OpenFile>, sql: String, params: Option<Vec<Json>>) -> Result<(), String> {
    with_conn(&state, |c| db::run(c, &sql, &params.unwrap_or_default()))
}

#[tauri::command]
fn db_batch(state: State<'_, OpenFile>, statements: Vec<db::Statement>) -> Result<(), String> {
    with_conn(&state, |c| db::batch(c, &statements))
}

#[tauri::command]
fn db_exec(state: State<'_, OpenFile>, script: String) -> Result<(), String> {
    with_conn(&state, |c| db::exec(c, &script))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(OpenFile::default())
        .invoke_handler(tauri::generate_handler![db_open, db_close, db_query, db_run, db_batch, db_exec])
        .run(tauri::generate_context!())
        .expect("error while running LedgerLab");
}
