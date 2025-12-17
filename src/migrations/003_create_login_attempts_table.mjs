/**
 * Migration: Create login_attempts table
 * Tracks login attempts for rate limiting and security monitoring
 */

export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS login_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      success INTEGER DEFAULT 0,
      attempted_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts(email, attempted_at);
    CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip_address, attempted_at);
  `);
}

export function down(db) {
  db.exec(`
    DROP INDEX IF EXISTS idx_login_attempts_ip;
    DROP INDEX IF EXISTS idx_login_attempts_email;
    DROP TABLE IF EXISTS login_attempts;
  `);
}
