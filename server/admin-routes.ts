import 'dotenv/config'
import { Router } from 'express';
import { 
  
  loginRateLimit, 
  bruteForceProtection, 
  botDetection, 
  attackDetection,
  recordFailedLogin,
  recordSuccessfulLogin
} from './security-middleware';
import { 
  BlobServiceClient, 
  StorageSharedKeyCredential, 
  generateBlobSASQueryParameters, 
  BlobSASPermissions 
} from "@azure/storage-blob";


const router = Router();

const STORAGE_ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT || "";
const STORAGE_KEY = process.env.AZURE_STORAGE_KEY || "";
const PENDING_CONTAINER = process.env.PENDING_CONTAINER || "pending-incidents";
const SAS_TOKEN = process.env.AZURE_PENDING_SAS_TOKEN!;

const credential = new StorageSharedKeyCredential(STORAGE_ACCOUNT, STORAGE_KEY);
const blobService = new BlobServiceClient(
  `https://${STORAGE_ACCOUNT}.blob.core.windows.net`,
  credential
);

// Apply security middleware to all admin routes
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

// inside admin-routes.ts
router.get("/media/pending", async (_req, res) => {
  try {
    const containerClient = blobService.getContainerClient(PENDING_CONTAINER);
    const blobs: { name: string; url: string }[] = [];

    for await (const blob of containerClient.listBlobsFlat()) {
      blobs.push({
        name: blob.name,
        url: `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PENDING_CONTAINER}/${blob.name}?${SAS_TOKEN}`,
      });
    }

    res.json({ blobs });
  } catch (error: any) {
    console.error("❌ Failed to list pending media:", error.message || error);
    res.status(500).json({ error: "Failed to fetch pending media files" });
  }
});

// admin-routes.ts

router.put("/media/publish", async (req, res) => {
  try {
    const { blobName } = req.body;
    if (!blobName) return res.status(400).json({ error: "Missing blobName" });

    const PUBLIC_CONTAINER = process.env.PUBLIC_CONTAINER || "public-incidents";
    const publicContainerClient = blobService.getContainerClient(PUBLIC_CONTAINER);
    await publicContainerClient.createIfNotExists();

    const pendingContainerClient = blobService.getContainerClient(PENDING_CONTAINER);
    const sourceBlob = pendingContainerClient.getBlobClient(blobName);
    const targetBlob = publicContainerClient.getBlockBlobClient(blobName);

    // ✅ Copy to public container
    await targetBlob.beginCopyFromURL(sourceBlob.url);

    // ✅ Optionally delete from pending
    await sourceBlob.delete();

    // ✅ Build SAS URL using env token
    const SAS_TOKEN = process.env.AZURE_PUBLISHED_SAS_TOKEN!;
    const sasUrl = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PUBLIC_CONTAINER}/${blobName}?${SAS_TOKEN}`;

    // ✅ Update DB so gallery sees it
    const { storage } = await import("./storage");
    await storage.addMediaFileToIncident(blobName, sasUrl);

    res.json({ success: true, url: sasUrl });
  } catch (error) {
    console.error("❌ Failed to publish media:", error);
    res.status(500).json({ error: "Failed to publish media" });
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
