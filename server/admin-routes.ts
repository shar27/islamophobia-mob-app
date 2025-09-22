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
import { inArray } from 'drizzle-orm';
import { eq } from "drizzle-orm";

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




router.get("/media/pending", async (_req, res) => {
  try {
    const { db } = await import("./db");
    const { mediaIncidents } = await import("@shared/schema");
    const { eq } = await import("drizzle-orm");

    // ✅ Get all pending rows
    const rows = await db
      .select()
      .from(mediaIncidents)
      .where(eq(mediaIncidents.status, "pending"));

    const STORAGE_ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT!;
    const PENDING_CONTAINER = process.env.PENDING_CONTAINER!;
    const SAS_TOKEN = process.env.AZURE_PENDING_SAS_TOKEN!;

    const blobs = rows.flatMap((row) =>
      (row.mediaFiles ?? []).map((fileUrlOrName) => {
        // 🟢 If the value already contains full URL, use it directly.
      const url = fileUrlOrName.startsWith("http")
  ? `${fileUrlOrName}?${SAS_TOKEN}` // append token even if it's already a full URL
  : `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PENDING_CONTAINER}/${encodeURIComponent(fileUrlOrName)}?${SAS_TOKEN}`;

        return {
          name: fileUrlOrName.split("/").pop(), // just the filename
          url,
          title: row.title,
          location: row.location,
          incidentDate: row.incidentDate,
          incidentTime: row.incidentTime,
          incidentType: row.incidentType,
          severity: row.severity,
          createdAt: row.createdAt,
        };
      })
    );

    res.json({ blobs });
  } catch (error) {
    console.error("❌ Failed to fetch pending media:", error);
    res.status(500).json({ error: "Failed to fetch pending media files" });
  }
});





// admin-routes.ts

router.put("/media/publish", async (req, res) => {
  try {
    const { blobName, title, location, incidentDate, incidentTime, incidentType, severity } = req.body;
    if (!blobName || !title || !location) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // ✅ Step 1: Move from pending → public
    const PUBLIC_CONTAINER = process.env.PUBLIC_CONTAINER || "public-incidents";
    const pendingContainerClient = blobService.getContainerClient(PENDING_CONTAINER);
    const publicContainerClient = blobService.getContainerClient(PUBLIC_CONTAINER);
    await publicContainerClient.createIfNotExists();

    const sourceBlob = pendingContainerClient.getBlobClient(blobName);
    const targetBlob = publicContainerClient.getBlockBlobClient(blobName);

    await targetBlob.beginCopyFromURL(sourceBlob.url);
    await sourceBlob.delete();

    // ✅ Step 2: Build public SAS URL
    const SAS_TOKEN = process.env.AZURE_PUBLISHED_SAS_TOKEN!;
    const publicUrl = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PUBLIC_CONTAINER}/${blobName}?${SAS_TOKEN}`;

    // ✅ Step 3: Geocode location using Azure Maps
    let lat = 0;
    let lng = 0;
    try {
      const geoResponse = await fetch(
        `https://atlas.microsoft.com/search/address/json?api-version=1.0&subscription-key=${process.env.AZURE_MAPS_KEY}&query=${encodeURIComponent(location)}&limit=1`
      );
      if (geoResponse.ok) {
        const geoData = await geoResponse.json();
        const firstResult = geoData.results?.[0];
        if (firstResult?.position) {
          lat = firstResult.position.lat;
          lng = firstResult.position.lon;
        }
      }
    } catch (geoError) {
      console.warn("⚠️ Geocoding failed, using fallback (0,0):", geoError);
    }

    // ✅ Step 4: Insert into database
    const { publishMediaIncidentToIncidents } = await import("./storage");
    const createdIncident = await publishMediaIncidentToIncidents(
      {
        title,
        location,
        incidentDate,
        incidentTime,
        incidentType,
        severity,
        mediaFiles: [publicUrl],
      } as any,
      { latitude: lat, longitude: lng }
    );

    res.json({ success: true, createdIncident });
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
