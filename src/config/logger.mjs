/**
 * Centralized logging module for ThirdEye
 * Provides structured logging with different levels and context
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Log levels
export const LogLevel = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
  CRITICAL: 4
};

// Current log level from environment or default to INFO
const CURRENT_LOG_LEVEL = process.env.LOG_LEVEL
  ? LogLevel[process.env.LOG_LEVEL.toUpperCase()]
  : LogLevel.INFO;

// Log file path
const LOG_DIR = process.env.LOG_DIR || path.join(__dirname, '..', '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'thirdeye.log');

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

// Log rotation: If log file is > 10MB, rotate it
function rotateLogIfNeeded() {
  try {
    if (fs.existsSync(LOG_FILE)) {
      const stats = fs.statSync(LOG_FILE);
      const fileSizeInMB = stats.size / (1024 * 1024);

      if (fileSizeInMB > 10) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const rotatedFile = path.join(LOG_DIR, `thirdeye-${timestamp}.log`);
        fs.renameSync(LOG_FILE, rotatedFile);
        console.log(`[LOGGER] Rotated log file to ${rotatedFile}`);
      }
    }
  } catch (error) {
    console.error('[LOGGER] Error rotating log file:', error);
  }
}

/**
 * Write log entry to file
 * @param {string} level - Log level
 * @param {string} category - Log category (e.g., 'RSS_POLLER', 'ALERT_MONITOR')
 * @param {string} message - Log message
 * @param {Object} metadata - Additional metadata
 */
function writeToFile(level, category, message, metadata = {}) {
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    level,
    category,
    message,
    ...metadata
  };

  const logLine = JSON.stringify(logEntry) + '\n';

  try {
    rotateLogIfNeeded();
    fs.appendFileSync(LOG_FILE, logLine);
  } catch (error) {
    console.error('[LOGGER] Failed to write to log file:', error);
  }
}

/**
 * Format console output with color
 * @param {string} level - Log level
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @returns {string} - Formatted message
 */
function formatConsoleOutput(level, category, message) {
  const colors = {
    DEBUG: '\x1b[36m',    // Cyan
    INFO: '\x1b[32m',     // Green
    WARN: '\x1b[33m',     // Yellow
    ERROR: '\x1b[31m',    // Red
    CRITICAL: '\x1b[35m'  // Magenta
  };
  const reset = '\x1b[0m';
  const color = colors[level] || reset;

  const timestamp = new Date().toISOString();
  return `${color}[${timestamp}] [${level}] [${category}]${reset} ${message}`;
}

/**
 * Core logging function
 * @param {number} level - Log level number
 * @param {string} levelName - Log level name
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @param {Object} metadata - Additional metadata
 */
function log(level, levelName, category, message, metadata = {}) {
  // Check if we should log based on current log level
  if (level < CURRENT_LOG_LEVEL) {
    return;
  }

  // Console output
  const consoleMessage = formatConsoleOutput(levelName, category, message);

  if (level >= LogLevel.ERROR) {
    console.error(consoleMessage);
  } else if (level >= LogLevel.WARN) {
    console.warn(consoleMessage);
  } else {
    console.log(consoleMessage);
  }

  // If metadata is provided, log it as well
  if (Object.keys(metadata).length > 0) {
    console.log('  Metadata:', JSON.stringify(metadata, null, 2));
  }

  // Write to file
  writeToFile(levelName, category, message, metadata);
}

/**
 * Create a logger instance for a specific category
 * @param {string} category - Category name (e.g., 'RSS_POLLER', 'ALERT_MONITOR')
 * @returns {Object} - Logger instance with debug, info, warn, error, critical methods
 */
export function createLogger(category) {
  return {
    debug: (message, metadata) => log(LogLevel.DEBUG, 'DEBUG', category, message, metadata),
    info: (message, metadata) => log(LogLevel.INFO, 'INFO', category, message, metadata),
    warn: (message, metadata) => log(LogLevel.WARN, 'WARN', category, message, metadata),
    error: (message, metadata) => log(LogLevel.ERROR, 'ERROR', category, message, metadata),
    critical: (message, metadata) => log(LogLevel.CRITICAL, 'CRITICAL', category, message, metadata),

    // Specialized logging methods
    statusChange: (serviceName, oldStatus, newStatus, metadata = {}) => {
      log(LogLevel.INFO, 'INFO', category, `Status change: ${serviceName} (${oldStatus} → ${newStatus})`, {
        service: serviceName,
        oldStatus,
        newStatus,
        ...metadata
      });
    },

    rssItem: (feedUrl, itemTitle, status, matched, metadata = {}) => {
      log(LogLevel.DEBUG, 'DEBUG', category, `RSS item processed: ${itemTitle}`, {
        feedUrl,
        itemTitle,
        detectedStatus: status,
        matchedComponents: matched,
        ...metadata
      });
    },

    alertTriggered: (serviceName, status, channel, metadata = {}) => {
      log(LogLevel.WARN, 'WARN', category, `Alert triggered: ${serviceName} - ${status}`, {
        service: serviceName,
        status,
        channel,
        ...metadata
      });
    }
  };
}

// Export a default logger for general use
export const logger = createLogger('GENERAL');

/**
 * Query log file for specific patterns (useful for debugging)
 * @param {Object} filters - Filters to apply {level, category, since}
 * @param {number} limit - Max number of results
 * @returns {Array} - Array of log entries
 */
export function queryLogs(filters = {}, limit = 100) {
  try {
    if (!fs.existsSync(LOG_FILE)) {
      return [];
    }

    const content = fs.readFileSync(LOG_FILE, 'utf-8');
    const lines = content.trim().split('\n');

    let results = lines
      .map(line => {
        try {
          return JSON.parse(line);
        } catch (e) {
          return null;
        }
      })
      .filter(entry => entry !== null);

    // Apply filters
    if (filters.level) {
      results = results.filter(entry => entry.level === filters.level);
    }
    if (filters.category) {
      results = results.filter(entry => entry.category === filters.category);
    }
    if (filters.since) {
      const sinceDate = new Date(filters.since);
      results = results.filter(entry => new Date(entry.timestamp) >= sinceDate);
    }

    // Return most recent first, limited
    return results.reverse().slice(0, limit);
  } catch (error) {
    console.error('[LOGGER] Error querying logs:', error);
    return [];
  }
}
