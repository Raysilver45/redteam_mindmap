use rusqlite::{params, Row};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

use crate::db::DbState;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Audit {
    pub id: String,
    pub name: String,
    pub client: Option<String>,
    pub description: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct NewAudit {
    pub name: String,
    pub client: Option<String>,
    pub description: Option<String>,
}

fn row_to_audit(row: &Row) -> rusqlite::Result<Audit> {
    Ok(Audit {
        id: row.get(0)?,
        name: row.get(1)?,
        client: row.get(2)?,
        description: row.get(3)?,
        start_date: row.get(4)?,
        end_date: row.get(5)?,
        status: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

const SELECT_ALL: &str = "SELECT id, name, client, description, start_date, end_date,
                          status, created_at, updated_at FROM audits";

#[tauri::command]
pub fn list_audits(state: State<DbState>) -> Result<Vec<Audit>, String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = db
        .prepare(&format!("{SELECT_ALL} ORDER BY created_at DESC"))
        .map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], row_to_audit).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_audit(state: State<DbState>, id: String) -> Result<Option<Audit>, String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = db
        .prepare(&format!("{SELECT_ALL} WHERE id = ?1"))
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query_map(params![id], row_to_audit).map_err(|e| e.to_string())?;
    match rows.next() {
        Some(r) => Ok(Some(r.map_err(|e| e.to_string())?)),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn create_audit(state: State<DbState>, payload: NewAudit) -> Result<Audit, String> {
    let name = payload.name.trim().to_string();
    if name.is_empty() {
        return Err("Le nom de l'audit est obligatoire".into());
    }

    let db = state.0.lock().map_err(|e| e.to_string())?;
    let id = Uuid::new_v4().to_string();

    db.execute(
        "INSERT INTO audits (id, name, client, description) VALUES (?1, ?2, ?3, ?4)",
        params![id, name, payload.client, payload.description],
    )
    .map_err(|e| e.to_string())?;

    drop(db); // libère le lock avant relecture
    get_audit(state, id).map(|a| a.expect("audit créé introuvable"))
}

#[tauri::command]
pub fn delete_audit(state: State<DbState>, id: String) -> Result<(), String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    db.execute("DELETE FROM audits WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}