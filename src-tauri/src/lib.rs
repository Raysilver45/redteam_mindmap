use tauri::Manager;

/// Commande de test : retourne "pong"
#[tauri::command]
fn ping() -> String {
    "pong".to_string()
}

/// Retourne (et crée) le dossier de données de l'app :
/// - Linux : ~/.local/share/com.redteam.mindmap
/// - macOS : ~/Library/Application Support/com.redteam.mindmap
/// - Windows : %APPDATA%/com.redteam.mindmap
#[tauri::command]
fn get_data_dir(app: tauri::AppHandle) -> Result<String, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![ping, get_data_dir])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}