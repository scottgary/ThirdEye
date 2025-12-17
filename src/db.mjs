import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getStatusScore, getStatusEmoji } from './config/statusConfig.mjs';
import { hashPassword } from './auth/passwordUtils.mjs';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database path from environment or default
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'thirdeye.db');

// Ensure data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Initialize database connection
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL'); // Better performance for concurrent reads

/**
 * Run database migrations
 */
async function runMigrations() {
  // Create migrations tracking table
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      applied_at TEXT DEFAULT (datetime('now'))
    )
  `);

  // Get list of applied migrations
  const appliedMigrations = db.prepare('SELECT name FROM migrations').all();
  const appliedNames = new Set(appliedMigrations.map(m => m.name));

  // Get list of migration files
  const migrationsDir = path.join(__dirname, 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    console.log('No migrations directory found, skipping migrations');
    return;
  }

  const migrationFiles = fs.readdirSync(migrationsDir)
    .filter(file => file.endsWith('.mjs'))
    .sort();

  // Run pending migrations
  for (const file of migrationFiles) {
    if (appliedNames.has(file)) {
      continue;
    }

    console.log(`[MIGRATION] Running migration: ${file}`);
    try {
      const migrationPath = path.join(migrationsDir, file);
      const migration = await import(`file://${migrationPath}`);

      if (typeof migration.up === 'function') {
        migration.up(db);

        // Record migration as applied
        db.prepare('INSERT INTO migrations (name) VALUES (?)').run(file);
        console.log(`[MIGRATION] ✓ Applied: ${file}`);
      } else {
        console.warn(`[MIGRATION] ⚠ No 'up' function found in ${file}`);
      }
    } catch (err) {
      console.error(`[MIGRATION] ✗ Failed to apply ${file}:`, err.message);
      throw err;
    }
  }
}

/**
 * Initialize database schema
 */
function initializeSchema() {
  // Services table - main service status tracking
  const createServicesTableSQL = `
    CREATE TABLE IF NOT EXISTS services (
      app_id TEXT PRIMARY KEY,
      app_name TEXT NOT NULL,
      app_status TEXT NOT NULL,
      group_id TEXT,
      is_group INTEGER NOT NULL DEFAULT 0,
      public_page TEXT,
      last_incident TEXT,
      updated_at TEXT,
      score INTEGER DEFAULT 0,
      emoji TEXT,
      actioned INTEGER DEFAULT 0,
      page_id TEXT,
      notified_all_employees INTEGER DEFAULT 0,
      outage_message_id TEXT,
      outage_message_ts TEXT,
      rss_feed_url TEXT,
      polling_interval INTEGER DEFAULT 300000,
      max_item_age_days INTEGER DEFAULT 7,
      component_regex TEXT
    )
  `;

  // Seen items table - tracks processed RSS feed items to prevent duplicates
  const createSeenItemsTableSQL = `
    CREATE TABLE IF NOT EXISTS seen_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      third_party_id TEXT NOT NULL,
      guid TEXT NOT NULL,
      link TEXT,
      seen_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(third_party_id, guid)
    )
  `;

  // Third parties table - RSS feed sources configuration
  const createThirdPartiesTableSQL = `
    CREATE TABLE IF NOT EXISTS third_parties (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      feed_url TEXT NOT NULL,
      component_id TEXT,
      enabled INTEGER DEFAULT 1,
      last_checked TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `;

  // Outages table - tracks detected outages from RSS feeds
  const createOutagesTableSQL = `
    CREATE TABLE IF NOT EXISTS outages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      third_party_id TEXT NOT NULL,
      title TEXT,
      link TEXT,
      guid TEXT,
      published_at TEXT,
      description TEXT,
      raw TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(third_party_id, guid)
    )
  `;

  // Alert state table - persists alert monitor state to prevent false alerts on restart
  const createAlertStateTableSQL = `
    CREATE TABLE IF NOT EXISTS alert_state (
      service_id TEXT PRIMARY KEY,
      last_known_status TEXT NOT NULL,
      last_checked TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `;

  db.exec(createServicesTableSQL);
  db.exec(createSeenItemsTableSQL);
  db.exec(createThirdPartiesTableSQL);
  db.exec(createOutagesTableSQL);
  db.exec(createAlertStateTableSQL);

  // Migration: Add manual_override column if it doesn't exist
  try {
    const tableInfo = db.prepare('PRAGMA table_info(services)').all();
    const hasOverride = tableInfo.some(col => col.name === 'manual_override');
    if (!hasOverride) {
      db.prepare('ALTER TABLE services ADD COLUMN manual_override INTEGER DEFAULT 0').run();
      console.log('Added manual_override column to services table');
    }
  } catch (e) {
    console.error('Error adding manual_override column:', e);
  }

  console.log('Database schema initialized (services, seen_items, third_parties, outages)');
}

/**
 * Seed database from CSV file
 */
function seedFromCSV() {
  const csvPath = path.join(__dirname, 'services_seed.csv');

  // Check if CSV exists
  if (!fs.existsSync(csvPath)) {
    console.log('No services_seed.csv found, skipping seed');
    return;
  }

  // Check if database already has data
  const count = db.prepare('SELECT COUNT(*) as count FROM services').get();
  if (count.count > 0) {
    console.log('Database already seeded, skipping');
    return;
  }

  // Read and parse CSV
  const csvContent = fs.readFileSync(csvPath, 'utf-8');
  const lines = csvContent.trim().split('\n');

  if (lines.length <= 1) {
    console.log('CSV file is empty or only has headers, skipping seed');
    return;
  }

  // Skip header row
  const dataLines = lines.slice(1);

  const insertStmt = db.prepare(`
    INSERT INTO services (app_name, app_status, app_id, group_id, is_group, public_page, last_incident, rss_feed_url, polling_interval, max_item_age_days, component_regex)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((rows) => {
    for (const row of rows) {
      const fields = row.split(',').map(field => field.trim().replace(/\r/g, ''));
      if (fields.length >= 3) { // At minimum need app_name, app_status, app_id
        insertStmt.run(
          fields[0] || '',           // app_name
          fields[1] || 'operational', // app_status
          fields[2] || '',           // app_id
          fields[3] || null,         // group_id
          fields[4]?.toUpperCase() === 'TRUE' ? 1 : 0, // is_group
          fields[5] || null,         // public_page
          fields[6] || null,         // last_incident
          fields[7] || null,         // rss_feed_url
          fields[8] ? parseInt(fields[8]) : 300000, // polling_interval (default 5 min)
          fields[9] ? parseInt(fields[9]) : 7,      // max_item_age_days (default 7 days)
          fields[10] || null         // component_regex
        );
      }
    }
  });

  insertMany(dataLines);
  console.log(`Database seeded with ${dataLines.length} services from CSV`);
}

/**
 * Get a single service by app_id
 * @param {string} app_id - The service app_id
 * @returns {Object|null} Service object or null
 */
export function getService(app_id) {
  const stmt = db.prepare('SELECT * FROM services WHERE app_id = ?');
  return stmt.get(app_id);
}

/**
 * Get all services
 * @returns {Array} Array of all services
 */
export function getAllServices() {
  const stmt = db.prepare('SELECT * FROM services ORDER BY score DESC, app_name ASC');
  return stmt.all();
}

/**
 * Get active alerts (non-operational services that are not groups)
 * @returns {Array} Array of active alert services sorted by score
 */
export function getActiveAlerts() {
  const stmt = db.prepare(`
    SELECT * FROM services 
    WHERE app_status != 'operational' AND is_group = 0
    ORDER BY score DESC
  `);
  return stmt.all();
}

/**
 * Get service groups
 * @returns {Array} Array of service groups sorted by score
 */
export function getServiceGroups() {
  const stmt = db.prepare(`
    SELECT * FROM services 
    WHERE is_group = 1
    ORDER BY score DESC, app_name ASC
  `);
  return stmt.all();
}

/**
 * Insert or update a service
 * @param {Object} serviceData - Service data object
 */
export function upsertService(serviceData) {
  const stmt = db.prepare(`
    INSERT INTO services (
      app_id, app_name, app_status, group_id, is_group, 
      public_page, last_incident, updated_at, score, emoji, actioned, page_id, notified_all_employees
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(app_id) DO UPDATE SET
      app_name = excluded.app_name,
      app_status = excluded.app_status,
      group_id = excluded.group_id,
      is_group = excluded.is_group,
      public_page = COALESCE(excluded.public_page, services.public_page),
      last_incident = COALESCE(excluded.last_incident, services.last_incident),
      updated_at = excluded.updated_at,
      score = excluded.score,
      emoji = excluded.emoji,
      actioned = excluded.actioned,
      page_id = excluded.page_id,
      notified_all_employees = COALESCE(excluded.notified_all_employees, services.notified_all_employees)
  `);

  stmt.run(
    serviceData.id || serviceData.app_id,
    serviceData.name || serviceData.app_name,
    serviceData.status || serviceData.app_status || 'operational',
    serviceData.group_id || null,
    serviceData.group ? 1 : 0,
    serviceData.url || serviceData.public_page || null,
    serviceData.last_incident || null,
    serviceData.updated_at || new Date().toISOString(),
    serviceData.score || 0,
    serviceData.emoji || null,
    serviceData.actioned ? 1 : 0,
    serviceData.page_id || null,
    serviceData.notified_all_employees || 0
  );
}

/**
 * Update service status
 * @param {string} app_id - Service app_id
 * @param {string} status - New status
 * @param {string} last_incident - Last incident timestamp
 */
export function updateServiceStatus(app_id, status, last_incident = null) {
  const stmt = db.prepare(`
    UPDATE services 
    SET app_status = ?, last_incident = ?, updated_at = ?
    WHERE app_id = ?
  `);

  stmt.run(status, last_incident, new Date().toISOString(), app_id);
}

/**
 * Mark service as actioned
 * @param {string} app_id - Service app_id
 * @param {boolean} actioned - Whether service has been actioned
 */
export function setServiceActioned(app_id, actioned = true) {
  const stmt = db.prepare('UPDATE services SET actioned = ? WHERE app_id = ?');
  stmt.run(actioned ? 1 : 0, app_id);
}

/**
 * Mark service as notified to all employees
 * @param {string} app_id - Service app_id
 * @param {boolean} notified - Whether service was notified to all employees
 */
export function setServiceNotifiedAllEmployees(app_id, notified = true) {
  const stmt = db.prepare('UPDATE services SET notified_all_employees = ? WHERE app_id = ?');
  stmt.run(notified ? 1 : 0, app_id);
}

/**
 * Check if service was notified to all employees
 * @param {string} app_id - Service app_id
 * @returns {boolean} Whether service was notified to all employees
 */
export function getServiceNotifiedAllEmployees(app_id) {
  const service = getService(app_id);
  return service ? service.notified_all_employees === 1 : false;
}

/**
 * Set outage message ID and timestamp for threading
 * @param {string} app_id - Service app_id
 * @param {string} messageId - Slack message ID
 * @param {string} messageTs - Slack message timestamp
 */
export function setServiceOutageMessage(app_id, messageId, messageTs) {
  const stmt = db.prepare('UPDATE services SET outage_message_id = ?, outage_message_ts = ? WHERE app_id = ?');
  stmt.run(messageId, messageTs, app_id);
}

/**
 * Get outage message info for threading
 * @param {string} app_id - Service app_id
 * @returns {Object|null} Object with messageId and messageTs, or null
 */
export function getServiceOutageMessage(app_id) {
  const service = getService(app_id);
  if (!service || !service.outage_message_ts) {
    return null;
  }
  return {
    messageId: service.outage_message_id,
    messageTs: service.outage_message_ts
  };
}

/**
 * Clear outage message info (on recovery)
 * @param {string} app_id - Service app_id
 */
export function clearServiceOutageMessage(app_id) {
  const stmt = db.prepare('UPDATE services SET outage_message_id = NULL, outage_message_ts = NULL WHERE app_id = ?');
  stmt.run(app_id);
}

/**
 * Get all unique RSS feed URLs that need to be polled
 * @returns {Array} Array of unique RSS feed URLs with their polling configuration
 */
export function getUniqueRSSFeeds() {
  const stmt = db.prepare(`
    SELECT DISTINCT rss_feed_url, polling_interval, max_item_age_days
    FROM services
    WHERE rss_feed_url IS NOT NULL AND rss_feed_url != ''
    ORDER BY rss_feed_url
  `);
  return stmt.all();
}

/**
 * Get all services (parent + children) for a specific RSS feed URL
 * @param {string} rss_feed_url - The RSS feed URL
 * @returns {Array} Array of services that use this RSS feed
 */
export function getServicesForRSSFeed(rss_feed_url) {
  const stmt = db.prepare(`
    SELECT * FROM services
    WHERE rss_feed_url = ?
    ORDER BY is_group DESC, app_name ASC
  `);
  return stmt.all(rss_feed_url);
}

/**
 * Get all child components for a parent group
 * @param {string} group_id - The parent group ID
 * @returns {Array} Array of child components
 */
export function getChildComponentsForGroup(group_id) {
  const stmt = db.prepare(`
    SELECT * FROM services
    WHERE group_id = ? AND is_group = 0
    ORDER BY app_name ASC
  `);
  return stmt.all(group_id);
}

/**
 * Update service status directly (bypassing StatusPage API)
 * @param {string} app_id - Service app_id
 * @param {string} status - New status
 * @param {string} last_incident - Last incident timestamp
 */
export function updateServiceStatusDirect(app_id, status, last_incident = null) {
  const currentTime = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE services 
    SET app_status = ?, 
        last_incident = COALESCE(?, last_incident), 
        updated_at = ?,
        score = ?,
        emoji = ?
    WHERE app_id = ?
  `);

  // Use centralized status configuration
  const score = getStatusScore(status);
  const emoji = getStatusEmoji(status);

  stmt.run(status, last_incident, currentTime, score, emoji, app_id);
}

/**
 * Get services that have been updated since a specific timestamp
 * @param {string} since - ISO timestamp to check from
 * @returns {Array} Array of services updated since the timestamp
 */
export function getServicesUpdatedSince(since) {
  const stmt = db.prepare(`
    SELECT * FROM services
    WHERE updated_at > ? AND is_group = 0
    ORDER BY updated_at DESC
  `);
  return stmt.all(since);
}


/**
 * Get count of active alerts
 * @returns {number} Count of active alerts
 */
export function getActiveAlertsCount() {
  const stmt = db.prepare(`
    SELECT COUNT(*) as count FROM services 
    WHERE app_status != 'operational' AND is_group = 0
  `);
  return stmt.get().count;
}

/**
 * Get next available ID for new services
 * @returns {number} Next available numeric ID
 */
export function getNextAvailableId() {
  const stmt = db.prepare(`
    SELECT MAX(CAST(app_id AS INTEGER)) as max_id FROM services
    WHERE app_id GLOB '[0-9]*'
  `);
  const result = stmt.get();
  const maxId = result.max_id || 0;
  return maxId + 1;
}

/**
 * Update service details (for admin management)
 * @param {string} app_id - Service app_id
 * @param {Object} updates - Object containing fields to update
 */
export function updateServiceDetails(app_id, updates) {
  const allowedFields = ['app_name', 'rss_feed_url', 'public_page', 'polling_interval', 'max_item_age_days', 'component_regex'];
  const sets = [];
  const validUpdates = [];

  for (const [key, value] of Object.entries(updates)) {
    if (allowedFields.includes(key)) {
      sets.push(`${key} = ?`);
      validUpdates.push(value);
    }
  }

  if (sets.length === 0) return;

  validUpdates.push(app_id);

  const stmt = db.prepare(`UPDATE services SET ${sets.join(', ')} WHERE app_id = ?`);
  stmt.run(...validUpdates);
}

/**
 * Delete a service
 * @param {string} app_id - Service app_id to delete
 */
export function deleteService(app_id) {
  const stmt = db.prepare('DELETE FROM services WHERE app_id = ?');
  stmt.run(app_id);
}

/**
 * Add a new service group (parent)
 * @param {string} groupName - Name of the service group
 * @param {string} publicPage - Public status page URL
 * @param {string} rssFeedUrl - RSS feed URL to poll
 * @param {number} pollingInterval - Polling interval in ms (default: 300000)
 * @param {number} maxItemAgeDays - Max item age in days (default: 7)
 * @returns {string} The generated group ID
 */
export function addServiceGroup(groupName, publicPage, rssFeedUrl, pollingInterval = 300000, maxItemAgeDays = 7) {
  const groupId = getNextAvailableId().toString();
  const currentTime = new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO services (
      app_id, app_name, app_status, group_id, is_group, 
      public_page, last_incident, updated_at, score, emoji,
      rss_feed_url, polling_interval, max_item_age_days
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    groupId,
    groupName,
    'operational',
    null, // group_id is null for parent groups
    1, // is_group = true
    publicPage,
    null,
    currentTime,
    0, // operational score
    '✅', // operational emoji
    rssFeedUrl,
    pollingInterval,
    maxItemAgeDays
  );

  console.log(`[DB] Added service group: ${groupName} (ID: ${groupId})`);
  return groupId;
}

/**
 * Add a new child component to a service group
 * @param {string} componentName - Name of the child component
 * @param {string} groupId - Parent group ID
 * @param {string} publicPage - Public status page URL
 * @param {string} rssFeedUrl - RSS feed URL to poll
 * @param {number} pollingInterval - Polling interval in ms (default: 300000)
 * @param {number} maxItemAgeDays - Max item age in days (default: 7)
 * @param {string} componentRegex - Regex pattern to match RSS items (optional)
 * @returns {string} The generated component ID
 */
export function addChildComponent(componentName, groupId, publicPage, rssFeedUrl, pollingInterval = 300000, maxItemAgeDays = 7, componentRegex = null) {
  const componentId = getNextAvailableId().toString();
  const currentTime = new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO services (
      app_id, app_name, app_status, group_id, is_group, 
      public_page, last_incident, updated_at, score, emoji,
      rss_feed_url, polling_interval, max_item_age_days, component_regex
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    componentId,
    componentName,
    'operational',
    groupId,
    0, // is_group = false
    publicPage,
    null,
    currentTime,
    0, // operational score
    '✅', // operational emoji
    rssFeedUrl,
    pollingInterval,
    maxItemAgeDays,
    componentRegex
  );

  console.log(`[DB] Added child component: ${componentName} (ID: ${componentId}, Group: ${groupId})`);
  return componentId;
}

/**
 * Close database connection
 */
export function closeDatabase() {
  db.close();
}

// Initialize database on module load
initializeSchema();
await runMigrations();
seedFromCSV();
seedSuperadmin();

/**
 * Check if an RSS item has been seen
 * @param {string} third_party_id - The feed URL
 * @param {string} guid - The item GUID
 * @returns {boolean} True if seen
 */
export function isItemSeen(third_party_id, guid) {
  const stmt = db.prepare('SELECT 1 FROM seen_items WHERE third_party_id = ? AND guid = ?');
  return !!stmt.get(third_party_id, guid);
}

/**
 * Mark an RSS item as seen
 * @param {string} third_party_id - The feed URL
 * @param {string} guid - The item GUID
 * @param {string} link - The item link
 */
export function markItemSeen(third_party_id, guid, link) {
  const stmt = db.prepare('INSERT OR IGNORE INTO seen_items (third_party_id, guid, link) VALUES (?, ?, ?)');
  stmt.run(third_party_id, guid, link);
}

console.log(`Database initialized at: ${DB_PATH}`);

/**
 * Recalculate and update parent group status based on children
 * @param {string} groupId - Parent group ID
 */
export function recalculateParentGroupStatus(groupId) {
  if (!groupId) return;

  const children = getChildComponentsForGroup(groupId);
  if (children.length === 0) return;

  const statusPriority = {
    'major_outage': 4,
    'partial_outage': 3,
    'degraded_performance': 2,
    'under_maintenance': 1,
    'operational': 0
  };

  let worstStatus = 'operational';
  let worstPriority = 0;

  for (const child of children) {
    const priority = statusPriority[child.app_status] || 0;
    if (priority > worstPriority) {
      worstPriority = priority;
      worstStatus = child.app_status;
    }
  }

  // Update parent group directly (poller uses this too)
  // We don't set manual_override on the group, just the status
  // But wait, if we use updateServiceStatusDirect, it updates updated_at
  updateServiceStatusDirect(groupId, worstStatus);
  console.log(`[DB] Recalculated parent group ${groupId} status to ${worstStatus}`);
}

/**
 * Override service status manually
 * @param {string} app_id - Service app_id
 * @param {string} status - New status
 */
export function overrideServiceStatus(app_id, status) {
  const currentTime = new Date().toISOString();

  // Reuse update logic but set manual_override = 1
  const stmt = db.prepare(`
    UPDATE services 
    SET app_status = ?, 
        updated_at = ?,
        manual_override = 1,
        score = ?,
        emoji = ?
    WHERE app_id = ?
  `);

  // Use centralized status configuration
  const score = getStatusScore(status);
  const emoji = getStatusEmoji(status);

  stmt.run(status, currentTime, score, emoji, app_id);
  console.log(`[DB] Manual override set for ${app_id}: ${status}`);

  // Check if this service has a parent group and update it
  const service = getService(app_id);
  if (service && service.group_id) {
    recalculateParentGroupStatus(service.group_id);
  }
}

/**
 * Clear manual override
 * @param {string} app_id - Service app_id
 */
export function clearServiceOverride(app_id) {
  const stmt = db.prepare('UPDATE services SET manual_override = 0 WHERE app_id = ?');
  stmt.run(app_id);
  console.log(`[DB] Manual override cleared for ${app_id}`);

  // We might want to trigger a status update here (e.g. from last known valid state or rely on next poll)
  // For now, clearing override just removes the lock. The status remains until next poll updates it.
  // BUT the user might want it to revert to "Operational" if that's the feed state?
  // We can't know the feed state easily here.
  // Ideally, we should trigger a poll for this service?
  // Or just leave it.

  // However, we SHOULD update the parent group just in case the manual status was causing the group outage
  const service = getService(app_id);
  if (service && service.group_id) {
    recalculateParentGroupStatus(service.group_id);
  }
}

/**
 * Alert State Management - Persists alert monitor state to prevent false alerts on restart
 */

/**
 * Get the last known status for a service from alert state
 * @param {string} service_id - Service ID
 * @returns {string|null} - Last known status or null if not found
 */
export function getAlertState(service_id) {
  const stmt = db.prepare('SELECT last_known_status FROM alert_state WHERE service_id = ?');
  const result = stmt.get(service_id);
  return result ? result.last_known_status : null;
}

/**
 * Update or insert alert state for a service
 * @param {string} service_id - Service ID
 * @param {string} status - Current status
 */
export function setAlertState(service_id, status) {
  const stmt = db.prepare(`
    INSERT INTO alert_state (service_id, last_known_status, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(service_id)
    DO UPDATE SET
      last_known_status = excluded.last_known_status,
      updated_at = excluded.updated_at
  `);
  stmt.run(service_id, status);
}

/**
 * Get all alert states (for bulk initialization)
 * @returns {Array} - Array of {service_id, last_known_status}
 */
export function getAllAlertStates() {
  const stmt = db.prepare('SELECT service_id, last_known_status FROM alert_state');
  return stmt.all();
}

/**
 * Initialize alert state for all services (run on startup)
 * Sets alert state to current service status if not already present
 */
export function initializeAlertStates() {
  const services = getAllServices();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO alert_state (service_id, last_known_status, updated_at)
    VALUES (?, ?, datetime('now'))
  `);

  let initialized = 0;
  for (const service of services) {
    stmt.run(service.app_id, service.app_status);
    initialized++;
  }

  console.log(`[DB] Initialized alert states for ${initialized} services`);
}

// ============================================================================
// USER MANAGEMENT FUNCTIONS
// ============================================================================

/**
 * Create a new user
 * @param {Object} userData - User data { email, password_hash, role, active, force_password_change, created_by }
 * @returns {number} User ID
 */
export function createUser(userData) {
  const stmt = db.prepare(`
    INSERT INTO users (email, password_hash, role, active, force_password_change, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    userData.email,
    userData.password_hash,
    userData.role || 'viewer',
    userData.active !== undefined ? userData.active : 1,
    userData.force_password_change || 0,
    userData.created_by || null
  );

  return result.lastInsertRowid;
}

/**
 * Get user by ID
 * @param {number} id - User ID
 * @returns {Object|null} User object (without password_hash)
 */
export function getUserById(id) {
  const stmt = db.prepare(`
    SELECT id, email, password_hash, role, created_at, last_login, force_password_change, active, created_by
    FROM users WHERE id = ?
  `);
  return stmt.get(id);
}

/**
 * Get user by email
 * @param {string} email - User email
 * @returns {Object|null} User object (with password_hash for verification)
 */
export function getUserByEmail(email) {
  const stmt = db.prepare(`
    SELECT id, email, password_hash, role, created_at, last_login, force_password_change, active, created_by
    FROM users WHERE email = ?
  `);
  return stmt.get(email);
}

/**
 * Get all users (includes auth_type indicator)
 * @returns {Array} Array of user objects
 */
export function getAllUsers() {
  const stmt = db.prepare(`
    SELECT id, email, password_hash, role, created_at, last_login, force_password_change, active, created_by
    FROM users
    ORDER BY created_at DESC
  `);
  return stmt.all();
}

/**
 * Update user
 * @param {number} id - User ID
 * @param {Object} updates - Fields to update
 */
export function updateUser(id, updates) {
  const allowedFields = ['email', 'password_hash', 'role', 'active', 'force_password_change'];
  const sets = [];
  const values = [];

  for (const [key, value] of Object.entries(updates)) {
    if (allowedFields.includes(key)) {
      sets.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (sets.length === 0) return;

  values.push(id);
  const stmt = db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`);
  stmt.run(...values);
}

/**
 * Delete user
 * @param {number} id - User ID
 */
export function deleteUser(id) {
  const stmt = db.prepare('DELETE FROM users WHERE id = ?');
  stmt.run(id);
}

/**
 * Set user last login timestamp
 * @param {number} id - User ID
 */
export function setUserLastLogin(id) {
  const stmt = db.prepare('UPDATE users SET last_login = datetime(\'now\') WHERE id = ?');
  stmt.run(id);
}

// ============================================================================
// SESSION MANAGEMENT FUNCTIONS
// ============================================================================

/**
 * Create a new session
 * @param {string} token - Session token
 * @param {number} userId - User ID
 * @param {string} expiresAt - Expiration timestamp
 * @param {string} ipAddress - Client IP address
 * @param {string} userAgent - Client user agent
 */
export function createSession(token, userId, expiresAt, ipAddress, userAgent) {
  const stmt = db.prepare(`
    INSERT INTO sessions (session_token, user_id, expires_at, ip_address, user_agent)
    VALUES (?, ?, ?, ?, ?)
  `);
  stmt.run(token, userId, expiresAt, ipAddress, userAgent);
}

/**
 * Get session by token with user info
 * @param {string} token - Session token
 * @returns {Object|null} Session with user data
 */
export function getSessionByToken(token) {
  const stmt = db.prepare(`
    SELECT
      s.session_token, s.expires_at, s.created_at, s.ip_address, s.user_agent,
      u.id, u.email, u.role, u.force_password_change
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.session_token = ? AND u.active = 1
  `);

  const row = stmt.get(token);
  if (!row) return null;

  return {
    session_token: row.session_token,
    expires_at: row.expires_at,
    created_at: row.created_at,
    ip_address: row.ip_address,
    user_agent: row.user_agent,
    user: {
      id: row.id,
      email: row.email,
      role: row.role,
      force_password_change: row.force_password_change
    }
  };
}

/**
 * Update session expiration
 * @param {string} token - Session token
 * @param {string} expiresAt - New expiration timestamp
 */
export function updateSessionExpiration(token, expiresAt) {
  const stmt = db.prepare('UPDATE sessions SET expires_at = ? WHERE session_token = ?');
  stmt.run(expiresAt, token);
}

/**
 * Delete a session
 * @param {string} token - Session token
 */
export function deleteSession(token) {
  const stmt = db.prepare('DELETE FROM sessions WHERE session_token = ?');
  stmt.run(token);
}

/**
 * Delete all sessions for a user
 * @param {number} userId - User ID
 */
export function deleteUserSessions(userId) {
  const stmt = db.prepare('DELETE FROM sessions WHERE user_id = ?');
  stmt.run(userId);
}

/**
 * Clean expired sessions
 */
export function cleanExpiredSessions() {
  const stmt = db.prepare('DELETE FROM sessions WHERE expires_at < datetime(\'now\')');
  const result = stmt.run();
  if (result.changes > 0) {
    console.log(`[DB] Cleaned ${result.changes} expired sessions`);
  }
}

// ============================================================================
// LOGIN ATTEMPTS TRACKING (for rate limiting)
// ============================================================================

/**
 * Record a login attempt
 * @param {string} email - User email
 * @param {string} ipAddress - Client IP address
 * @param {boolean} success - Whether login was successful
 */
export function recordLoginAttempt(email, ipAddress, success) {
  const stmt = db.prepare(`
    INSERT INTO login_attempts (email, ip_address, success)
    VALUES (?, ?, ?)
  `);
  stmt.run(email, ipAddress, success ? 1 : 0);
}

/**
 * Get recent login attempts count
 * @param {string} email - User email
 * @param {string} ipAddress - Client IP address
 * @param {number} minutes - Time window in minutes
 * @returns {number} Count of failed attempts
 */
export function getRecentLoginAttempts(email, ipAddress, minutes) {
  const stmt = db.prepare(`
    SELECT COUNT(*) as count
    FROM login_attempts
    WHERE (email = ? OR ip_address = ?)
      AND success = 0
      AND attempted_at > datetime('now', '-' || ? || ' minutes')
  `);
  const result = stmt.get(email, ipAddress, minutes);
  return result.count;
}

/**
 * Clean old login attempts (older than 24 hours)
 */
export function cleanOldLoginAttempts() {
  const stmt = db.prepare(`
    DELETE FROM login_attempts
    WHERE attempted_at < datetime('now', '-24 hours')
  `);
  const result = stmt.run();
  if (result.changes > 0) {
    console.log(`[DB] Cleaned ${result.changes} old login attempts`);
  }
}

// ============================================================================
// SUPERADMIN SEEDING
// ============================================================================

/**
 * Seed initial superadmin account if no users exist
 */
export function seedSuperadmin() {
  const users = getAllUsers();
  if (users.length > 0) {
    console.log('[DB] Users already exist, skipping superadmin seed');
    return;
  }

  const defaultEmail = process.env.DEFAULT_SUPERADMIN_EMAIL || 'admin@thirdeye.local';
  const defaultPassword = process.env.DEFAULT_SUPERADMIN_PASSWORD || 'ThirdEye@2024!';

  const passwordHash = hashPassword(defaultPassword);

  createUser({
    email: defaultEmail,
    password_hash: passwordHash,
    role: 'superadmin',
    force_password_change: 1,
    active: 1
  });

  console.log('='.repeat(70));
  console.log('🔐 SUPERADMIN ACCOUNT CREATED');
  console.log('='.repeat(70));
  console.log(`Email:    ${defaultEmail}`);
  console.log(`Password: ${defaultPassword}`);
  console.log('');
  console.log('⚠️  IMPORTANT: Change this password immediately after first login!');
  console.log('='.repeat(70));
}
