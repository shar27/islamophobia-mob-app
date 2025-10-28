// server/routes.ts
import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import rateLimit from "express-rate-limit";
import { body, validationResult } from "express-validator";
import multer from "multer";
import path from "path";
import crypto from "crypto";
import express from "express";
import fetch from "node-fetch";
import session from "express-session";
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";

import { storage } from "./storage";
import { db } from "./db";

import {
  insertIncidentSchema,
  insertMediaIncidentSchema,
  mediaIncidents,
} from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import socialRoutes from "./social-routes";
import sentimentRoutes from "./sentiment-routes";
import emailRoutes from "./email-routes";
import { setupUserSubmissionRoutes } from "./user-submission-routes";
import contactRoutes from "./contact-routes";
import { registerYouTubeRoutes } from "./youtube-routes";
import { sql } from "drizzle-orm";
import authRouter from './auth'
// ---------------------------
// Geocode proxy
// ---------------------------
export const geocodeRouter = express.Router();

geocodeRouter.get("/", async (req: Request, res: Response) => {
  try {
    const query = req.query.query as string;
    if (!query) {
      return res.status(400).json({ error: "Missing query parameter" });
    }

    const response = await fetch(
      `https://atlas.microsoft.com/search/address/json?api-version=1.0&subscription-key=${process.env.AZURE_MAPS_KEY}&query=${encodeURIComponent(
        query
      )}`
    );

    if (!response.ok) {
      return res.status(response.status).json({
        error: `Azure Maps API request failed with status ${response.status}`,
      });
    }

    const data = await response.json();

    const results = (data.results || []).map((r: any) => ({
      address: r.address?.freeformAddress,
      lat: r.position?.lat,
      lon: r.position?.lon,
    }));

    return res.json({ results });
  } catch (err: any) {
    console.error("Geocode proxy failed:", err);
    return res.status(500).json({ error: "Failed to fetch geocode data" });
  }
});

// ---------------------------
// Multer (local uploads – not used for Azure direct, kept for parity)
// ---------------------------
const upload = multer({
  dest: "uploads/",
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
    files: 10,
  },
  fileFilter: (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const allowedTypes = /jpeg|jpg|png|gif|mp4|mov|avi|webm|mp3|wav|m4a/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (mimetype && extname) cb(null, true);
    else cb(new Error("Only images, videos, and audio files are allowed"));
  },
});

// ---------------------------
// Azure Blob config (uses provided SAS tokens; no runtime SAS generation)
// ---------------------------
const isVite =
  typeof import.meta !== "undefined" &&
  (import.meta as any).env?.VITE_AZURE_STORAGE_ACCOUNT;

const STORAGE_ACCOUNT = isVite
  ? (import.meta as any).env.VITE_AZURE_STORAGE_ACCOUNT
  : process.env.AZURE_STORAGE_ACCOUNT || "";

const STORAGE_KEY = isVite
  ? (import.meta as any).env.VITE_AZURE_STORAGE_KEY
  : process.env.AZURE_STORAGE_KEY || "";

const PENDING_CONTAINER = isVite
  ? (import.meta as any).env.VITE_PENDING_CONTAINER
  : process.env.PENDING_CONTAINER || "pending-incidents";

const PUBLIC_CONTAINER = isVite
  ? (import.meta as any).env.VITE_PUBLIC_CONTAINER
  : process.env.PUBLIC_CONTAINER || "public-incidents";

// IMPORTANT: we append these (provided by you), we do NOT generate SAS at runtime.
const PENDING_SAS_TOKEN = process.env.AZURE_PENDING_SAS_TOKEN || "";
const PUBLISHED_SAS_TOKEN = process.env.AZURE_PUBLISHED_SAS_TOKEN || "";

const credential = new StorageSharedKeyCredential(STORAGE_ACCOUNT, STORAGE_KEY);
const blobService = new BlobServiceClient(
  `https://${STORAGE_ACCOUNT}.blob.core.windows.net`,
  credential
);

// ---------------------------
// Helpers
// ---------------------------
function toISODateString(d: Date) {
  // "YYYY-MM-DD"
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// ---------------------------
// Register all routes
// ---------------------------
export async function registerRoutes(app: Express): Promise<Server> {
  // Throttle submissions
  const submitLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 50,
    message: {
      message:
        "Too many incident submissions from this IP, please try again later.",
    },
    standardHeaders: true,
    legacyHeaders: false,
  });

  const validateIncidentInput = [
    body("title").isLength({ min: 5, max: 200 }).trim().escape(),
    body("description").isLength({ min: 10, max: 2000 }).trim().escape(),
    body("location").isLength({ min: 2, max: 200 }).trim().escape(),
    body("incidentType").isIn([
      "verbal",
      "physical",
      "online",
      "workplace",
      "education",
      "public",
      "property",
      "other",
    ]),
    body("incidentTime").isIn(["Morning", "Afternoon", "Evening", "Unknown"]),
    body("severity").isIn(["low", "medium", "high"]),
    body("incidentDate").isISO8601(),
    body("allowContact").isIn(["yes", "no"]),
    body("latitude").isFloat({ min: -90, max: 90 }),
    body("longitude").isFloat({ min: -180, max: 180 }),
    body("partnerId").optional().isString(), // ← ADD THIS LINE
    body("sourceUrl").optional().isString(), // ← ADD THIS TOO if not already there
  ];

  // ---------------------------
  // Public incidents (approved)
  // ---------------------------
  app.get("/api/incidents", async (req: Request, res: Response) => {
  try {
    const incidents = await storage.getApprovedIncidents();

    const STORAGE_ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT;
    const PUBLIC_CONTAINER = process.env.PUBLIC_CONTAINER || "public-incidents";
    const PUBLIC_SAS_TOKEN = process.env.AZURE_PUBLISHED_SAS_TOKEN;
const enriched = incidents.map((row: any) => {
  const mediaFiles = Array.isArray(row.mediaFiles) ? row.mediaFiles : [];
  const mediaFilesWithSAS = mediaFiles.map((file: string) => {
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
    
    // Build Azure blob URL for uploaded files
    const filename = (file || "").split("/").pop()?.split("?")[0] || file;
    return `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PUBLIC_CONTAINER}/${encodeURIComponent(
      filename
    )}?${PUBLIC_SAS_TOKEN}`;
  });
  
  return { 
    ...row, 
    mediaFiles: mediaFilesWithSAS  // ✅ CRITICAL: Changed from mediaUrls to mediaFiles
  };
});

    res.json(enriched);
  } catch (error) {
    console.error("Error fetching incidents:", error);
    res.status(500).json({ message: "Failed to fetch incidents" });
  }
});

  // Approve
  app.post("/api/incidents/:id/approve", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.updateIncidentApproval(id, "approved");
      res.json({ message: "Incident approved successfully", id });
    } catch (error) {
      console.error("Error approving incident:", error);
      res.status(500).json({ message: "Failed to approve incident" });
    }
  });

  // Quick approve
  app.get("/api/admin/approve/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.updateIncidentApproval(id, "approved");
      res.json({
        success: true,
        message: `Incident ${id} approved successfully`,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Error approving incident:", error);
      res.status(500).json({ error: "Failed to approve incident" });
    }
  });

  // Reject
  app.post("/api/incidents/:id/reject", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.updateIncidentApproval(id, "rejected");
      res.json({ message: "Incident rejected successfully" });
    } catch (error) {
      console.error("Error rejecting incident:", error);
      res.status(500).json({ message: "Failed to reject incident" });
    }
  });

  // Delete
  app.delete("/api/incidents/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.deleteIncident(id);
      res.json({ message: "Incident deleted successfully" });
    } catch (error) {
      console.error("Error deleting incident:", error);
      res.status(500).json({ message: "Failed to delete incident" });
    }
  });

  // Short share link -> redirect to the incident's primary media file (SAS URL)

// app.get("/v/:id", (req, res) => {
//   // We don't even need to look up the incident here
//   // Just serve React SPA, let client handle modal opening
//   res.sendFile(path.join(__dirname, "../public/index.html"));
// });

  // Date range
  app.get("/api/incidents/date-range", async (req: Request, res: Response) => {
    try {
      const { startDate, endDate } = req.query;
      if (!startDate || !endDate) {
        return res
          .status(400)
          .json({ message: "Start date and end date are required" });
      }

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return res.status(400).json({ message: "Invalid date format" });
      }

      const incidents = await storage.getIncidentsByDateRange(start, end);
      res.json(incidents);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch incidents by date range" });
    }
  });

  // Severity filter
  app.get("/api/incidents/severity", async (req: Request, res: Response) => {
    try {
      const { severities } = req.query;
      const severityArray = severities ? (severities as string).split(",") : [];
      const incidents = await storage.getIncidentsBySeverity(severityArray);
      res.json(incidents);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch incidents by severity" });
    }
  });

  // Search by location
  app.get("/api/incidents/search", async (req: Request, res: Response) => {
    try {
      const { query } = req.query;
      if (!query) {
        return res.status(400).json({ message: "Search query is required" });
      }
      const incidents = await storage.searchIncidentsByLocation(query as string);
      res.json(incidents);
    } catch (error) {
      res.status(500).json({ message: "Failed to search incidents" });
    }
  });

  // ---------------------------
  // Legacy local upload (kept)
  // ---------------------------
  app.post("/api/upload", upload.array("files", 10), async (req: Request, res: Response) => {
    try {
      if (!req.files || !Array.isArray(req.files)) {
        return res.status(400).json({ message: "No files uploaded" });
      }
      const fileUrls = req.files.map((file) => `/uploads/${file.filename}`);
      res.json({ message: "Files uploaded successfully", files: fileUrls });
    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({ message: "Upload failed" });
    }
  });

  // ---------------------------
  // Media incidents (write to media_incidents table as PENDING)
  // Store ONLY the blob filename(s) in mediaFiles (not full URL)
  // ---------------------------
  app.post("/api/media-incidents", async (req: Request, res: Response) => {
    try {
      const parsed = insertMediaIncidentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors });
      }

      // Ensure we only store filenames in mediaFiles
      const normalizedMediaFiles = (parsed.data.mediaFiles || []).map((m) =>
        m.startsWith("http") ? (m.split("/").pop() || m) : m
      );

      const payload = {
        id: crypto.randomUUID(),
        title: parsed.data.title,
        location: parsed.data.location,
        incidentDate: new Date(parsed.data.incidentDate || Date.now()), // ✅ safe default
        incidentTime: parsed.data.incidentTime ?? "Unknown",
        incidentType: parsed.data.incidentType ?? "verbal",
        severity: parsed.data.severity ?? "medium",
        mediaFiles: parsed.data.mediaFiles,
        status: "pending",              // ✅ explicitly set
        createdAt: new Date(),          // ✅ add timestamp like other routes
      };


      const [incident] = await db
        .insert(mediaIncidents)
        .values(payload as any)
        .returning();

      res.status(201).json({ message: "Media incident stored", incident });
    } catch (error) {
      console.error("Failed to create media incident:", error);
      res.status(500).json({ error: "Failed to create media incident" });
    }
  });

  // ---------------------------
  // Direct Azure upload → pending container (returns pendingUrl)
  // Frontend extracts blobName from pendingUrl and then posts metadata
  // ---------------------------
  const memoryUpload = multer({ storage: multer.memoryStorage() });
  app.post(
    "/api/objects/upload",
    memoryUpload.single("file"),
    async (req: Request, res: Response) => {
      try {
        if (!req.file) return res.status(400).send({ error: "No file uploaded" });

        const pendingContainer = blobService.getContainerClient(PENDING_CONTAINER);
        await pendingContainer.createIfNotExists();

        const blobName = `${Date.now()}-${req.file.originalname}`;
        const pendingBlob = pendingContainer.getBlockBlobClient(blobName);

        const contentType = req.file.mimetype || "video/webm";
        await pendingBlob.upload(req.file.buffer, req.file.size, {
          blobHTTPHeaders: { blobContentType: contentType },
        });

        res.status(200).json({
          success: true,
          pendingUrl: pendingBlob.url,           // e.g. https://.../pending-incidents/<blobName>
          storageKey: `${PENDING_CONTAINER}/${blobName}`,
        });
      } catch (error: any) {
        console.error("❌ Azure upload error:", error.message || error);
        res.status(500).send({ error: "Failed to upload file" });
      }
    }
  );

  // ---------------------------
  // Admin: list pending media (joined with DB fields) as blob cards
  // Admin UI expects: { blobs: [{ name, url, title, location, ... }] }
  // We construct the SAS URL here using the ENV token.
  // ---------------------------
  app.get("/api/admin/media/pending", async (_req, res) => {
    try {
      // read pending rows
      const rows = await db
        .select()
        .from(mediaIncidents)
        .where(sql`${mediaIncidents.status} = 'pending'`);

      const blobs = rows.flatMap((row) =>
        (row.mediaFiles ?? []).map((fileOrName) => {
          const filename = (fileOrName || "").split("/").pop() || fileOrName;
          const sasUrl = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PENDING_CONTAINER}/${encodeURIComponent(
            filename
          )}?${PENDING_SAS_TOKEN}`;

          return {
            name: filename,         // raw filename (for approve/reject)
            url: sasUrl,            // playable SAS URL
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
    } catch (error: any) {
      console.error("❌ Failed to fetch pending media:", error.message || error);
      res.status(500).json({ error: "Failed to fetch pending media files" });
    }
  });

  // ---------------------------
  // Admin: publish pending media → public container & insert approved incident
  // We use existing flow; defaults set to match your YouTube/video route:
  // description = title, allowContact = "no", contactEmail = null
  // ---------------------------
  app.put("/api/admin/media/publish", async (req: Request, res: Response) => {
    try {
      const {
        blobName,
        title,
        location,
        incidentDate,
        incidentTime,
        incidentType,
        severity,
      } = req.body;

      if (!blobName || !title || !location) {
        return res.status(400).send({ error: "Missing required fields" });
      }

      // 1) copy from pending → public
      const pendingContainer = blobService.getContainerClient(PENDING_CONTAINER);
      const publicContainer = blobService.getContainerClient(PUBLIC_CONTAINER);
      await publicContainer.createIfNotExists();

      const sourceBlob = pendingContainer.getBlockBlobClient(blobName);
      if (!(await sourceBlob.exists())) {
        return res.status(404).send({ error: "Blob not found in pending container" });
      }

      const destBlob = publicContainer.getBlockBlobClient(blobName);
      const poller = await destBlob.beginCopyFromURL(sourceBlob.url);
      await poller.pollUntilDone();
      await sourceBlob.delete();

      // public SAS URL (append provided token)
      const publicUrl = `${destBlob.url}?${PUBLISHED_SAS_TOKEN}`;

      // 2) (Optional) geocode for map pin; if fails, fall back to (0,0)
      let lat = 0;
      let lng = 0;
      try {
        const geo = await fetch(
          `https://atlas.microsoft.com/search/address/json?api-version=1.0&subscription-key=${process.env.AZURE_MAPS_KEY}&query=${encodeURIComponent(
            location
          )}&limit=1`
        );
        if (geo.ok) {
          const j = await geo.json();
          const first = j.results?.[0];
          if (first?.position) {
            lat = first.position.lat ?? 0;
            lng = first.position.lon ?? 0;
          }
        }
      } catch (e) {
        console.warn("⚠️ Geocoding failed, using fallback (0,0)");
      }

      // 3) Build InsertIncident payload consistent with your main flow
      const dateObj = incidentDate ? new Date(incidentDate) : new Date();
      const payload = {
        title,
        description: title, // match your YouTube path
        location,
        latitude: lat,
        longitude: lng,
        incidentType: (incidentType ?? "verbal") as any,
        severity: (severity ?? "medium") as any,
        incidentDate: toISODateString(dateObj),
        incidentTime: (incidentTime ?? "Unknown") as any,
        allowContact: "no" as const,
        mediaFiles: [publicUrl],
      };

      // Validate with your schema to stay consistent
      const result = insertIncidentSchema.safeParse(payload);
      if (!result.success) {
        const error = fromZodError(result.error);
        return res.status(400).json({ message: error.toString() });
      }

      const createdIncident = await storage.createIncident(result.data);

      // 4) Clean up the pending record row(s) that referenced this filename
      await db.execute(
        sql`DELETE FROM ${mediaIncidents} WHERE ${mediaIncidents.mediaFiles}::text LIKE ${`%${blobName}%`}`
      );

      res.json({
        success: true,
        publicUrl,
        createdIncident,
      });
    } catch (error: any) {
      console.error("❌ Failed to publish media:", error.message || error);
      res.status(500).send({ error: "Failed to publish media" });
    }
  });

  // ---------------------------
  // Admin: reject pending media (delete blob + delete DB row containing filename)
  // ---------------------------
  app.delete("/api/admin/media/pending/:blobName", async (req, res) => {
    try {
      const blobName = decodeURIComponent(req.params.blobName);

      // 1) Delete blob from Azure
      const container = blobService.getContainerClient(PENDING_CONTAINER);
      const blob = container.getBlockBlobClient(blobName);
      await blob.deleteIfExists();

      // 2) Delete DB row(s) that contain this filename
      await db.execute(
        sql`DELETE FROM ${mediaIncidents} WHERE ${mediaIncidents.mediaFiles}::text LIKE ${`%${blobName}%`}`
      );

      res.json({ success: true, message: `Deleted ${blobName} from blob + DB` });
    } catch (error: any) {
      console.error("❌ delete pending failed:", error.message || error);
      res.status(500).json({ error: "Failed to delete pending media" });
    }
  });

  app.delete("/api/admin/media/public/:blobName", async (req, res) => {
  try {
    const blobName = decodeURIComponent(req.params.blobName);
    const container = blobService.getContainerClient(process.env.PUBLIC_CONTAINER || "public-incidents");
    const blob = container.getBlockBlobClient(blobName);
    const deleted = await blob.deleteIfExists();
    res.json({ success: true, message: deleted ? `Public media '${blobName}' deleted.` : `Blob '${blobName}' not found.` });
  } catch (e: any) {
    console.error("❌ delete public failed:", e.message || e);
    res.status(500).json({ error: "Failed to delete public media" });
  }
});


  // ---------------------------
  // Minimal incident share page (unchanged)
  // ---------------------------
  app.get("/incident/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const incidents = await storage.getApprovedIncidents();
      const incident = incidents.find((i) => i.id === id);

      if (!incident) {
        return res
          .status(404)
          .send(
            `<!DOCTYPE html><html><head><title>Incident Not Found</title></head><body><h1>Incident Not Found</h1></body></html>`
          );
      }

      res.send(
        `<!DOCTYPE html><html><head><title>${incident.title}</title></head><body><h1>${incident.title}</h1><p>${incident.description}</p></body></html>`
      );
    } catch (error) {
      console.error("Error serving incident:", error);
      res.status(500).send("Internal server error");
    }
  });

  // ---------------------------
  // New incidents (manual form) – unchanged
  // ---------------------------
  app.post(
    "/api/incidents",
    submitLimiter,
    validateIncidentInput,
    async (req: Request, res: Response) => {
      try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
          return res.status(400).json({
            message: "Validation failed",
            errors: errors.array().map((err) => `${(err as any).path || (err as any).param}: ${err.msg}`),
          });
        }

        const result = insertIncidentSchema.safeParse(req.body);
        if (!result.success) {
          const error = fromZodError(result.error);
          return res.status(400).json({ message: error.toString() });
        }

        const suspiciousPatterns = [
          /\b(viagra|casino|lottery|winner|congratulations)\b/i,
          /\b(click here|urgent|act now)\b/i,
          /\$\$\$|\b\d+\$\b/g,
        ];
        const textContent = `${result.data.title} ${result.data.description} ${result.data.location}`;
        if (suspiciousPatterns.some((p) => p.test(textContent))) {
          return res.status(400).json({
            message: "Content appears to be spam or inappropriate.",
          });
        }

        const incident = await storage.createIncident(result.data);
        res.status(201).json({
          message:
            "Incident reported successfully. It will be reviewed before publication.",
          id: incident.id,
          shareableUrl: incident.shareableUrl,
        });
      } catch (error) {
        console.error("Error creating incident:", error);
        res.status(500).json({ message: "Failed to create incident" });
      }
    }
  );

  // ---------------------------
  // Mount other route groups
  // ---------------------------
  app.use(
  session({
    secret: process.env.SESSION_SECRET || "fallback_secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production", // cookie only over HTTPS in prod
      httpOnly: true,
      maxAge: 1000 * 60 * 60, // 1 hour
    },
  })
);

  app.use("/api/social", socialRoutes);
  app.use("/api/sentiment", sentimentRoutes);
  app.use("/api/email", emailRoutes);
  // Auth endpoints (login, callback, me, logout)
app.use("/api/auth", authRouter);

  setupUserSubmissionRoutes(app);

  const { setupGDPRRoutes } = await import("./gdpr-routes");
  setupGDPRRoutes(app);

  app.use(contactRoutes);

  // If you also use separate admin-routes elsewhere, you can still mount them,
  // but this file already provides the admin endpoints needed by Admin UI.
function requireAuth(req: any, res: Response, next: NextFunction) {
  console.log("🔐 requireAuth (routes.ts):", {
    isAuthenticated: req.session?.isAuthenticated,
    hasUser: !!req.session?.user,
    roles: req.session?.user?.roles
  });

  if (!req.session?.isAuthenticated || !req.session?.user) {
    console.error("❌ Auth failed");
    return res.status(401).json({ error: "Unauthorized" });
  }
  
  // ✅ Copy session.user to req.user for downstream routes
  req.user = req.session.user;
  
  console.log("✅ Auth passed:", req.user.email);
  next();
}


const { adminRoutes } = await import("./admin-routes");
app.use("/api/admin", requireAuth, adminRoutes);


  app.use("/api/geocode", geocodeRouter);
  registerYouTubeRoutes(app);

  const httpServer = createServer(app);
  return httpServer;
}
