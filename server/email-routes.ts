import express from 'express';
import rateLimit from 'express-rate-limit';
import { emailService } from './email-service';

const router = express.Router();

// Rate limiting for email endpoints
const emailLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 2, // 2 requests per hour
  message: { error: 'Too many email requests, try again later' },
});

// Send test report endpoint (for testing purposes)
router.post('/test-report', emailLimit, async (req, res) => {
  try {
    console.log('Sending test daily report...');
    await emailService.sendTestReport();
    
    res.json({
      success: true,
      message: 'Test report sent successfully'
    });
  } catch (error) {
    console.error('Test report error:', error);
    res.status(500).json({ 
      error: 'Failed to send test report',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Manual daily report endpoint
router.post('/daily-report', emailLimit, async (req, res) => {
  try {
    console.log('Sending manual daily report...');
    await emailService.sendDailyReport();
    
    res.json({
      success: true,
      message: 'Daily report sent successfully'
    });
  } catch (error) {
    console.error('Daily report error:', error);
    res.status(500).json({ 
      error: 'Failed to send daily report',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});



// Get email report status
router.get('/status', async (req, res) => {
  try {
    const reportData = await emailService.generateDailyReport();
    
    res.json({
      lastReportSent: process.env.LAST_REPORT_SENT || 'Never',
      scheduledTime: '7:00 AM GMT daily',
      reportRecipient: 'Configured recipient',
      todayStats: {
        totalIncidents: reportData.totalIncidents,
        newToday: reportData.newIncidentsToday,
        highSeverity: reportData.incidentsBySeverity['high'] || 0
      }
    });
  } catch (error) {
    console.error('Email status error:', error);
    res.status(500).json({ 
      error: 'Failed to get email status',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;