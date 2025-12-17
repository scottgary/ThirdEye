import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, '..', 'data', 'thirdeye.db');

const db = new Database(DB_PATH);

console.log('Resetting service status to operational...');

// Set all services to operational
// Set last_incident to NOW to ensure any existing RSS feed items (which are older than NOW) strictly are skipped.
const stmt = db.prepare(`
    UPDATE services 
    SET app_status = 'operational', 
        updated_at = ?, 
        last_incident = ?
`);

const now = new Date().toISOString();
stmt.run(now, now);

// Also reset emojis and scores
db.prepare(`
    UPDATE services 
    SET score = 0, 
        emoji = '✅'
`).run();

// Clear seen_items to allow re-processing of feeds with the new correct order
db.prepare('DELETE FROM seen_items').run();
console.log('Cleared seen_items table.');

console.log(`Updated all services. Timestamp used: ${now}`);
db.close();
console.log('Database reset complete.');
