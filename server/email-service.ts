import sgMail from '@sendgrid/mail';
import { storage } from './storage';
import type { Incident } from '@shared/schema';

if (!process.env.SENDGRID_API_KEY) {
  throw new Error("SENDGRID_API_KEY environment variable must be set");
}

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

interface DailyReportData {
  totalIncidents: number;
  newIncidentsToday: number;
  incidentsByType: Record<string, number>;
  incidentsBySeverity: Record<string, number>;
  incidentsByLocation: Array<{ location: string; count: number }>;
  recentIncidents: Incident[];
}

export class EmailService {
  private readonly fromEmail = 'noreply@islamophobiauk.co.uk';
  private readonly reportRecipient = process.env.REPORT_EMAIL || 'admin@islamophobiauk.co.uk';

  generateCSV(incidents: Incident[]): string {
    const headers = [
      'ID',
      'Title', 
      'Description',
      'Location',
      'Incident Type',
      'Severity',
      'Incident Date',
      'Incident Time',
      'Latitude',
      'Longitude',
      'Contact Email',
      'Allow Contact',
      'Approval Status',
      'Created Date',
      'Shareable URL'
    ];
    
    const csvRows = [headers.join(',')];
    
    incidents.forEach(incident => {
      const row = [
        incident.id,
        `"${incident.title.replace(/"/g, '""')}"`,
        `"${incident.description.replace(/"/g, '""')}"`,
        `"${incident.location.replace(/"/g, '""')}"`,
        incident.incidentType,
        incident.severity,
        new Date(incident.incidentDate).toLocaleDateString('en-GB'),
        incident.incidentTime || '',
        incident.latitude.toString(),
        incident.longitude.toString(),
        incident.contactEmail || '',
        incident.allowContact,
        incident.isApproved,
        new Date(incident.createdAt).toLocaleDateString('en-GB'),
        incident.shareableUrl || ''
      ];
      csvRows.push(row.join(','));
    });
    
    return csvRows.join('\n');
  }

  async generateDailyReport(): Promise<DailyReportData> {
    const incidents = await storage.getIncidents();
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    
    // Filter incidents from today
    const newIncidentsToday = incidents.filter(incident => {
      const incidentDate = new Date(incident.incidentDate);
      return incidentDate >= todayStart;
    });

    // Calculate statistics
    const incidentsByType: Record<string, number> = {};
    const incidentsBySeverity: Record<string, number> = {};
    const locationCounts: Record<string, number> = {};

    incidents.forEach((incident: Incident) => {
      // Count by type
      incidentsByType[incident.incidentType] = (incidentsByType[incident.incidentType] || 0) + 1;
      
      // Count by severity
      incidentsBySeverity[incident.severity] = (incidentsBySeverity[incident.severity] || 0) + 1;
      
      // Count by location (city/area)
      const location = incident.location.split(',')[0].trim();
      locationCounts[location] = (locationCounts[location] || 0) + 1;
    });

    // Get top 10 locations
    const incidentsByLocation = Object.entries(locationCounts)
      .map(([location, count]) => ({ location, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Get recent incidents (last 7 days)
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const recentIncidents = incidents
      .filter((incident: Incident) => new Date(incident.incidentDate) >= weekAgo)
      .sort((a: Incident, b: Incident) => new Date(b.incidentDate).getTime() - new Date(a.incidentDate).getTime())
      .slice(0, 10);

    return {
      totalIncidents: incidents.length,
      newIncidentsToday: newIncidentsToday.length,
      incidentsByType,
      incidentsBySeverity,
      incidentsByLocation,
      recentIncidents
    };
  }

  generateEmailHTML(data: DailyReportData): string {
    const today = new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    return `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .header { background: #1d4ed8; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; }
        .stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin: 20px 0; }
        .stat-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; text-align: center; }
        .stat-number { font-size: 2em; font-weight: bold; color: #1d4ed8; }
        .stat-label { color: #64748b; font-size: 0.9em; }
        .section { margin: 30px 0; }
        .section h3 { color: #1e293b; border-bottom: 2px solid #1d4ed8; padding-bottom: 5px; }
        .incident-list { background: #f1f5f9; border-radius: 8px; padding: 15px; }
        .incident-item { border-bottom: 1px solid #cbd5e1; padding: 10px 0; }
        .incident-item:last-child { border-bottom: none; }
        .severity-high { color: #dc2626; font-weight: bold; }
        .severity-medium { color: #d97706; font-weight: bold; }
        .severity-low { color: #059669; font-weight: bold; }
        .footer { background: #f8fafc; padding: 20px; text-align: center; color: #64748b; font-size: 0.9em; }
        .cta-button { display: inline-block; background: #1d4ed8; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0; }
        table { width: 100%; border-collapse: collapse; margin: 15px 0; }
        th, td { padding: 8px; text-align: left; border-bottom: 1px solid #e2e8f0; }
        th { background: #f1f5f9; font-weight: bold; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Islamophobia UK - Daily Report</h1>
        <p>${today}</p>
    </div>
    
    <div class="content">
        <div class="stat-grid">
            <div class="stat-card">
                <div class="stat-number">${data.totalIncidents}</div>
                <div class="stat-label">Total Incidents</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${data.newIncidentsToday}</div>
                <div class="stat-label">New Today</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${data.incidentsBySeverity['high'] || 0}</div>
                <div class="stat-label">High Severity</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${data.incidentsBySeverity['medium'] || 0}</div>
                <div class="stat-label">Medium Severity</div>
            </div>
        </div>

        <div class="section">
            <h3>Incidents by Type</h3>
            <table>
                <tr><th>Type</th><th>Count</th></tr>
                ${Object.entries(data.incidentsByType)
                  .sort(([,a], [,b]) => b - a)
                  .map(([type, count]) => `<tr><td>${type.replace('_', ' ')}</td><td>${count}</td></tr>`)
                  .join('')}
            </table>
        </div>

        <div class="section">
            <h3>Top Affected Areas</h3>
            <table>
                <tr><th>Location</th><th>Incidents</th></tr>
                ${data.incidentsByLocation
                  .map(({ location, count }) => `<tr><td>${location}</td><td>${count}</td></tr>`)
                  .join('')}
            </table>
        </div>

        ${data.recentIncidents.length > 0 ? `
        <div class="section">
            <h3>Recent Incidents (Last 7 Days)</h3>
            <div class="incident-list">
                ${data.recentIncidents.slice(0, 5).map((incident: Incident) => `
                <div class="incident-item">
                    <strong>${incident.title}</strong>
                    <span class="severity-${incident.severity}">[${incident.severity.toUpperCase()}]</span>
                    <br>
                    <small>${incident.location} • ${new Date(incident.incidentDate).toLocaleDateString('en-GB')}</small>
                    <br>
                    <span style="color: #64748b;">${incident.description.length > 100 ? incident.description.substring(0, 100) + '...' : incident.description}</span>
                </div>
                `).join('')}
            </div>
        </div>
        ` : ''}

        <div style="text-align: center; margin: 30px 0;">
            <a href="https://islamophobiatracker.replit.app" class="cta-button">View Full Interactive Map</a>
        </div>
    </div>
    
    <div class="footer">
        <p>This automated report is generated daily by the Islamophobia UK system.</p>
        <p>Social media monitoring, news scanning, and police database integration active.</p>
        <p>Report generated on ${new Date().toLocaleString('en-GB')}</p>
    </div>
</body>
</html>
    `;
  }

  async sendDailyReport(): Promise<void> {
    try {
      console.log('Generating daily incident report...');
      const reportData = await this.generateDailyReport();
      const incidents = await storage.getIncidents();
      
      const emailHTML = this.generateEmailHTML(reportData);
      const csvContent = this.generateCSV(incidents);
      const today = new Date().toLocaleDateString('en-GB');
      const filename = `islamophobia-incidents-${new Date().toISOString().split('T')[0]}.csv`;
      
      // Convert CSV to base64 for email attachment
      const csvBase64 = Buffer.from(csvContent, 'utf8').toString('base64');
      
      const msg = {
        to: this.reportRecipient,
        from: this.fromEmail,
        subject: `Islamophobia UK Daily Report - ${today} (${reportData.newIncidentsToday} new incidents)`,
        html: emailHTML,
        text: `Daily Islamophobia Incident Report for ${today}
        
Total Incidents: ${reportData.totalIncidents}
New Today: ${reportData.newIncidentsToday}
High Severity: ${reportData.incidentsBySeverity['high'] || 0}
Medium Severity: ${reportData.incidentsBySeverity['medium'] || 0}
Low Severity: ${reportData.incidentsBySeverity['low'] || 0}

View the full interactive map at: https://islamophobiauk.co.uk

This is an automated report from the Islamophobia UK system.`,
        attachments: [
          {
            content: csvBase64,
            filename: filename,
            type: 'text/csv',
            disposition: 'attachment'
          }
        ]
      };

      await sgMail.send(msg);
      console.log(`Daily report sent successfully to ${this.reportRecipient}`);
      
      // Update last report timestamp
      process.env.LAST_REPORT_SENT = new Date().toISOString();
      
    } catch (error) {
      console.error('Failed to send daily report:', error);
      throw error;
    }
  }

  async sendTestReport(): Promise<void> {
    try {
      const reportData = await this.generateDailyReport();
      const incidents = await storage.getIncidents();
      const emailHTML = this.generateEmailHTML(reportData);
      const csvContent = this.generateCSV(incidents);
      const filename = `test-islamophobia-incidents-${new Date().toISOString().split('T')[0]}.csv`;
      
      // Convert CSV to base64 for email attachment
      const csvBase64 = Buffer.from(csvContent, 'utf8').toString('base64');
      
      const msg = {
        to: this.reportRecipient,
        from: this.fromEmail,
        subject: `[TEST] Islamophobia UK Daily Report - System Test`,
        html: emailHTML,
        text: `This is a test email to verify the daily reporting system is working correctly.
        
Total Incidents: ${reportData.totalIncidents}
New Today: ${reportData.newIncidentsToday}

The system is now configured to send you daily reports at 7:00 AM GMT with CSV attachment.

View the full interactive map at: https://islamophobiauk.co.uk`,
        attachments: [
          {
            content: csvBase64,
            filename: filename,
            type: 'text/csv',
            disposition: 'attachment'
          }
        ]
      };

      await sgMail.send(msg);
      console.log('Test report sent successfully');
      
    } catch (error) {
      console.error('Failed to send test report:', error);
      throw error;
    }
  }
}

export const emailService = new EmailService();