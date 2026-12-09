use rusqlite::Connection;
use std::path::Path;
use std::sync::Mutex;

/// État Tauri partagé : la connexion SQLite
pub struct DbState(pub Mutex<Connection>);

const MIGRATIONS: &[(&str, &str)] = &[
    ("001_initial", include_str!("../../migrations/001_initial.sql")),
    ("002_mindmap", include_str!("../../migrations/002_mindmap.sql")),
];


pub fn init_db(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    // Perf + intégrité
    conn.pragma_update(None, "journal_mode", "WAL")
        .map_err(|e| e.to_string())?;
    conn.pragma_update(None, "foreign_keys", "ON")
        .map_err(|e| e.to_string())?;

    // Table de suivi des migrations
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS _migrations (
            id TEXT PRIMARY KEY,
            applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );",
    )
    .map_err(|e| e.to_string())?;

    for (name, sql) in MIGRATIONS {
        let applied: bool = conn
            .query_row(
                "SELECT 1 FROM _migrations WHERE id = ?1",
                [name],
                |_| Ok(true),
            )
            .unwrap_or(false);

        if applied {
            continue;
        }

        conn.execute_batch(sql)
            .map_err(|e| format!("Migration {name} échouée : {e}"))?;
        conn.execute("INSERT INTO _migrations (id) VALUES (?1)", [name])
            .map_err(|e| e.to_string())?;
        println!("[db] migration appliquée : {name}");
    }

    Ok(conn)
}

