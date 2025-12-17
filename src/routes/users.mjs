/**
 * User Management Routes
 * CRUD operations for user accounts (admin only)
 */

import express from 'express';
import * as db from '../db.mjs';
import { hashPassword, validatePassword } from '../auth/passwordUtils.mjs';
import { authenticateUser } from '../middleware/auth.mjs';
import { requireAdmin, requireSuperadmin } from '../middleware/authorize.mjs';
import { logger } from '../config/logger.mjs';

const router = express.Router();

// All routes require authentication
router.use(authenticateUser);

/**
 * GET /api/users
 * Get all users (admin only)
 */
router.get('/', requireAdmin, (req, res) => {
  try {
    const users = db.getAllUsers();

    // Transform users to include auth_type and remove password_hash
    const transformedUsers = users.map(user => {
      const authType = user.password_hash === 'okta_sso' ? 'okta' : 'local';
      const { password_hash, ...userWithoutHash } = user;
      return {
        ...userWithoutHash,
        auth_type: authType
      };
    });

    res.json(transformedUsers);
  } catch (err) {
    logger.error('Get users error', { error: err.message });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to fetch users'
    });
  }
});

/**
 * GET /api/users/:id
 * Get single user by ID (admin only)
 */
router.get('/:id', requireAdmin, (req, res) => {
  const userId = parseInt(req.params.id);

  if (isNaN(userId)) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid user ID'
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

    // Remove password_hash from response
    delete user.password_hash;

    res.json(user);
  } catch (err) {
    logger.error('Get user error', { error: err.message, userId });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to fetch user'
    });
  }
});

/**
 * POST /api/users
 * Create new user (admin only)
 */
router.post('/', requireAdmin, (req, res) => {
  const { email, password, role, active } = req.body;

  // Validate email
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Valid email address is required'
    });
  }

  // Check if email already exists
  const existing = db.getUserByEmail(email);
  if (existing) {
    return res.status(409).json({
      error: 'Conflict',
      message: 'Email already exists'
    });
  }

  // Validate password
  if (!password) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Password is required'
    });
  }

  const validation = validatePassword(password);
  if (!validation.valid) {
    return res.status(400).json({
      error: 'Bad Request',
      message: validation.message
    });
  }

  // Validate role
  const validRoles = ['viewer', 'editor', 'admin', 'superadmin'];
  if (role && !validRoles.includes(role)) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid role. Must be one of: viewer, editor, admin, superadmin'
    });
  }

  try {
    const passwordHash = hashPassword(password);

    const userId = db.createUser({
      email,
      password_hash: passwordHash,
      role: role || 'viewer',
      active: active !== false ? 1 : 0,
      force_password_change: 1, // Always force password change for new users
      created_by: req.user.id
    });

    logger.info('User created', {
      userId,
      email,
      role: role || 'viewer',
      createdBy: req.user.email
    });

    const user = db.getUserById(userId);
    delete user.password_hash;

    res.status(201).json(user);
  } catch (err) {
    logger.error('Create user error', {
      error: err.message,
      email
    });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to create user'
    });
  }
});

/**
 * PUT /api/users/:id
 * Update user (admin only)
 */
router.put('/:id', requireAdmin, (req, res) => {
  const userId = parseInt(req.params.id);
  const { email, role, active, password } = req.body;

  if (isNaN(userId)) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid user ID'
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

    // Cannot edit own role (prevent lockout)
    if (userId === req.user.id && role && role !== user.role) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Cannot change your own role'
      });
    }

    // Build updates object
    const updates = {};

    if (email) {
      // Validate email
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Invalid email address'
        });
      }

      // Check if email already exists (for different user)
      const existing = db.getUserByEmail(email);
      if (existing && existing.id !== userId) {
        return res.status(409).json({
          error: 'Conflict',
          message: 'Email already exists'
        });
      }

      updates.email = email;
    }

    if (role) {
      const validRoles = ['viewer', 'editor', 'admin', 'superadmin'];
      if (!validRoles.includes(role)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Invalid role'
        });
      }
      updates.role = role;
    }

    if (active !== undefined) {
      updates.active = active ? 1 : 0;
    }

    if (password) {
      const validation = validatePassword(password);
      if (!validation.valid) {
        return res.status(400).json({
          error: 'Bad Request',
          message: validation.message
        });
      }
      updates.password_hash = hashPassword(password);
      updates.force_password_change = 1;
    }

    db.updateUser(userId, updates);

    logger.info('User updated', {
      userId,
      updates: Object.keys(updates),
      updatedBy: req.user.email
    });

    const updatedUser = db.getUserById(userId);
    delete updatedUser.password_hash;

    res.json(updatedUser);
  } catch (err) {
    logger.error('Update user error', {
      error: err.message,
      userId
    });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to update user'
    });
  }
});

/**
 * DELETE /api/users/:id
 * Delete user (superadmin only)
 */
router.delete('/:id', requireSuperadmin, (req, res) => {
  const userId = parseInt(req.params.id);

  if (isNaN(userId)) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid user ID'
    });
  }

  try {
    // Cannot delete yourself
    if (userId === req.user.id) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Cannot delete your own account'
      });
    }

    const user = db.getUserById(userId);

    if (!user) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'User not found'
      });
    }

    // Check if last superadmin (prevent lockout)
    if (user.role === 'superadmin') {
      const allUsers = db.getAllUsers();
      const superadminCount = allUsers.filter(u => u.role === 'superadmin').length;

      if (superadminCount <= 1) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Cannot delete the last superadmin account'
        });
      }
    }

    db.deleteUser(userId);

    logger.info('User deleted', {
      userId,
      email: user.email,
      deletedBy: req.user.email
    });

    res.json({
      message: 'User deleted successfully'
    });
  } catch (err) {
    logger.error('Delete user error', {
      error: err.message,
      userId
    });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to delete user'
    });
  }
});

export default router;
