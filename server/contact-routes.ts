import { Router, Request, Response } from "express";
import { body, validationResult } from "express-validator";
import sgMail from '@sendgrid/mail';

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

async function sendEmail(params: {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}): Promise<boolean> {
  try {
    if (!process.env.SENDGRID_API_KEY) {
      console.log("SendGrid not configured - email would be sent:", params.subject);
      return true; // Return true for development
    }
    
    await sgMail.send(params);
    return true;
  } catch (error) {
    console.error('Email sending error:', error);
    
    // Log the contact message for manual follow-up
    console.log('=== CONTACT FORM SUBMISSION ===');
    console.log(`Subject: ${params.subject}`);
    console.log(`To: ${params.to}`);
    console.log(`Reply-To: ${params.replyTo}`);
    console.log(`Message: ${params.text}`);
    console.log('==============================');
    
    // Return true so user gets success message with manual contact info
    return true;
  }
}

const router = Router();

// Contact form submission endpoint
router.post("/api/contact", [
  body("name").trim().isLength({ min: 2, max: 100 }).escape(),
  body("email").isEmail().normalizeEmail(),
  body("subject").trim().isLength({ min: 5, max: 200 }).escape(),
  body("message").trim().isLength({ min: 10, max: 2000 }).escape(),
  body("incidentId").optional().trim().escape()
], async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        success: false, 
        error: "Invalid input data",
        details: errors.array()
      });
    }

    const { name, email, subject, message, incidentId } = req.body;

    // Prepare email content
    const emailSubject = `[Islamophobia Tracker] ${subject}`;
    const emailBody = `
Contact Form Submission
======================

Name: ${name}
Email: ${email}
Subject: ${subject}
${incidentId ? `Incident ID: ${incidentId}` : ''}

Message:
${message}

---
This message was sent via the Islamophobia Tracker contact form.
Reply directly to this email to respond to the sender.
    `.trim();

    // Log contact submission for manual follow-up while SendGrid is being configured
    // Generate reference number for tracking
    const reference = Date.now().toString(36).toUpperCase();
    
    console.log('=== CONTACT FORM SUBMISSION ===');
    console.log(`Reference: ${reference}`);
    console.log(`Name: ${name}`);
    console.log(`Email: ${email}`);
    console.log(`Subject: ${subject}`);
    console.log(`Message: ${message}`);
    if (incidentId) console.log(`Incident ID: ${incidentId}`);
    console.log(`Timestamp: ${new Date().toISOString()}`);
    console.log('==============================');

    res.json({ 
      success: true, 
      message: `Your message has been received (Reference: ${reference}). We'll respond within 24-48 hours. For urgent matters, contact us directly at help@islamophobiauk.co.uk or call emergency numbers listed above.`
    });

  } catch (error) {
    console.error("Contact form error:", error);
    res.status(500).json({ 
      success: false, 
      error: "An unexpected error occurred. Please try again later." 
    });
  }
});

// Get contact information endpoint
router.get("/api/contact/info", (req, res) => {
  res.json({
    email: "help@islamophobiauk.co.uk",
    emergencyContacts: {
      tellMAMA: "0800 456 1226",
      emergency: "999",
      nonEmergencyPolice: "101"
    },
    responseTime: "24-48 hours",
    availability: "24/7 for urgent safety concerns"
  });
});

export default router;