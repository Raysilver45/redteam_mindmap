-- 002_mindmap.sql : tables pour mindmaps persistants par audit

CREATE TABLE IF NOT EXISTS audit_mindmaps (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    template_name TEXT NOT NULL, -- 'AD', 'AS400', 'REDTEAM'
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(audit_id, template_name)
);

CREATE TABLE IF NOT EXISTS mindmap_techniques (
    id TEXT PRIMARY KEY,
    mindmap_id TEXT NOT NULL REFERENCES audit_mindmaps(id) ON DELETE CASCADE,
    template_id TEXT NOT NULL, -- ID original du template (ex: 'ntlm-relay')
    name TEXT NOT NULL,
    category TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    severity TEXT,
    
    -- Position dans le canvas
    position_x REAL,
    position_y REAL,
    
    -- Données JSON (commands, tools, contentBlocks, etc.)
    data TEXT NOT NULL DEFAULT '{}',
    
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mindmap_relations (
    id TEXT PRIMARY KEY,
    mindmap_id TEXT NOT NULL REFERENCES audit_mindmaps(id) ON DELETE CASCADE,
    source_technique_id TEXT NOT NULL REFERENCES mindmap_techniques(id) ON DELETE CASCADE,
    target_technique_id TEXT NOT NULL REFERENCES mindmap_techniques(id) ON DELETE CASCADE,
    label TEXT,
    animated INTEGER NOT NULL DEFAULT 0,
    style TEXT, -- JSON pour style custom (stroke, etc.)
    
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mindmap_audit ON audit_mindmaps(audit_id);
CREATE INDEX IF NOT EXISTS idx_technique_mindmap ON mindmap_techniques(mindmap_id);
CREATE INDEX IF NOT EXISTS idx_relation_mindmap ON mindmap_relations(mindmap_id);
