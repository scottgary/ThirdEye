/**
 * Role-Based Access Control (RBAC) Middleware
 * Enforces permission levels based on user roles
 */

const ROLE_HIERARCHY = {
  viewer: 0,
  editor: 1,
  admin: 2,
  superadmin: 3
};

/**
 * Create middleware that requires a minimum role level
 * @param {string} minimumRole - Minimum required role (viewer, editor, admin, superadmin)
 * @returns {Function} Express middleware
 */
export function requireRole(minimumRole) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required'
      });
    }

    const userRole = req.user.role || 'viewer';
    const userLevel = ROLE_HIERARCHY[userRole] || 0;
    const requiredLevel = ROLE_HIERARCHY[minimumRole] || 0;

    if (userLevel < requiredLevel) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Insufficient permissions',
        required: minimumRole,
        current: userRole
      });
    }

    next();
  };
}

/**
 * Middleware shortcuts for common role requirements
 */
export const requireViewer = requireRole('viewer');
export const requireEditor = requireRole('editor');
export const requireAdmin = requireRole('admin');
export const requireSuperadmin = requireRole('superadmin');

/**
 * Check if a user has a specific role or higher
 * @param {Object} user - User object with role property
 * @param {string} minimumRole - Minimum required role
 * @returns {boolean} True if user has sufficient permissions
 */
export function hasRole(user, minimumRole) {
  if (!user || !user.role) return false;

  const userLevel = ROLE_HIERARCHY[user.role] || 0;
  const requiredLevel = ROLE_HIERARCHY[minimumRole] || 0;

  return userLevel >= requiredLevel;
}

/**
 * Get role hierarchy for reference
 * @returns {Object} Role hierarchy mapping
 */
export function getRoleHierarchy() {
  return { ...ROLE_HIERARCHY };
}
