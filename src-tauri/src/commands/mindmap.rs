use rusqlite::{params, Row};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

use crate::db::DbState;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Mindmap {
    pub id: String,
    pub audit_id: String,
    pub template_name: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Technique {
    pub id: String,
    pub mindmap_id: String,
    pub template_id: String,
    pub name: String,
    pub category: Option<String>,
    pub description: Option<String>,
    pub status: String,
    pub severity: Option<String>,
    pub position_x: Option<f64>,
    pub position_y: Option<f64>,
    pub data: String, // JSON
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Relation {
    pub id: String,
    pub mindmap_id: String,
    pub source_technique_id: String,
    pub target_technique_id: String,
    pub label: Option<String>,
    pub animated: bool,
    pub style: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct InitMindmapRequest {
    pub audit_id: String,
    pub template_name: String,
    pub techniques: Vec<TechniquePayload>,
    pub relations: Vec<RelationPayload>,
}

#[derive(Debug, Deserialize)]
pub struct TechniquePayload {
    pub template_id: String,
    pub name: String,
    pub category: Option<String>,
    pub description: Option<String>,
    pub status: String,
    pub severity: Option<String>,
    pub position_x: f64,
    pub position_y: f64,
    pub data: String,
}

#[derive(Debug, Deserialize)]
pub struct RelationPayload {
    pub source_template_id: String,
    pub target_template_id: String,
    pub label: Option<String>,
    pub animated: bool,
    pub style: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTechniquePosition {
    pub technique_id: String,
    pub position_x: f64,
    pub position_y: f64,
}

#[derive(Debug, Deserialize)]
pub struct PositionUpdate {
    pub technique_id: String,
    pub position_x: f64,
    pub position_y: f64,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTechniqueStatus {
    pub technique_id: String,
    pub status: String,
}

fn row_to_mindmap(row: &Row) -> rusqlite::Result<Mindmap> {
    Ok(Mindmap {
        id: row.get(0)?,
        audit_id: row.get(1)?,
        template_name: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
    })
}

fn row_to_technique(row: &Row) -> rusqlite::Result<Technique> {
    Ok(Technique {
        id: row.get(0)?,
        mindmap_id: row.get(1)?,
        template_id: row.get(2)?,
        name: row.get(3)?,
        category: row.get(4)?,
        description: row.get(5)?,
        status: row.get(6)?,
        severity: row.get(7)?,
        position_x: row.get(8)?,
        position_y: row.get(9)?,
        data: row.get(10)?,
    })
}

fn row_to_relation(row: &Row) -> rusqlite::Result<Relation> {
    Ok(Relation {
        id: row.get(0)?,
        mindmap_id: row.get(1)?,
        source_technique_id: row.get(2)?,
        target_technique_id: row.get(3)?,
        label: row.get(4)?,
        animated: row.get::<_, i32>(5)? != 0,
        style: row.get(6)?,
    })
}

/// Vérifie si un mindmap existe déjà pour cet audit + template
#[tauri::command]
pub fn get_mindmap(
    state: State<DbState>,
    audit_id: String,
    template_name: String,
) -> Result<Option<Mindmap>, String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = db
        .prepare("SELECT id, audit_id, template_name, created_at, updated_at FROM audit_mindmaps WHERE audit_id = ?1 AND template_name = ?2")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt
        .query_map(params![audit_id, template_name], row_to_mindmap)
        .map_err(|e| e.to_string())?;
    match rows.next() {
        Some(r) => Ok(Some(r.map_err(|e| e.to_string())?)),
        None => Ok(None),
    }
}

/// Récupère toutes les techniques d'un mindmap
#[tauri::command]
pub fn get_mindmap_techniques(
    state: State<DbState>,
    mindmap_id: String,
) -> Result<Vec<Technique>, String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = db
        .prepare("SELECT id, mindmap_id, template_id, name, category, description, status, severity, position_x, position_y, data FROM mindmap_techniques WHERE mindmap_id = ?1")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![mindmap_id], row_to_technique)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Récupère toutes les relations d'un mindmap
#[tauri::command]
pub fn get_mindmap_relations(
    state: State<DbState>,
    mindmap_id: String,
) -> Result<Vec<Relation>, String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = db
        .prepare("SELECT id, mindmap_id, source_technique_id, target_technique_id, label, animated, style FROM mindmap_relations WHERE mindmap_id = ?1")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![mindmap_id], row_to_relation)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Initialise un mindmap pour un audit (clone le template)
#[tauri::command]
pub fn init_mindmap(state: State<DbState>, req: InitMindmapRequest) -> Result<Mindmap, String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;

    // Vérifie si déjà existant
    let existing: Option<String> = db
        .query_row(
            "SELECT id FROM audit_mindmaps WHERE audit_id = ?1 AND template_name = ?2",
            params![req.audit_id, req.template_name],
            |row| row.get(0),
        )
        .ok();

    if let Some(id) = existing {
        return db
            .query_row(
                "SELECT id, audit_id, template_name, created_at, updated_at FROM audit_mindmaps WHERE id = ?1",
                params![id],
                row_to_mindmap,
            )
            .map_err(|e| e.to_string());
    }

    // Crée le mindmap
    let mindmap_id = Uuid::new_v4().to_string();
    db.execute(
        "INSERT INTO audit_mindmaps (id, audit_id, template_name) VALUES (?1, ?2, ?3)",
        params![mindmap_id, req.audit_id, req.template_name],
    )
    .map_err(|e| e.to_string())?;

    // Map template_id -> db_id pour les relations
    let mut id_map = std::collections::HashMap::new();

    // Insère les techniques
    for tech in &req.techniques {
        let tech_id = Uuid::new_v4().to_string();
        db.execute(
            "INSERT INTO mindmap_techniques (id, mindmap_id, template_id, name, category, description, status, severity, position_x, position_y, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                tech_id,
                mindmap_id,
                tech.template_id,
                tech.name,
                tech.category,
                tech.description,
                tech.status,
                tech.severity,
                tech.position_x,
                tech.position_y,
                tech.data,
            ],
        )
        .map_err(|e| e.to_string())?;
        id_map.insert(tech.template_id.clone(), tech_id);
    }

    // Insère les relations
    for rel in &req.relations {
        let source_id = id_map.get(&rel.source_template_id);
        let target_id = id_map.get(&rel.target_template_id);
        if let (Some(src), Some(tgt)) = (source_id, target_id) {
            let rel_id = Uuid::new_v4().to_string();
            db.execute(
                "INSERT INTO mindmap_relations (id, mindmap_id, source_technique_id, target_technique_id, label, animated, style) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    rel_id,
                    mindmap_id,
                    src,
                    tgt,
                    rel.label,
                    rel.animated as i32,
                    rel.style,
                ],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    db.query_row(
        "SELECT id, audit_id, template_name, created_at, updated_at FROM audit_mindmaps WHERE id = ?1",
        params![mindmap_id],
        row_to_mindmap,
    )
    .map_err(|e| e.to_string())
}

/// Met à jour la position d'une technique
#[tauri::command]
pub fn update_technique_position(
    state: State<DbState>,
    req: UpdateTechniquePosition,
) -> Result<(), String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    db.execute(
        "UPDATE mindmap_techniques SET position_x = ?1, position_y = ?2, updated_at = CURRENT_TIMESTAMP WHERE id = ?3",
        params![req.position_x, req.position_y, req.technique_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Sauvegarde batchée des positions : une seule transaction SQLite par rafale
#[tauri::command]
pub fn update_technique_positions(
    state: State<DbState>,
    req: Vec<PositionUpdate>,
) -> Result<(), String> {
    if req.is_empty() {
        return Ok(());
    }
    let mut db = state.0.lock().map_err(|e| e.to_string())?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare(
                "UPDATE mindmap_techniques
                 SET position_x = ?1, position_y = ?2, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?3",
            )
            .map_err(|e| e.to_string())?;
        for p in &req {
            stmt.execute(params![p.position_x, p.position_y, p.technique_id])
                .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

/// Met à jour le statut d'une technique
#[tauri::command]
pub fn update_technique_status(
    state: State<DbState>,
    req: UpdateTechniqueStatus,
) -> Result<(), String> {
    let db = state.0.lock().map_err(|e| e.to_string())?;
    db.execute(
        "UPDATE mindmap_techniques SET status = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2",
        params![req.status, req.technique_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
