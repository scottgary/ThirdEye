/**
 * Authentication Routes
 * Handles login, logout, password management
 */

import express from 'express';
import * as db from '../db.mjs';
import { hashPassword, verifyPassword, validatePassword } from '../auth/passwordUtils.mjs';
import { createSession, destroySession, destroyUserSessions } from '../auth/sessionUtils.mjs';
import { authenticateUser } from '../middleware/auth.mjs';
import { rateLimitLogin } from '../middleware/rateLimit.mjs';
import { logger } from '../config/logger.mjs';

const router = express.Router();

/**
 * POST /api/auth/login
 * Authenticate user with email and password
 */
router.post('/login', rateLimitLogin, (req, res) => {
  const { email, password } = req.body;
  const ipAddress = req.ip || 'unknown';

  if (!email || !password) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Email and password are required'
    });
  }

  try {
    const user = db.getUserByEmail(email);

    if (!user || !verifyPassword(password, user.password_hash)) {
      db.recordLoginAttempt(email, ipAddress, false);
      logger.warn('Failed login attempt', { email, ipAddress });

      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid email or password'
      });
    }

    if (!user.active) {
      logger.warn('Login attempt for inactive account', { email, ipAddress });
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Account is disabled'
      });
    }

    // Successful login
    db.recordLoginAttempt(email, ipAddress, true);
    db.setUserLastLogin(user.id);

    const { token, expiresAt } = createSession(
      user.id,
      ipAddress,
      req.headers['user-agent'] || 'Unknown'
    );

    logger.info('User logged in', {
      userId: user.id,
      email: user.email,
      ipAddress
    });

    res.json({
      token,
      expiresAt,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        force_password_change: user.force_password_change === 1
      }
    });
  } catch (err) {
    logger.error('Login error', { error: err.message, email });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An error occurred during login'
    });
  }
});

/**
 * POST /api/auth/logout
 * Destroy current session
 */
router.post('/logout', authenticateUser, (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      destroySession(token);
    }

    logger.info('User logged out', {
      userId: req.user.id,
      email: req.user.email
    });

    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    logger.error('Logout error', { error: err.message });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An error occurred during logout'
    });
  }
});

/**
 * GET /api/auth/me
 * Get current user info
 */
router.get('/me', authenticateUser, (req, res) => {
  try {
    res.json({
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
      authType: req.user.authType,
      force_password_change: req.user.force_password_change === 1
    });
  } catch (err) {
    logger.error('Get user info error', { error: err.message });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An error occurred fetching user info'
    });
  }
});

/**
 * POST /api/auth/change-password
 * Change user password
 */
router.post('/change-password', authenticateUser, (req, res) => {
  const { oldPassword, newPassword } = req.body;
  const userId = req.user.id;

  if (!newPassword) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'New password is required'
    });
  }

  try {
    const user = db.getUserById(userId);

    if (!user) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'User not found'
      });
    }

    // Verify old password (unless forced change)
    if (!user.force_password_change && !verifyPassword(oldPassword, user.password_hash)) {
      logger.warn('Failed password change attempt - incorrect old password', {
        userId,
        email: user.email
      });
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Current password is incorrect'
      });
    }

    // Validate new password
    const validation = validatePassword(newPassword);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Bad Request',
        message: validation.message
      });
    }

    // Don't allow same password
    if (oldPassword && verifyPassword(newPassword, user.password_hash)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'New password must be different from current password'
      });
    }

    // Update password
    const newHash = hashPassword(newPassword);
    db.updateUser(userId, {
      password_hash: newHash,
      force_password_change: 0
    });

    // Invalidate all other sessions for security
    destroyUserSessions(userId);

    logger.info('Password changed', {
      userId,
      email: user.email,
      forcedChange: user.force_password_change === 1
    });

    res.json({
      message: 'Password changed successfully',
      note: 'All other sessions have been invalidated'
    });
  } catch (err) {
    logger.error('Password change error', {
      error: err.message,
      userId
    });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An error occurred changing password'
    });
  }
});

export default router;
