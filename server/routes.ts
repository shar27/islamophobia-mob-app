import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import rateLimit from "express-rate-limit";
import { body, validationResult } from "express-validator";
import multer from "multer";
import path from "path";
import crypto from "crypto";
import express from "express";
import fetch from "node-fetch";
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
import { generateBlobSASQueryParameters, BlobSASPermissions } from "@azure/storage-blob";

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

// Configure multer for file uploads
const upload = multer({
  dest: "uploads/",
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
    files: 10,
  },
  fileFilter: (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const allowedTypes =
      /jpeg|jpg|png|gif|mp4|mov|avi|webm|mp3|wav|m4a/;
    const extname = allowedTypes.test(
      path.extname(file.originalname).toLowerCase()
    );
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error("Only images, videos, and audio files are allowed"));
    }
  },
});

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

const credential = new StorageSharedKeyCredential(
  STORAGE_ACCOUNT,
  STORAGE_KEY
);
const blobService = new BlobServiceClient(
  `https://${STORAGE_ACCOUNT}.blob.core.windows.net`,
  credential
);

export async function registerRoutes(app: Express): Promise<Server> {
  // Specific rate limiter for incident submissions
  const submitLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 50,
    message: {
      message:
        "Too many incident submissions from this IP, please try again later.",
    },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // ✅ Updated: incidentTime now works like incidentType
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
  ];

  // Get all approved incidents
  app.get("/api/incidents", async (req: Request, res: Response) => {
    try {
      const incidents = await storage.getApprovedIncidents();
      console.log(`[DEBUG] API returning ${incidents.length} incidents`);
      console.log(
        `[DEBUG] First incident description sample: ${incidents[0]?.description?.substring(
          0,
          100
        )}...`
      );
      res.json(incidents);
    } catch (error) {
      console.error("Error fetching incidents:", error);
      res.status(500).json({ message: "Failed to fetch incidents" });
    }
  });

  // Get all incidents (for admin panel)
  app.get("/api/incidents/all", async (req: Request, res: Response) => {
    try {
      const incidents = await storage.getAllIncidents();
      res.json(incidents);
    } catch (error) {
      console.error("Error fetching all incidents:", error);
      res.status(500).json({ message: "Failed to fetch all incidents" });
    }
  });

  // Approve incident
  app.post(
    "/api/incidents/:id/approve",
    async (req: Request, res: Response) => {
      try {
        const { id } = req.params;
        await storage.updateIncidentApproval(id, "approved");
        res.json({ message: "Incident approved successfully", id });
      } catch (error) {
        console.error("Error approving incident:", error);
        res.status(500).json({ message: "Failed to approve incident" });
      }
    }
  );

  // Quick approval endpoint
  app.get(
    "/api/admin/approve/:id",
    async (req: Request, res: Response) => {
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
    }
  );

  // Reject incident
  app.post(
    "/api/incidents/:id/reject",
    async (req: Request, res: Response) => {
      try {
        const { id } = req.params;
        await storage.updateIncidentApproval(id, "rejected");
        res.json({ message: "Incident rejected successfully" });
      } catch (error) {
        console.error("Error rejecting incident:", error);
        res.status(500).json({ message: "Failed to reject incident" });
      }
    }
  );

  // Delete incident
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

  // Get incidents by date range
  app.get(
    "/api/incidents/date-range",
    async (req: Request, res: Response) => {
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
        res
          .status(500)
          .json({ message: "Failed to fetch incidents by date range" });
      }
    }
  );

  // Get incidents by severity
  app.get(
    "/api/incidents/severity",
    async (req: Request, res: Response) => {
      try {
        const { severities } = req.query;
        const severityArray = severities
          ? (severities as string).split(",")
          : [];
        const incidents = await storage.getIncidentsBySeverity(severityArray);
        res.json(incidents);
      } catch (error) {
        res
          .status(500)
          .json({ message: "Failed to fetch incidents by severity" });
      }
    }
  );

  // Search incidents by location
  app.get("/api/incidents/search", async (req: Request, res: Response) => {
    try {
      const { query } = req.query;
      if (!query) {
        return res.status(400).json({ message: "Search query is required" });
      }

      const incidents = await storage.searchIncidentsByLocation(
        query as string
      );
      res.json(incidents);
    } catch (error) {
      res.status(500).json({ message: "Failed to search incidents" });
    }
  });

  // Upload media files to local disk (kept if you need)
  app.post(
    "/api/upload",
    upload.array("files", 10),
    async (req: Request, res: Response) => {
      try {
        if (!req.files || !Array.isArray(req.files)) {
          return res.status(400).json({ message: "No files uploaded" });
        }

        const fileUrls = req.files.map((file) => `/uploads/${file.filename}`);
        res.json({
          message: "Files uploaded successfully",
          files: fileUrls,
        });
      } catch (error) {
        console.error("Upload error:", error);
        res.status(500).json({ message: "Upload failed" });
      }
    }
  );

  // ✅ Media incidents — write to isolated table
  app.post("/api/media-incidents", async (req: Request, res: Response) => {
    try {
      const parsed = insertMediaIncidentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors });
      }

      // Ensure id and timestamp coercion
      const payload = {
        id: crypto.randomUUID(),
        title: parsed.data.title,
        location: parsed.data.location,
        incidentDate: new Date(parsed.data.incidentDate),
        incidentTime: parsed.data.incidentTime,
        incidentType: parsed.data.incidentType,
        severity: parsed.data.severity,
        mediaFiles: parsed.data.mediaFiles,
        // status defaults to "pending"
      };

      const [incident] = await db
        .insert(mediaIncidents)
        .values(payload)
        .returning();

      res.status(201).json({ message: "Media incident stored", incident });
    } catch (error) {
      console.error("Failed to create media incident:", error);
      res.status(500).json({ error: "Failed to create media incident" });
    }
  });

  // ✅ Azure Blob Storage Upload Route (→ pending container)
  const memoryUpload = multer({ storage: multer.memoryStorage() });

  app.post(
    "/api/objects/upload",
    memoryUpload.single("file"),
    async (req: Request, res: Response) => {
      try {
        if (!req.file)
          return res.status(400).send({ error: "No file uploaded" });

        const pendingContainer =
          blobService.getContainerClient(PENDING_CONTAINER);
        await pendingContainer.createIfNotExists();

        const blobName = `${Date.now()}-${req.file.originalname}`;
        const pendingBlob = pendingContainer.getBlockBlobClient(blobName);

        const contentType = req.file.mimetype || "video/webm";

        await pendingBlob.upload(req.file.buffer, req.file.size, {
          blobHTTPHeaders: { blobContentType: contentType },
        });

        res.status(200).json({
          success: true,
          pendingUrl: pendingBlob.url,
          storageKey: `${PENDING_CONTAINER}/${blobName}`,
        });

      } catch (error: any) {
        console.error("❌ Azure upload error:", error.message || error);
        res.status(500).send({ error: "Failed to upload file" });
      }
    }
  );

  // ✅ Admin route: publish pending media → public container
  app.put("/api/admin/media/publish", async (req: Request, res: Response) => {
    try {
      const { blobName } = req.body as { blobName?: string };
      if (!blobName)
        return res.status(400).send({ error: "blobName is required" });

      const pendingContainer =
        blobService.getContainerClient(PENDING_CONTAINER);
      const publicContainer = blobService.getContainerClient(PUBLIC_CONTAINER);

      const sourceBlob = pendingContainer.getBlockBlobClient(blobName);
      if (!(await sourceBlob.exists())) {
        return res
          .status(404)
          .send({ error: "Blob not found in pending container" });
      }

      const destBlob = publicContainer.getBlockBlobClient(blobName);
      console.log(`🚀 Publishing blob: ${blobName}`);

      const poller = await destBlob.beginCopyFromURL(sourceBlob.url);
      await poller.pollUntilDone();
      await sourceBlob.delete();

      res.send({
        success: true,
        publicUrl: destBlob.url,
      });
    } catch (error: any) {
      console.error("❌ Failed to publish blob:", error.message || error);
      res.status(500).send({ error: "Failed to publish media" });
    }
  });

  // List all pending blobs
  // ✅ Admin route: List pending media blobs
  app.get("/api/admin/pending-media", async (req, res) => {
  try {
    const containerClient = blobService.getContainerClient(PENDING_CONTAINER);
    const blobs = [];
    const sasExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    for await (const blob of containerClient.listBlobsFlat()) {
      const blobClient = containerClient.getBlobClient(blob.name);

      // Generate SAS for this blob
      const sas = generateBlobSASQueryParameters({
        containerName: PENDING_CONTAINER,
        blobName: blob.name,
        permissions: BlobSASPermissions.parse("r"), // read-only
        startsOn: new Date(),
        expiresOn: sasExpiry,
      }, credential).toString();

      blobs.push({
        name: blob.name,
        sasUrl: `${blobClient.url}?${sas}`,
      });
    }

    res.json(blobs);
  } catch (error) {
    console.error("Failed to list pending media:", error);
    res.status(500).json({ error: "Failed to fetch pending media" });
  }
});


  // Reject (delete) a pending blob
  app.delete("/api/admin/media/pending/:blobName", async (req: Request, res: Response) => {
    try {
      const blobName = decodeURIComponent(req.params.blobName);
      const container = blobService.getContainerClient(PENDING_CONTAINER);
      const blob = container.getBlockBlobClient(blobName);
      await blob.deleteIfExists();
      res.json({ success: true });
    } catch (e: any) {
      console.error("❌ delete pending failed:", e.message || e);
      res.status(500).json({ error: "Failed to delete pending media" });
    }
  });


  // Get incident by ID for sharing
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

  // Create new incident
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
            errors: errors
              .array()
              .map(
                (err) =>
                  `${(err as any).path || (err as any).param}: ${err.msg}`
              ),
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

  app.use("/api/social", socialRoutes);
  app.use("/api/sentiment", sentimentRoutes);
  app.use("/api/email", emailRoutes);
  setupUserSubmissionRoutes(app);

  const { setupGDPRRoutes } = await import("./gdpr-routes");
  setupGDPRRoutes(app);

  app.use(contactRoutes);
  const { adminRoutes } = await import("./admin-routes");
  app.use("/api/admin", adminRoutes);
  app.use("/api/geocode", geocodeRouter);

  registerYouTubeRoutes(app);

  const httpServer = createServer(app);
  return httpServer;
}
