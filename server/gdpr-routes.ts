import { Request, Response, Express } from "express";
import { body, validationResult } from "express-validator";
import { storage } from "./storage";

export function setupGDPRRoutes(app: Express) {
  
  // GDPR Data Access Request (Article 15)
  app.post("/api/gdpr/access-request", [
    body('email').isEmail().withMessage('Valid email is required'),
    body('requestType').isIn(['access', 'delete', 'correct', 'restrict', 'object']).withMessage('Invalid request type'),
    body('description').isString().isLength({ min: 10, max: 1000 }).withMessage('Description required (10-1000 characters)')
  ], async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ 
          success: false, 
          errors: errors.array() 
        });
      }

      const { email, requestType, description } = req.body;

      // Log the GDPR request for compliance tracking
      console.log(`[GDPR-REQUEST] ${requestType.toUpperCase()} request from ${email}: ${description}`);

      // In a production system, you would:
      // 1. Verify the identity of the requester
      // 2. Search all systems for data related to this email
      // 3. Generate a comprehensive report
      // 4. Handle the specific request type

      switch (requestType) {
        case 'access':
          // Find all data associated with this email
          const userIncidents = await findUserDataByEmail(email);
          res.json({
            success: true,
            message: "Data access request received. We will compile your data and respond within 30 days.",
            requestId: generateRequestId(),
            dataFound: userIncidents.length > 0,
            summary: `Found ${userIncidents.length} incident reports associated with this email.`
          });
          break;

        case 'delete':
          res.json({
            success: true,
            message: "Data deletion request received. We will process your request and respond within 30 days. Note: Some data may be retained for legitimate interests (historical documentation).",
            requestId: generateRequestId()
          });
          break;

        case 'correct':
          res.json({
            success: true,
            message: "Data correction request received. Please provide specific details about what needs to be corrected. We will respond within 30 days.",
            requestId: generateRequestId()
          });
          break;

        case 'restrict':
          res.json({
            success: true,
            message: "Data processing restriction request received. We will review and respond within 30 days.",
            requestId: generateRequestId()
          });
          break;

        case 'object':
          res.json({
            success: true,
            message: "Processing objection received. We will review the legal basis for processing and respond within 30 days.",
            requestId: generateRequestId()
          });
          break;

        default:
          return res.status(400).json({
            success: false,
            message: "Invalid request type"
          });
      }

    } catch (error) {
      console.error("Error processing GDPR request:", error);
      res.status(500).json({ 
        success: false, 
        message: "Failed to process GDPR request" 
      });
    }
  });

  // Privacy Policy Endpoint
  app.get("/api/privacy-policy", (req: Request, res: Response) => {
    res.json({
      lastUpdated: "2025-08-27",
      version: "1.0",
      policyUrl: "/PRIVACY_POLICY.md",
      contactEmail: "shariq.ahmed731@googlemail.com",
      legalBasis: "legitimate_interest",
      dataRetention: {
        incidents: "indefinite_historical_documentation",
        personal_data: "as_required_by_retention_schedule",
        technical_logs: "12_months"
      },
      userRights: [
        "access",
        "rectification", 
        "erasure",
        "restriction",
        "portability",
        "objection"
      ],
      cookies: {
        essential: "required_for_functionality",
        analytics: "optional_user_consent",
        functional: "optional_user_consent"
      }
    });
  });

  // Cookie Consent Management
  app.post("/api/cookie-consent", [
    body('preferences').isObject().withMessage('Cookie preferences required'),
  ], (req: Request, res: Response) => {
    try {
      const { preferences } = req.body;
      
      // Validate cookie preferences structure
      const validPreferences = {
        essential: true, // Always required
        analytics: Boolean(preferences.analytics),
        functional: Boolean(preferences.functional)
      };

      // In production, you might store this server-side with a user ID
      // For now, we just acknowledge the preferences
      
      res.json({
        success: true,
        message: "Cookie preferences saved",
        preferences: validPreferences,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      console.error("Error saving cookie preferences:", error);
      res.status(500).json({ 
        success: false, 
        message: "Failed to save cookie preferences" 
      });
    }
  });

  // Data Breach Notification (for compliance tracking)
  app.post("/api/internal/data-breach", [
    body('description').isString().isLength({ min: 20 }).withMessage('Breach description required'),
    body('severity').isIn(['low', 'medium', 'high', 'critical']).withMessage('Valid severity required'),
    body('affectedData').isArray().withMessage('Affected data types required')
  ], async (req: Request, res: Response) => {
    try {
      // This endpoint would be used internally for compliance
      // In production, restrict access to admin only
      
      const { description, severity, affectedData } = req.body;
      
      console.log(`[DATA-BREACH] Severity: ${severity}, Description: ${description}, Affected: ${affectedData.join(', ')}`);
      
      // In production:
      // 1. Assess if notification to ICO is required (within 72 hours)
      // 2. Determine if individual notification is required
      // 3. Document the breach and response actions
      
      res.json({
        success: true,
        message: "Data breach logged for compliance review",
        requiresIcoNotification: severity === 'high' || severity === 'critical',
        requiresUserNotification: affectedData.includes('personal_identifiers'),
        deadline: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() // 72 hours
      });

    } catch (error) {
      console.error("Error logging data breach:", error);
      res.status(500).json({ 
        success: false, 
        message: "Failed to log data breach" 
      });
    }
  });
}

async function findUserDataByEmail(email: string) {
  try {
    // Search through all incidents for this email
    const allIncidents = await storage.getAllIncidents();
    const userIncidents = allIncidents.filter(incident => 
      incident.contactEmail && incident.contactEmail.toLowerCase() === email.toLowerCase()
    );
    
    return userIncidents;
  } catch (error) {
    console.error("Error finding user data:", error);
    return [];
  }
}

function generateRequestId(): string {
  return `GDPR-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}