import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import rateLimit from "express-rate-limit";
import { body, validationResult } from "express-validator";
import multer from "multer";
import path from "path";
import { storage } from "./storage";
import { insertIncidentSchema } from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import socialRoutes from "./social-routes";
import sentimentRoutes from "./sentiment-routes";
import emailRoutes from "./email-routes";
import { setupUserSubmissionRoutes } from "./user-submission-routes";
import contactRoutes from "./contact-routes";
import { registerYouTubeRoutes } from "./youtube-routes";

// Configure multer for file uploads
const upload = multer({
  dest: 'uploads/',
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
    files: 10 // Maximum 10 files
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|mp4|mov|avi|webm|mp3|wav|m4a/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only images, videos, and audio files are allowed'));
    }
  }
});

export async function registerRoutes(app: Express): Promise<Server> {
  // Specific rate limiter for incident submissions - more permissive for development
  const submitLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 50, // Increased limit for development/testing
    message: { message: "Too many incident submissions from this IP, please try again later." },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Input validation middleware
  const validateIncidentInput = [
    body('title').isLength({ min: 5, max: 200 }).trim().escape(),
    body('description').isLength({ min: 10, max: 2000 }).trim().escape(),
    body('location').isLength({ min: 2, max: 200 }).trim().escape(),
    body('incidentType').isIn(['verbal', 'physical', 'online', 'workplace', 'education', 'public', 'property', 'other']),
    body('severity').isIn(['low', 'medium', 'high']),
    body('incidentDate').isISO8601(),
    body('incidentTime').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    // Skip contactEmail validation here - handled by Zod
    body('allowContact').isIn(['yes', 'no']),
    body('latitude').isFloat({ min: -90, max: 90 }),
    body('longitude').isFloat({ min: -180, max: 180 }),
  ];

  // Get all approved incidents
  app.get("/api/incidents", async (req: Request, res: Response) => {
    try {
      const incidents = await storage.getApprovedIncidents();
      console.log(`[DEBUG] API returning ${incidents.length} incidents`);
      console.log(`[DEBUG] First incident description sample: ${incidents[0]?.description?.substring(0, 100)}...`);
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

  // Approve incident (simple endpoint)
  app.post("/api/incidents/:id/approve", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.updateIncidentApproval(id, 'approved');
      res.json({ message: "Incident approved successfully", id });
    } catch (error) {
      console.error("Error approving incident:", error);
      res.status(500).json({ message: "Failed to approve incident" });
    }
  });

  // Quick approval endpoint for manual use
  app.get("/api/admin/approve/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.updateIncidentApproval(id, 'approved');
      res.json({ 
        success: true, 
        message: `Incident ${id} approved successfully`,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error("Error approving incident:", error);
      res.status(500).json({ error: "Failed to approve incident" });
    }
  });

  // Reject incident
  app.post("/api/incidents/:id/reject", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.updateIncidentApproval(id, 'rejected');
      res.json({ message: "Incident rejected successfully" });
    } catch (error) {
      console.error("Error rejecting incident:", error);
      res.status(500).json({ message: "Failed to reject incident" });
    }
  });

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
  app.get("/api/incidents/date-range", async (req: Request, res: Response) => {
    try {
      const { startDate, endDate } = req.query;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "Start date and end date are required" });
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

  // Get incidents by severity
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

  // Search incidents by location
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

  // Upload media files
  app.post("/api/upload", upload.array('files', 10), async (req: Request, res: Response) => {
    try {
      if (!req.files || !Array.isArray(req.files)) {
        return res.status(400).json({ message: "No files uploaded" });
      }

      const fileUrls = req.files.map(file => `/uploads/${file.filename}`);
      res.json({ 
        message: "Files uploaded successfully",
        files: fileUrls 
      });
    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({ message: "Upload failed" });
    }
  });

  // Get incident by ID for sharing
  app.get("/incident/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const incidents = await storage.getApprovedIncidents();
      const incident = incidents.find(i => i.id === id);
      
      if (!incident) {
        return res.status(404).send(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Incident Not Found - Islamophobia UK | Official Anti-Muslim Incident Platform</title>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <meta name="description" content="Incident not found on Islamophobia UK platform. Report anti-Muslim incidents and view the official UK tracker for Islamophobia documentation." />
              <meta name="keywords" content="Islamophobia UK, incident not found, anti-muslim incidents, hate crime UK" />
            </head>
            <body style="font-family: system-ui; padding: 20px; text-align: center;">
              <h1>Incident Not Found</h1>
              <p>This incident may not be available or is still under review.</p>
              <a href="/" style="color: #2563eb;">← Back to Tracker</a>
            </body>
          </html>
        `);
      }

      // Serve shareable incident page
      res.send(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>${incident.title} - Islamophobia UK | Official Anti-Muslim Incident Report</title>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="description" content="Verified Islamophobia incident in ${incident.location}. ${incident.description.substring(0, 150)}... - Reported on Islamophobia UK, the official platform for anti-Muslim incident documentation." />
            <meta name="keywords" content="Islamophobia UK, ${incident.location}, anti-muslim incident, hate crime UK, ${incident.incidentType}, ${incident.severity} severity, British Muslims" />
            <meta property="og:title" content="Islamophobia UK Incident: ${incident.title}">
            <meta property="og:description" content="${incident.description.substring(0, 200)}... - Official incident report from Islamophobia UK platform">
            <meta property="og:url" content="${req.protocol}://${req.get('host')}/incident/${id}">
            <meta property="og:type" content="article">
            <meta property="og:site_name" content="Islamophobia UK" />
            <meta name="twitter:card" content="summary">
            <meta name="twitter:title" content="Islamophobia UK: ${incident.title}">
            <meta name="twitter:description" content="${incident.description.substring(0, 200)}...">
            <meta name="twitter:site" content="@IslamophobiaUK" />
            <style>
              body { font-family: system-ui; max-width: 800px; margin: 0 auto; padding: 20px; line-height: 1.6; }
              .severity { padding: 4px 8px; border-radius: 4px; color: white; font-size: 12px; }
              .severity.high { background: #dc2626; }
              .severity.medium { background: #ea580c; }
              .severity.low { background: #16a34a; }
              .cta { background: #2563eb; color: white; padding: 15px; border-radius: 8px; margin: 20px 0; text-align: center; }
              .cta a { color: white; text-decoration: none; font-weight: bold; }
            </style>
          </head>
          <body>
            <h1>Islamophobia UK - Official Incident Report</h1>
            <div style="margin: 20px 0;">
              <span class="severity ${incident.severity}">${incident.severity.toUpperCase()} SEVERITY</span>
            </div>
            <h2>${incident.title}</h2>
            <p><strong>Location:</strong> ${incident.location}</p>
            <p><strong>Date:</strong> ${new Date(incident.incidentDate).toLocaleDateString()}</p>
            <p>${incident.description}</p>
            
            <div class="cta">
              <a href="https://islamophobiauk.co.uk">Visit Islamophobia UK - Official Platform to Report Anti-Muslim Incidents</a>
            </div>
            
            <p style="font-size: 14px; color: #666;">
              This incident has been verified and approved for publication on Islamophobia UK. 
              Help combat anti-Muslim discrimination by visiting the official Islamophobia UK platform and reporting incidents you witness or experience across Britain.
            </p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("Error serving incident:", error);
      res.status(500).send("Internal server error");
    }
  });

  // Create new incident with enhanced security
  app.post("/api/incidents", submitLimiter, validateIncidentInput, async (req: Request, res: Response) => {
    try {
      // Check for validation errors
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        console.log('Express validation errors:', errors.array());
        console.log('Request body:', req.body);
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: errors.array().map(err => `${(err as any).path || (err as any).param || 'field'}: ${err.msg}`)
        });
      }

      // Additional Zod validation
      const result = insertIncidentSchema.safeParse(req.body);
      
      if (!result.success) {
        const error = fromZodError(result.error);
        return res.status(400).json({ message: error.toString() });
      }

      // Content filtering for potential spam or abuse
      const suspiciousPatterns = [
        /\b(viagra|casino|lottery|winner|congratulations)\b/i,
        /\b(click here|urgent|act now)\b/i,
        /\$\$\$|\b\d+\$\b/g // money patterns
      ];

      const textContent = `${result.data.title} ${result.data.description} ${result.data.location}`;
      if (suspiciousPatterns.some(pattern => pattern.test(textContent))) {
        return res.status(400).json({ 
          message: "Content appears to be spam or inappropriate. Please submit genuine incident reports only." 
        });
      }

      const incident = await storage.createIncident(result.data);
      
      // Don't return the full incident data to prevent data leakage
      res.status(201).json({ 
        message: "Incident reported successfully. It will be reviewed before publication.",
        id: incident.id,
        shareableUrl: incident.shareableUrl
      });
    } catch (error) {
      console.error("Error creating incident:", error);
      res.status(500).json({ message: "Failed to create incident" });
    }
  });

  // Object storage routes for media uploads
  const {
    ObjectStorageService,
    ObjectNotFoundError,
  } = await import("./objectStorage");

  // Serve private objects (videos and images)
  app.get("/objects/:objectPath(*)", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(
        req.path,
      );
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error accessing object:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Get upload URL for media files
  app.post("/api/objects/upload", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error("Error getting upload URL:", error);
      res.status(500).json({ error: "Failed to get upload URL" });
    }
  });

  // Set ACL policy for uploaded media
  app.put("/api/objects/set-policy", async (req, res) => {
    if (!req.body.mediaUrl) {
      return res.status(400).json({ error: "mediaUrl is required" });
    }

    try {
      const objectStorageService = new ObjectStorageService();
      const objectPath = objectStorageService.normalizeObjectEntityPath(
        req.body.mediaUrl,
      );

      res.status(200).json({
        objectPath: objectPath,
        message: "Media processed successfully"
      });
    } catch (error) {
      console.error("Error setting media policy:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Mount social media scraping routes
  app.use('/api/social', socialRoutes);
  
  // Mount sentiment monitoring routes  
  app.use('/api/sentiment', sentimentRoutes);
  
  app.use('/api/email', emailRoutes);
  setupUserSubmissionRoutes(app);
  
  // Import and setup GDPR compliance routes
  const { setupGDPRRoutes } = await import("./gdpr-routes");
  setupGDPRRoutes(app);
  
  app.use(contactRoutes);

  // Mount admin routes
  const { adminRoutes } = await import("./admin-routes");
  app.use('/api/admin', adminRoutes);

  // Setup YouTube proxy routes
  registerYouTubeRoutes(app);

  const httpServer = createServer(app);
  return httpServer;
}
