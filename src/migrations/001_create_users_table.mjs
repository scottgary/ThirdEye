/**
 * Migration: Create users table
 * Adds support for local authentication with role-based access control
 */

export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'viewer' CHECK(role IN ('viewer', 'editor', 'admin', 'superadmin')),
      created_at TEXT DEFAULT (datetime('now')),
      last_login TEXT,
      force_password_change INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_by INTEGER,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_active ON users(active);
  `);
}

export function down(db) {
  db.exec(`
    DROP INDEX IF EXISTS idx_users_active;
    DROP INDEX IF EXISTS idx_users_role;
    DROP INDEX IF EXISTS idx_users_email;
    DROP TABLE IF EXISTS users;
  `);
}
