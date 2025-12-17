import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import OktaJwtVerifier from '@okta/jwt-verifier';
import * as db from './db.mjs';
import path from 'path';
import { fileURLToPath } from 'url';

// Import new authentication routes and middleware
import authRoutes from './routes/auth.mjs';
import userRoutes from './routes/users.mjs';
import { authenticateUser as newAuthMiddleware } from './middleware/auth.mjs';
import { requireEditor, requireAdmin } from './middleware/authorize.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json());

// Lazy initialization variables
let oktaJwtVerifier;

// Helper to get initialized verifier
function getOktaVerifier() {
  if (!oktaJwtVerifier) {
    const issuer = process.env.OKTA_ISSUER ? process.env.OKTA_ISSUER.trim() : '';
    console.log('Initializing OktaVerifier with Issuer:', issuer);
    oktaJwtVerifier = new OktaJwtVerifier({
      issuer: issuer,
      clientId: process.env.OKTA_CLIENT_ID,
      // Library fails to discover keys for Org Server (uses /v1/keys which is 404)
      // So we must explicit set the correct JWKS URI from discovery doc
      jwksUri: process.env.OKTA_ISSUER + '/oauth2/v1/keys',
      // ID Tokens for Org Auth Server have 'aud' equal to Client ID
      assertClaims: {
        aud: process.env.OKTA_CLIENT_ID
      }
    });
  }
  return oktaJwtVerifier;
}

// Use the new unified authentication middleware
// (supports both session tokens and Okta JWT)
const authenticateUser = newAuthMiddleware;

// Register authentication and user management routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

// --- API Routes ---

// Get all services (all authenticated users can view)
app.get('/api/services', authenticateUser, (req, res) => {
  try {
    const services = db.getAllServices();
    res.json(services);
  } catch (error) {
    console.error('Error fetching services:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Add a new service group (editor+ only)
app.post('/api/services', authenticateUser, requireEditor, (req, res) => {
  const { name, url, rss, interval, maxAge } = req.body;

  if (!name) return res.status(400).json({ error: 'Service name is required' });

  try {
    const id = db.addServiceGroup(
      name,
      url,
      rss,
      interval || 300000,
      maxAge || 2
    );
    res.status(201).json({ message: 'Service created', id });
  } catch (error) {
    console.error('Error creating service:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Update service details (editor+ only)
app.put('/api/services/:id', authenticateUser, requireEditor, (req, res) => {
  const { id } = req.params;
  const updates = req.body;

  try {
    db.updateServiceDetails(id, updates);
    res.json({ message: 'Service updated' });
  } catch (error) {
    console.error('Error updating service:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Delete service (admin+ only)
app.delete('/api/services/:id', authenticateUser, requireAdmin, (req, res) => {
  const { id } = req.params;
  try {
    db.deleteService(id);
    res.json({ message: 'Service deleted' });
  } catch (error) {
    console.error('Error deleting service:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Override Status (editor+ only)
app.post('/api/services/:id/override', authenticateUser, requireEditor, (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  // Map status from readable to DB enum if needed, or assume frontend sends correct format
  // operational, under_maintenance, degraded_performance, partial_outage, major_outage

  if (!status) return res.status(400).json({ error: 'Status is required' });

  try {
    if (status === 'auto') {
      db.clearServiceOverride(id);
      res.json({ message: 'Manual override cleared, returning to automatic polling' });
    } else {
      db.overrideServiceStatus(id, status);
      res.json({ message: `Status updated to ${status}` });
    }
  } catch (error) {
    console.error('Error overriding status:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Serve Frontend Static Files (Production Build)
// Requires: 'npm run build' in frontend directory
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
app.use(express.static(frontendDist));

// Fallback for React Router
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Not Found' });
  }
  res.sendFile(path.join(frontendDist, 'index.html'));
});

// Start Function
export function startServer() {
  // Determine port at runtime to ensure dotenv is loaded
  const PORT = process.env.WEB_PORT || 3000;
  console.log('Attempting to start Web Server on port ' + PORT);
  try {
    app.listen(PORT, () => {
      console.log(`Web/API Server running on port ${PORT}`);
    });
  } catch (e) {
    console.error('Failed to start Web Server:', e);
  }
}
