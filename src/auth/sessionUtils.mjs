/**
 * Session Token Management
 * Handles creation, validation, and destruction of session tokens
 */

import crypto from 'crypto';
import * as db from '../db.mjs';

/**
 * Generate a cryptographically secure session token
 * @returns {string} 64-character hex string
 */
export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Create a new session for a user
 * @param {number} userId - User ID
 * @param {string} ipAddress - Client IP address
 * @param {string} userAgent - Client user agent
 * @returns {Object} { token, expiresAt }
 */
export function createSession(userId, ipAddress, userAgent) {
  const token = generateSessionToken();
  const expirationHours = parseInt(process.env.SESSION_EXPIRATION_HOURS) || 24;
  const expiresAt = new Date(Date.now() + expirationHours * 60 * 60 * 1000).toISOString();

  db.createSession(token, userId, expiresAt, ipAddress, userAgent);

  return { token, expiresAt };
}

/**
 * Validate a session token and return the associated user
 * @param {string} token - Session token
 * @returns {Object|null} User object or null if invalid/expired
 */
export function validateSessionToken(token) {
  if (!token) return null;

  const session = db.getSessionByToken(token);
  if (!session) return null;

  const now = new Date();
  const expiresAt = new Date(session.expires_at);

  // Check if session has expired
  if (now > expiresAt) {
    db.deleteSession(token);
    return null;
  }

  // Extend session expiration (rolling window)
  const expirationHours = parseInt(process.env.SESSION_EXPIRATION_HOURS) || 24;
  const newExpiresAt = new Date(Date.now() + expirationHours * 60 * 60 * 1000).toISOString();
  db.updateSessionExpiration(token, newExpiresAt);

  // Return user data from the session
  return session.user;
}

/**
 * Destroy a session token
 * @param {string} token - Session token to destroy
 */
export function destroySession(token) {
  if (token) {
    db.deleteSession(token);
  }
}

/**
 * Destroy all sessions for a user (useful when changing password)
 * @param {number} userId - User ID
 */
export function destroyUserSessions(userId) {
  db.deleteUserSessions(userId);
}

/**
 * Clean up expired sessions (should be run periodically)
 */
export function cleanExpiredSessions() {
  db.cleanExpiredSessions();
}
