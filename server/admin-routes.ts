import "dotenv/config";
import { Router } from "express";
import express, { type Request, Response, NextFunction } from "express";
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { and, eq, or, sql } from "drizzle-orm";
import { incidents } from "@shared/schema";
import { partnerIdFromRoles } from "@/lib/utils";

// Add these declarations at the top of admin-routes.ts, after imports
declare global {
  namespace Express {
    interface Request {
      user?: {
        sub: string;
        name: string;
        email: string;
        roles: string[];
      };
    }
  }
}

declare module 'express-session' {
  interface SessionData {
    isAuthenticated?: boolean;
    user?: {
      sub: string;
      name: string;
      email: string;
      roles: string[];
    };
    code_verifier?: string;
  }
}

const router = Router();

function requireAuth(req: Request, res: Response, next: NextFunction) {
  console.log("🔐 requireAuth check:", {
    isAuthenticated: req.session?.isAuthenticated,
    hasUser: !!req.session?.user,
    roles: req.session?.user?.roles
  });

  if (!req.session?.isAuthenticated || !req.session?.user) {
    console.error("❌ Auth failed - no session");
    return res.status(401).json({ message: "Not authenticated" });
  }
  
  // ✅ CRITICAL FIX: Copy session.user to req.user
  req.user = req.session.user;
  
  console.log("✅ Auth passed for user:", req.user.email, "roles:", req.user.roles);
  next();
}


/** ==== ENV / AZURE CONFIG ==== */
const STORAGE_ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT || "";
const STORAGE_KEY = process.env.AZURE_STORAGE_KEY || "";
const PENDING_CONTAINER = process.env.PENDING_CONTAINER || "pending-incidents";
const PUBLIC_CONTAINER = process.env.PUBLIC_CONTAINER || "public-incidents";

const PENDING_SAS_TOKEN = process.env.AZURE_PENDING_SAS_TOKEN!;
const PUBLIC_SAS_TOKEN = process.env.AZURE_PUBLISHED_SAS_TOKEN!;

const credential = new StorageSharedKeyCredential(STORAGE_ACCOUNT, STORAGE_KEY);
const blobService = new BlobServiceClient(
  `https://${STORAGE_ACCOUNT}.blob.core.windows.net`,
  credential
);

router.get("/incidents/all", requireAuth, async (req: Request, res: Response) => {
  try {
    const { db } = await import("./db");
    const { incidents, partners } = await import("@shared/schema");
    const { eq } = await import("drizzle-orm");
    
    const roles = req.user?.roles || [];
    
    console.log("🔍 GET /api/admin/incidents/all");
    console.log("👤 User:", req.user?.email);
    console.log("🎭 Roles:", roles);

    let allIncidents;
    
    if (roles.includes("SuperAdmin")) {
      console.log("✅ SuperAdmin access - fetching ALL incidents");
      allIncidents = await db.select().from(incidents);
      console.log(`📊 Found ${allIncidents.length} total incidents`);
    } else if (roles.includes("partner")) {
      console.log("🔑 Partner access - looking up user");
      
      const userEmail = req.user?.email?.toLowerCase() || '';
      const emailDomain = userEmail.split('@')[1] || '';
      
      console.log("📧 User email:", userEmail);
      console.log("📧 Email domain:", emailDomain);
      
      if (!userEmail) {
        return res.status(403).json({ 
          message: "Access denied: Invalid email"
        });
      }

      // Get all partners
      const allPartners = await db.select().from(partners);
      console.log(`📋 Total partners in DB: ${allPartners.length}`);
      
      let matchingPartner = null;

      // STEP 1: Try exact email match first (handles personal emails)
      matchingPartner = allPartners.find(p => 
        p.entraIdEmail?.toLowerCase() === userEmail
      );

      if (matchingPartner) {
        console.log("✅ Found by EXACT email match:", matchingPartner.id);
      } else {
        // STEP 2: Fall back to domain matching (for work emails)
        console.log("🔍 Exact email not found, trying domain matching...");
        
        matchingPartner = allPartners.find(p => {
          const partnerDomain = p.domain
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .replace(/^www\./, '')
            .replace(/\/$/, '');
          
          const normalizeForMatch = (str: string) => {
            const parts = str.split('.');
            if (parts.length < 2) return str.replace(/[^a-z0-9]/g, '');
            const tld = parts.pop();
            const domain = parts.join('').replace(/[^a-z0-9]/g, '');
            return `${domain}.${tld}`;
          };
          
          const normalizedPartnerDomain = normalizeForMatch(partnerDomain);
          const normalizedEmailDomain = normalizeForMatch(emailDomain);
          
          console.log(`  Checking "${p.id}": ${normalizedPartnerDomain} vs ${normalizedEmailDomain}`);
          
          return partnerDomain === emailDomain || 
                 normalizedPartnerDomain === normalizedEmailDomain;
        });

        if (matchingPartner) {
          console.log("✅ Found by DOMAIN match:", matchingPartner.id);
        }
      }

      if (!matchingPartner) {
        console.log("❌ No partner found for email:", userEmail);
        console.log("💡 Available partners:");
        allPartners.forEach(p => console.log(`  - ${p.id}: email=${p.entraIdEmail}, domain=${p.domain}`));
        
        return res.status(403).json({ 
          message: `Access denied: No partner found for ${userEmail}. Please contact administrator.`
        });
      }

      console.log("✅ Partner matched:", {
        id: matchingPartner.id,
        name: matchingPartner.name,
        domain: matchingPartner.domain,
        isActive: matchingPartner.isActive
      });

      if (!matchingPartner.isActive) {
        console.log("❌ Partner account is inactive");
        return res.status(403).json({ 
          message: "Access denied: Partner account is inactive"
        });
      }

      // Filter incidents by partnerId
      console.log(`🔍 Querying incidents where partnerId = "${matchingPartner.id}"`);
      allIncidents = await db
        .select()
        .from(incidents)
        .where(eq(incidents.partnerId, matchingPartner.id));
      
      console.log(`📊 Found ${allIncidents.length} incidents for partner: ${matchingPartner.id}`);
      
      if (allIncidents.length === 0) {
        console.log("⚠️ No incidents found for this partner");
        const sampleAll = await db.select().from(incidents).limit(5);
        console.log("📋 Sample of ALL incidents in DB:");
        sampleAll.forEach(i => console.log(`  - ${i.id}: partnerId="${i.partnerId}"`));
      }
    } else {
      console.log("❌ No valid role found. Roles:", roles);
      return res.status(403).json({ 
        message: "Access denied: No valid role assigned"
      });
    }

  // Transform mediaFiles to include full URLs with SAS tokens
const incidentsWithUrls = allIncidents.map((incident: any) => ({
  ...incident,
  mediaFiles: incident.mediaFiles?.map((file: string) => {
    // ✅ Skip external video platform URLs
    if (file.includes('youtube.com') || file.includes('youtu.be') || 
        file.includes('tiktok.com') || file.includes('instagram.com') ||
        file.includes('facebook.com') || file.includes('fb.watch') ||
        file.includes('twitter.com') || file.includes('x.com') ||
        file.startsWith('http')) {
      return file;
    }
    
    // ✅ Detect YouTube video IDs (11 characters, alphanumeric with - and _)
    const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
    if (youtubeIdPattern.test(file)) {
      return `https://www.youtube.com/watch?v=${file}`;
    }
    
    // Build full URL with SAS token for Azure blobs
    const filename = (file || "").split("/").pop()?.split("?")[0] || file;
    return `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PENDING_CONTAINER}/${encodeURIComponent(filename)}?${PENDING_SAS_TOKEN}`;
  })
}));

    console.log(`✅ Returning ${incidentsWithUrls.length} incidents to client`);
    return res.json(incidentsWithUrls);
    
  } catch (err) {
    console.error("❌ Error in /api/admin/incidents/all:", err);
    res.status(500).json({ error: "Failed to fetch incidents" });
  }
});


router.get("/pending-incidents", async (_req, res) => {
  try {
    const { storage } = await import("./storage");
    const { STORAGE_ACCOUNT, PENDING_CONTAINER, PENDING_SAS_TOKEN } = process.env;

    const all = await storage.getAllIncidents();
    const pending = all.filter((i: any) => i.isApproved === "pending");

    const enriched = pending.map((incident: any) => {
      const mediaFiles: string[] = Array.isArray(incident.mediaFiles)
        ? incident.mediaFiles.filter(Boolean)
        : [];

      const blobs = mediaFiles.map((file: string) => {
        const filename = (file || "").split("/").pop() || file;
        const url = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PENDING_CONTAINER}/${encodeURIComponent(
          filename
        )}?${PENDING_SAS_TOKEN}`;

        return {
          name: filename,
          url,
          title: incident.title,
          location: incident.location,
          incidentDate: incident.incidentDate,
          incidentTime: incident.incidentTime,
          incidentType: incident.incidentType,
          severity: incident.severity,
          createdAt: incident.createdAt,
        };
      });

      // ✅ Always return consistent structure
      return {
        ...incident,
        blobs, // safe, may be []
      };
    });

    // Flatten only blob data for admin UI
    const blobs = enriched.flatMap((i: any) => i.blobs || []);

    res.json({ blobs });
  } catch (err) {
    console.error("❌ Failed to fetch pending incidents:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch pending incidents with media files" });
  }
});


/** ==== PENDING MEDIA (BACKED BY media_incidents) ==== */
router.get("/media/pending", async (_req, res) => {
  try {
    const { db } = await import("./db");
    const { mediaIncidents } = await import("@shared/schema");

    // Get all pending rows
    const rows = await db
      .select()
      .from(mediaIncidents)
      .where(eq(mediaIncidents.status, "pending"));

    // Map each filename -> SAS URL for the pending container
    const blobs = rows.flatMap((row: any) =>
      (row.mediaFiles ?? []).map((file: string) => {
        // Always build URL from filename to avoid double-prepending & ensure SAS is present
        const url = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PENDING_CONTAINER}/${encodeURIComponent(
          file
        )}?${PENDING_SAS_TOKEN}`;

        return {
          name: file, // filename only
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
  } catch (err) {
    console.error("❌ Failed to fetch pending media:", err);
    res.status(500).json({ error: "Failed to fetch pending media files" });
  }
});

/** ==== LIST PUBLIC MEDIA (for verification/UI) ==== */
router.get("/media/public", async (_req, res) => {
  try {
    const container = blobService.getContainerClient(PUBLIC_CONTAINER);
    const blobs: Array<{
      name: string;
      url: string;
      contentType: string | null;
      contentLength: number | null;
      lastModified: Date | null;
    }> = [];

    for await (const b of container.listBlobsFlat()) {
      blobs.push({
        name: b.name,
        url: `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PUBLIC_CONTAINER}/${encodeURIComponent(b.name)}${PUBLIC_SAS_TOKEN ? `?${PUBLIC_SAS_TOKEN}` : ""}`,
        contentType: b.properties.contentType ?? null,
        contentLength: b.properties.contentLength ?? null,
        lastModified: b.properties.lastModified ?? null,
      });
    }

    res.json({ blobs });
  } catch (e: any) {
    console.error("❌ Failed to fetch public media:", e.message || e);
    res.status(500).json({ error: "Failed to fetch public media files" });
  }
});


/** ==== APPROVE (PUBLISH) MEDIA ==== */
router.put("/media/publish", async (req, res) => {
  try {
    console.log("📥 PUBLISH REQUEST BODY:", req.body);
    
    const { 
      blobName, 
      title, 
      location, 
      incidentDate, 
      incidentTime, 
      incidentType, 
      severity,
      description,
      allowContact,
      contactEmail
    } = req.body;
    
    if (!blobName) {
      return res.status(400).json({ error: "Missing blobName" });
    }

    const { db } = await import("./db");
    const { mediaIncidents } = await import("@shared/schema");
    const { sql, eq } = await import("drizzle-orm");

    // ✅ 1. Find DB row for this blob
    const rows = await db
      .select()
      .from(mediaIncidents)
      .where(sql`${mediaIncidents.mediaFiles}::text LIKE ${`%${blobName}%`}`);

    if (rows.length === 0) {
      console.error("❌ No media_incidents row found for blobName:", blobName);
      return res.status(404).json({ error: "No matching pending incident found" });
    }

    const incidentRow = rows[0];
    console.log("📊 Database row found:", incidentRow);

    // ✅ 2. Move blob from pending → public
    const pendingContainer = blobService.getContainerClient(PENDING_CONTAINER);
    const publicContainer = blobService.getContainerClient(PUBLIC_CONTAINER);
    await publicContainer.createIfNotExists();

    const sourceBlob = pendingContainer.getBlobClient(blobName);
    if (!(await sourceBlob.exists())) {
      return res.status(404).json({ error: "Blob not found in pending container" });
    }

    const targetBlob = publicContainer.getBlockBlobClient(blobName);
    await targetBlob.beginCopyFromURL(sourceBlob.url);
    await sourceBlob.delete();

    const publicUrl = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PUBLIC_CONTAINER}/${blobName}?${PUBLIC_SAS_TOKEN}`;

    // ✅ 3. USE FRONTEND DATA INSTEAD OF DATABASE DATA
    const finalIncidentDate = incidentDate 
      ? new Date(incidentDate) 
      : new Date();

    // ✅ 4. Insert into main incidents table USING FRONTEND DATA
    const { publishMediaIncidentToIncidents } = await import("./storage");
    const createdIncident = await publishMediaIncidentToIncidents(
      {
        title: title || incidentRow.title,
        location: location || incidentRow.location,
        description: description || title || incidentRow.title,
        incidentDate: finalIncidentDate.toISOString(),
        incidentTime: incidentTime || incidentRow.incidentTime || "Unknown",
        incidentType: incidentType || incidentRow.incidentType || "verbal",
        severity: severity || incidentRow.severity || "medium",
        allowContact: allowContact || "no",
        contactEmail: contactEmail || "",
        mediaFiles: [publicUrl],
      } as any,
      { latitude: 0, longitude: 0 }
    );

    // ✅ 5. Remove from media_incidents table after publishing
    await db.delete(mediaIncidents).where(eq(mediaIncidents.id, incidentRow.id));

    res.json({ success: true, createdIncident });
  } catch (error) {
    console.error("❌ Failed to publish media:", error);
    
    // ✅ FIX: Handle unknown error type properly
    let errorMessage = "Failed to publish media";
    if (error instanceof Error) {
      errorMessage += ": " + error.message;
    } else if (typeof error === "string") {
      errorMessage += ": " + error;
    } else {
      errorMessage += ": Unknown error occurred";
    }
    
    res.status(500).json({ error: errorMessage });
  }
});
/** ==== REJECT (DELETE) PENDING MEDIA ==== */
router.delete("/media/pending/:blobName", async (req, res) => {
  try {
    const blobName = decodeURIComponent(req.params.blobName);

    // 1️⃣ Delete from Azure Pending Container
    const pendingContainer = blobService.getContainerClient(PENDING_CONTAINER);
    const blob = pendingContainer.getBlockBlobClient(blobName);
    await blob.deleteIfExists();

    // 2️⃣ Delete from Database
    const { db } = await import("./db");
    const { mediaIncidents } = await import("@shared/schema");
    const { sql } = await import("drizzle-orm");

    await db.execute(
      sql`DELETE FROM ${mediaIncidents} WHERE media_files::text LIKE ${`%${blobName}%`}`
    );

    res.json({ success: true, message: `Pending media '${blobName}' removed.` });
  } catch (e: any) {
    console.error("❌ delete pending failed:", e.message || e);
    res.status(500).json({ error: "Failed to delete pending media" });
  }
});

/** ==== DELETE PUBLIC MEDIA (mirror of pending) ==== */
/** ==== DELETE PUBLIC MEDIA (with diagnostics) ==== */
router.delete("/media/public/:blobName", async (req, res) => {
  try {
    const blobName = decodeURIComponent(req.params.blobName);
    const container = blobService.getContainerClient(PUBLIC_CONTAINER);
    const blob = container.getBlockBlobClient(blobName);

    const exists = await blob.exists();
    console.log(`🔎 Public delete check → account=${STORAGE_ACCOUNT}, container=${PUBLIC_CONTAINER}, blob=${blobName}, exists=${exists}`);

    const result = await blob.deleteIfExists();
    console.log(`🗑️ Public delete result → ${PUBLIC_CONTAINER}/${blobName} :: ${result.succeeded ? "deleted" : "not-found"}`);

    return res.json({
      success: true,
      deleted: result.succeeded,
      existsBefore: exists,
      account: STORAGE_ACCOUNT,
      container: PUBLIC_CONTAINER,
      blobName,
    });
  } catch (e: any) {
    console.error("❌ delete public failed:", e.message || e);
    return res.status(500).json({ error: "Failed to delete public media" });
  }
});


// Simple debug endpoint to just check if blob exists
// Debug route: check if a specific blob exists in PUBLIC_CONTAINER
router.get("/media/public/:blobName/check", async (req, res) => {
  try {
    const blobName = decodeURIComponent(req.params.blobName);
    const container = blobService.getContainerClient(PUBLIC_CONTAINER);
    const blob = container.getBlockBlobClient(blobName);

    const exists = await blob.exists();

    console.log(`🔎 Server check:
      Account: ${STORAGE_ACCOUNT}
      Container: ${PUBLIC_CONTAINER}
      Blob: ${blobName}
      Exists: ${exists}`);

    res.json({
      account: STORAGE_ACCOUNT,
      container: PUBLIC_CONTAINER,
      blobName,
      exists,
    });
  } catch (e: any) {
    console.error("❌ Failed to check blob:", e.message || e);
    res.status(500).json({ error: "Failed to check blob", details: e.message });
  }
});


router.put("/incidents/:id/approval", async (req, res) => {
  try {
    const { id } = req.params as { id: string };
    const { status } = req.body as { status?: "approved" | "rejected" | "pending" };

    if (!status || !["approved", "rejected", "pending"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const roles = req.user?.roles || [];
    const partnerRole = roles.find(r => !["SuperAdmin", "Guest", "User"].includes(r));
    const verifiedBy = (status === "approved" && partnerRole) ? partnerRole : null;

    const { db } = await import("./db");
    const { incidents } = await import("@shared/schema");
    const { eq } = await import("drizzle-orm");

    // ✅ NEW: Get incident to check for media files
    const [incident] = await db.select().from(incidents).where(eq(incidents.id, id));
    
    if (!incident) {
      return res.status(404).json({ error: "Incident not found" });
    }

    // ✅ NEW: If approving and has media files, move them from pending to public
    if (status === "approved" && incident.mediaFiles && incident.mediaFiles.length > 0) {
      const pendingContainer = blobService.getContainerClient(PENDING_CONTAINER);
      const publicContainer = blobService.getContainerClient(PUBLIC_CONTAINER);
      await publicContainer.createIfNotExists();

      for (const file of incident.mediaFiles) {
        const filename = file.split("/").pop()?.split("?")[0] || file;
        
        const sourceBlob = pendingContainer.getBlobClient(filename);
        const targetBlob = publicContainer.getBlockBlobClient(filename);
        
        if (await sourceBlob.exists()) {
          console.log(`🔄 Copying ${filename} from pending to public`);
          await targetBlob.beginCopyFromURL(sourceBlob.url);
          await sourceBlob.delete();
          console.log(`✅ Moved ${filename} to public`);
        }
      }
    }

    // Update database
    await db
      .update(incidents)
      .set({
        isApproved: status,
        ...(verifiedBy && { verifiedBy }),
      })
      .where(eq(incidents.id, id));

    console.log(`✅ Incident ${id} ${status} by ${partnerRole || 'SuperAdmin'}`);

    res.json({
      success: true,
      message: `Incident ${status} successfully`,
      incidentId: id,
      status,
      verifiedBy,
    });
  } catch (err) {
    console.error("❌ Error updating incident approval:", err);
    res.status(500).json({ error: "Failed to update incident approval" });
  }
});

export { router as adminRoutes };
