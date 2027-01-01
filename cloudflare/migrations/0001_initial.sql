PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS leads (
 id TEXT PRIMARY KEY, business TEXT NOT NULL, contact TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
 program TEXT NOT NULL DEFAULT '', description TEXT NOT NULL, request TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'New' CHECK(status IN ('New','Contacted','Discovery booked','Proposal sent','Active client','On hold','Closed')),
 owner TEXT NOT NULL DEFAULT 'Unassigned' CHECK(owner IN ('Unassigned','Aydelore Abaquita','Jayson Alcayde')),
 notes TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'Website',
 consent INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tasks (
 id TEXT PRIMARY KEY, lead_id TEXT REFERENCES leads(id) ON DELETE CASCADE,
 title TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('Deliverable','Reminder','Follow-up','Discovery call','Test run')),
 due_date TEXT NOT NULL, owner TEXT NOT NULL CHECK(owner IN ('Aydelore Abaquita','Jayson Alcayde')),
 status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open','In progress','Done')), notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS leads_status ON leads(status,created_at);
CREATE INDEX IF NOT EXISTS tasks_due ON tasks(status,due_date);
CREATE INDEX IF NOT EXISTS tasks_lead ON tasks(lead_id);
