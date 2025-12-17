/**
 * Rate Limiting Middleware
 * Prevents brute force attacks on login endpoints
 */

import * as db from '../db.mjs';
import { logger } from '../config/logger.mjs';

/**
 * Rate limit login attempts
 * Blocks after 5 failed attempts in 15 minutes per email/IP
 */
export function rateLimitLogin(req, res, next) {
  const { email } = req.body;
  const ipAddress = req.ip || req.connection.remoteAddress;

  if (!email) {
    return next();
  }

  try {
    const recentAttempts = db.getRecentLoginAttempts(email, ipAddress, 15);

    if (recentAttempts >= 5) {
      logger.warn('Login rate limit exceeded', {
        email,
        ipAddress,
        attempts: recentAttempts
      });

      return res.status(429).json({
        error: 'Too many login attempts',
        message: 'Please try again in 15 minutes',
        retryAfter: 900 // 15 minutes in seconds
      });
    }

    next();
  } catch (err) {
    logger.error('Rate limit check failed', { error: err.message });
    // Continue even if rate limit check fails (fail open)
    next();
  }
}

/**
 * Clean old login attempts (run periodically)
 * Removes attempts older than 24 hours
 */
export function cleanOldLoginAttempts() {
  try {
    db.cleanOldLoginAttempts();
    logger.debug('Cleaned old login attempts');
  } catch (err) {
    logger.error('Failed to clean old login attempts', { error: err.message });
  }
}
