mod commands;
mod db;

use db::DbState;
use tauri::Manager;

#[tauri::command]
fn ping() -> String {
    "pong".to_string()
}

#[tauri::command]
fn get_data_dir(app: tauri::AppHandle) -> Result<String, String> {
    let path = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Initialisation SQLite au démarrage
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("dossier de données indisponible");
            let db_path = data_dir.join("redteam.db");
            let conn = db::init_db(&db_path).expect("échec d'initialisation SQLite");
            app.manage(DbState(std::sync::Mutex::new(conn)));
            println!("[db] SQLite ouvert : {}", db_path.display());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ping,
            get_data_dir,
            commands::audits::list_audits,
            commands::audits::get_audit,
            commands::audits::create_audit,
            commands::audits::delete_audit,
	    commands::mindmap::get_mindmap,
    	    commands::mindmap::get_mindmap_techniques,
    	    commands::mindmap::get_mindmap_relations,
    	    commands::mindmap::init_mindmap,
    	    commands::mindmap::update_technique_position,
            commands::mindmap::update_technique_positions,
    	    commands::mindmap::update_technique_status,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
