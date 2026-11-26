-- 001_initial.sql : schéma initial RedTeam Mindmap

CREATE TABLE IF NOT EXISTS audits (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    client TEXT,
    description TEXT,
    start_date TEXT,
    end_date TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS techniques (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    description TEXT,
    prerequisites TEXT,          -- JSON array
    commands TEXT,               -- JSON array
    remediation TEXT,            -- JSON array
    refs TEXT,                   -- JSON array ("references" est quasi réservé, on utilise refs)
    notes TEXT,
    position_x REAL,
    position_y REAL,
    tested_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS technique_relations (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
    target_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
    label TEXT,
    animated INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hosts (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    ip_address TEXT NOT NULL,
    hostname TEXT,
    os TEXT,
    os_version TEXT,
    mac_address TEXT,
    scan_source TEXT,
    scan_data TEXT,              -- JSON brut de l'import
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    host_id TEXT NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
    port INTEGER NOT NULL,
    protocol TEXT NOT NULL,
    service_name TEXT,
    product TEXT,
    version TEXT,
    extra_info TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    display_name TEXT,
    email TEXT,
    sam_account_name TEXT,
    user_principal_name TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    admin_count INTEGER,
    last_logon TEXT,
    password_last_set TEXT,
    scan_source TEXT,
    scan_data TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sam_account_name TEXT,
    description TEXT,
    admin_count INTEGER,
    scan_source TEXT,
    scan_data TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS relations (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL,
    source_type TEXT NOT NULL,   -- user | group | host
    target_id TEXT NOT NULL,
    target_type TEXT NOT NULL,
    relation_type TEXT NOT NULL, -- MemberOf | AdminTo | HasSession | ...
    scan_source TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vulnerabilities (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
    technique_id TEXT REFERENCES techniques(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    severity TEXT NOT NULL,
    cvss_score REAL,
    executive_summary TEXT,
    technical_description TEXT,
    exploitation_steps TEXT,     -- JSON array
    affected_assets TEXT,        -- JSON array
    recommendations TEXT,        -- JSON array
    refs TEXT,                   -- JSON array
    evidence_files TEXT,         -- JSON array (chemins)
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cves (
    id TEXT PRIMARY KEY,
    cve_id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT,
    published_date TEXT,
    modified_date TEXT,
    severity TEXT,
    cvss_score REAL,
    affected_products TEXT,      -- JSON array
    refs TEXT,                   -- JSON array
    source TEXT,
    fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS veille_sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    type TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_fetch TEXT
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,         -- JSON
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Index utiles dès maintenant
CREATE INDEX IF NOT EXISTS idx_techniques_audit ON techniques(audit_id);
CREATE INDEX IF NOT EXISTS idx_hosts_audit ON hosts(audit_id);
CREATE INDEX IF NOT EXISTS idx_users_audit ON users(audit_id);
CREATE INDEX IF NOT EXISTS idx_vulns_audit ON vulnerabilities(audit_id);
CREATE INDEX IF NOT EXISTS idx_relations_audit ON relations(audit_id);