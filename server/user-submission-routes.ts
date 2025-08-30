import { Request, Response, Express } from "express";
import { body, validationResult } from "express-validator";
import { storage } from "./storage";
// AI approval is handled in storage.createIncident
import type { InsertIncident } from "@shared/schema";

export function setupUserSubmissionRoutes(app: Express) {
  
  // User-submitted social media URL processing (legacy endpoint)
  app.post("/api/social/submit", [
    body('url').isURL().withMessage('Valid URL is required'),
    body('description').optional().isString().isLength({ min: 10, max: 1000 }),
    body('submitterEmail').optional().isEmail(),
  ], async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ 
          success: false, 
          errors: errors.array() 
        });
      }

      const { url, description, submitterEmail } = req.body;

      // Extract social media incident from URL
      const extractedIncident = await extractIncidentFromSocialURL(url, description);
      
      if (!extractedIncident) {
        return res.status(400).json({
          success: false,
          message: "Unable to extract incident information from provided URL"
        });
      }

      // Create incident with AI auto-approval
      const insertIncident: InsertIncident = {
        ...extractedIncident,
        contactEmail: submitterEmail || null,
        allowContact: submitterEmail ? 'yes' : 'no'
      };

      const savedIncident = await storage.createIncident(insertIncident);
      
      const approvalStatus = savedIncident.isApproved === 'approved' ? 'automatically approved' : 'sent for admin review';
      
      res.json({
        success: true,
        message: `Social media incident successfully submitted and ${approvalStatus}`,
        incidentId: savedIncident.id,
        status: savedIncident.isApproved
      });

    } catch (error) {
      console.error("Error processing social media submission:", error);
      res.status(500).json({ 
        success: false, 
        message: "Failed to process submission" 
      });
    }
  });

  // User-submitted social media URL processing (main endpoint expected by frontend)
  app.post("/api/user-submission/submit-post", [
    body('postUrl').isURL().withMessage('Valid URL is required'),
    body('additionalContext').optional().isString().isLength({ min: 1, max: 1000 }),
    // Skip email validation to allow empty strings
  ], async (req: Request, res: Response) => {
    try {
      console.log("Received submission data:", req.body);
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        console.log("Validation errors:", errors.array());
        return res.status(400).json({ 
          success: false, 
          errors: errors.array() 
        });
      }

      const { postUrl, additionalContext, submitterEmail } = req.body;

      // Check if we already have this incident
      const existingIncidents = await storage.getApprovedIncidents();
      const allIncidents = await storage.getAllIncidents();
      const allIncidentsList = [...existingIncidents, ...allIncidents];
      
      // Check if URL already exists in descriptions or media files
      const existingIncident = allIncidentsList.find(incident => 
        incident.description.includes(postUrl) || 
        (incident.mediaFiles && incident.mediaFiles.some(file => file.includes(postUrl)))
      );

      if (existingIncident) {
        return res.json({
          success: false,
          existingIncident: {
            id: existingIncident.id,
            title: existingIncident.title,
            location: existingIncident.location
          },
          message: "This post has already been processed and is in our database."
        });
      }

      // Extract social media incident from URL
      const extractedIncident = await extractIncidentFromSocialURL(postUrl, additionalContext);
      
      if (!extractedIncident) {
        return res.json({
          success: false,
          message: "Unable to extract incident information from provided URL"
        });
      }

      // Create incident with AI auto-approval
      const insertIncident: InsertIncident = {
        ...extractedIncident,
        description: `${extractedIncident.description}\n\nSource URL: ${postUrl}`,
        contactEmail: submitterEmail || null,
        allowContact: submitterEmail ? 'yes' : 'no'
      };

      const savedIncident = await storage.createIncident(insertIncident);
      
      res.json({
        success: true,
        message: `Post successfully processed and submitted for review`,
        incident: {
          id: savedIncident.id,
          title: savedIncident.title,
          location: savedIncident.location,
          severity: savedIncident.severity
        }
      });

    } catch (error) {
      console.error("Error processing social media submission:", error);
      res.status(500).json({ 
        success: false, 
        message: "Failed to process submission" 
      });
    }
  });

  // Get submission status
  app.get("/api/social/submission/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const incident = await storage.getIncidentById(id);
      
      if (!incident) {
        return res.status(404).json({ 
          success: false, 
          message: "Submission not found" 
        });
      }

      res.json({
        success: true,
        incident: {
          id: incident.id,
          title: incident.title,
          status: incident.isApproved,
          submittedAt: incident.createdAt
        }
      });

    } catch (error) {
      console.error("Error fetching submission status:", error);
      res.status(500).json({ 
        success: false, 
        message: "Failed to fetch submission status" 
      });
    }
  });
}

async function extractIncidentFromSocialURL(url: string, userDescription?: string): Promise<InsertIncident | null> {
  try {
    // Determine platform from URL
    let platform = 'unknown';
    if (url.includes('twitter.com') || url.includes('x.com')) platform = 'twitter';
    else if (url.includes('instagram.com')) platform = 'instagram';
    else if (url.includes('facebook.com')) platform = 'facebook';
    else if (url.includes('tiktok.com')) platform = 'tiktok';

    // For demo purposes, create a basic incident structure
    // In production, you'd scrape the actual content from the URL
    const title = userDescription ? 
      userDescription.substring(0, 100) + (userDescription.length > 100 ? '...' : '') :
      'Social media incident report';

    const description = userDescription || 
      `Incident reported via ${platform} post. Original URL: ${url}`;

    // Default to London coordinates if no location detected
    const incident: InsertIncident = {
      title,
      description,
      location: 'UK (location to be verified)',
      latitude: 51.5074,
      longitude: -0.1278,
      incidentType: 'online',
      severity: 'medium',
      incidentDate: new Date().toISOString().split('T')[0],
      incidentTime: undefined,
      contactEmail: undefined,
      allowContact: 'no',
      mediaFiles: []
    };

    return incident;

  } catch (error) {
    console.error('Error extracting incident from social URL:', error);
    return null;
  }
}