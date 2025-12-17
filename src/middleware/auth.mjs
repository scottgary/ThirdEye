/**
 * Unified Authentication Middleware
 * Supports both Okta JWT tokens and local session tokens
 */

import OktaJwtVerifier from '@okta/jwt-verifier';
import { validateSessionToken } from '../auth/sessionUtils.mjs';
import * as db from '../db.mjs';

// Lazy initialization for Okta JWT verifier
let oktaVerifier = null;

function getOktaVerifier() {
  if (!oktaVerifier && process.env.OKTA_ISSUER && process.env.OKTA_CLIENT_ID) {
    try {
      const issuer = process.env.OKTA_ISSUER.trim();
      oktaVerifier = new OktaJwtVerifier({
        issuer: issuer,
        clientId: process.env.OKTA_CLIENT_ID,
        jwksUri: issuer + '/oauth2/v1/keys',
        assertClaims: {
          aud: process.env.OKTA_CLIENT_ID
        }
      });
    } catch (err) {
      console.warn('Failed to initialize Okta JWT verifier:', err.message);
    }
  }
  return oktaVerifier;
}

/**
 * Authentication middleware
 * Checks for valid session token or Okta JWT token
 */
export async function authenticateUser(req, res, next) {
  // Development bypass (use with caution!)
  if (process.env.SKIP_AUTH === 'true') {
    req.user = {
      id: 'dev-user',
      uid: 'dev-user',
      email: 'dev@example.com',
      role: 'superadmin',
      authType: 'dev'
    };
    return next();
  }

  // Try session token first (for local authentication)
  const sessionToken = extractSessionToken(req);
  if (sessionToken) {
    const user = validateSessionToken(sessionToken);
    if (user) {
      req.user = { ...user, authType: 'session' };
      return next();
    }
  }

  // Fall back to Okta JWT token (for SSO authentication)
  const verifier = getOktaVerifier();
  if (verifier) {
    const oktaToken = extractBearerToken(req);
    if (oktaToken) {
      try {
        // Use verifyAsPromise for ID tokens (which is what the frontend sends)
        const jwt = await verifier.verifyAsPromise(oktaToken);

        // Validate claims
        if (jwt.claims.aud !== process.env.OKTA_CLIENT_ID) {
          throw new Error('Audience mismatch');
        }

        const expectedIssuer = process.env.OKTA_ISSUER ? process.env.OKTA_ISSUER.trim() : '';
        if (jwt.claims.iss !== expectedIssuer) {
          throw new Error('Issuer mismatch');
        }

        const email = jwt.claims.email || jwt.claims.sub;
        const oktaUserId = jwt.claims.sub;

        // JIT (Just-In-Time) user provisioning
        // Check if Okta user exists in local database
        let user = db.getUserByEmail(email);

        if (!user) {
          // First time Okta login - create user automatically
          console.log('[JIT] Creating new user for Okta login:', email);

          const userId = db.createUser({
            email: email,
            password_hash: 'okta_sso', // Placeholder, Okta users don't use password
            role: process.env.OKTA_DEFAULT_ROLE || 'admin',
            active: 1,
            force_password_change: 0, // Okta users don't need password change
            created_by: null // System-created
          });

          user = db.getUserById(userId);
          console.log('[JIT] Created user:', { id: userId, email, role: user.role });
        }

        // Update last login for Okta user
        db.setUserLastLogin(user.id);

        req.user = {
          id: user.id,
          uid: oktaUserId,
          email: user.email,
          role: user.role,
          authType: 'okta',
          active: user.active
        };

        console.log('Okta user authenticated:', req.user.email, 'role:', req.user.role);
        return next();
      } catch (err) {
        console.warn('Okta token verification failed:', err.message);
      }
    }
  }

  // No valid authentication found
  return res.status(401).json({
    error: 'Unauthorized',
    message: 'Valid authentication token required'
  });
}

/**
 * Extract session token from request
 * Checks Authorization header first, then cookies
 * @param {Object} req - Express request object
 * @returns {string|null} Session token or null
 */
function extractSessionToken(req) {
  // Check Authorization header for Bearer token
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    // Session tokens are 64 hex characters, Okta tokens are longer JWTs
    if (token.length === 64 && /^[a-f0-9]{64}$/.test(token)) {
      return token;
    }
  }

  // Check cookies (if using cookie-based sessions)
  if (req.cookies && req.cookies.thirdeye_session) {
    return req.cookies.thirdeye_session;
  }

  return null;
}

/**
 * Extract bearer token from Authorization header
 * @param {Object} req - Express request object
 * @returns {string|null} Bearer token or null
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return null;
}
