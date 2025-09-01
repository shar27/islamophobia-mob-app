import 'dotenv/config'
import { Router } from 'express';
import { 
  adminRateLimit, 
  loginRateLimit, 
  bruteForceProtection, 
  botDetection, 
  attackDetection,
  recordFailedLogin,
  recordSuccessfulLogin
} from './security-middleware';

const router = Router();

// Apply security middleware to all admin routes
router.use(adminRateLimit);
router.use(botDetection); // Bot detection only for admin routes
// Attack detection already applied globally

// Admin authentication endpoint with enhanced security
router.post('/auth', loginRateLimit, bruteForceProtection, (req, res) => {
  const { username, password } = req.body;
  const ip = req.ip || 'unknown';
  
  // Validate credentials
  if (username === 'shar27' && password === 'Le0nard012') {
    recordSuccessfulLogin(ip);
    console.log(`[SECURITY] Successful admin login from IP ${ip}`);
    res.json({ 
      success: true, 
      message: 'Authentication successful',
      timestamp: new Date().toISOString()
    });
  } else {
    recordFailedLogin(ip);
    console.log(`[SECURITY] Failed admin login attempt from IP ${ip} - Username: ${username}`);
    
    // Always return the same error message to prevent username enumeration
    res.status(401).json({ 
      success: false, 
      error: 'Invalid username or password',
      timestamp: new Date().toISOString()
    });
  }
});

// Get all incidents (including pending) - admin only
router.get('/incidents/all', async (req, res) => {
  try {
    const { storage } = await import('./storage');
    const allIncidents = await storage.getAllIncidents();
    res.json(allIncidents);
  } catch (error) {
    console.error('Error fetching all incidents:', error);
    res.status(500).json({ error: 'Failed to fetch incidents' });
  }
});

// Get pending incidents only - admin only
router.get('/pending-incidents', async (req, res) => {
  try {
    const { storage } = await import('./storage');
    const allIncidents = await storage.getAllIncidents();
    const pendingIncidents = allIncidents.filter(incident => incident.isApproved === 'pending');
    res.json(pendingIncidents);
  } catch (error) {
    console.error('Error fetching pending incidents:', error);
    res.status(500).json({ error: 'Failed to fetch pending incidents' });
  }
});

// Approve/reject incident - admin only
router.put('/incidents/:id/approval', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    
    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    
    const { storage } = await import('./storage');
    await storage.updateIncidentApproval(id, status);
    
    res.json({ 
      success: true, 
      message: `Incident ${status} successfully`,
      incidentId: id,
      status: status
    });
  } catch (error) {
    console.error('Error updating incident approval:', error);
    res.status(500).json({ error: 'Failed to update incident approval' });
  }
});

export { router as adminRoutes };