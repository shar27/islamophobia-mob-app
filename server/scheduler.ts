import cron from 'node-cron';
import { runScheduledScraping } from './social-scraper';
import { runSentimentMonitoring } from './sentiment-monitor';
import { emailService } from './email-service';

export class SocialMediaScheduler {
  private isRunning = false;

  start() {
    console.log('Starting social media scraping scheduler...');

    // Run sentiment monitoring every 5 minutes
    cron.schedule('*/5 * * * *', async () => {
      if (this.isRunning) {
        console.log('Previous sentiment monitoring job still running, skipping...');
        return;
      }

      this.isRunning = true;
      console.log('Running scheduled sentiment monitoring...');
      
      try {
        await runSentimentMonitoring();
        // Update last run timestamp for status display
        process.env.LAST_SCRAPE_RUN = new Date().toISOString();
      } catch (error) {
        console.error('Scheduled sentiment monitoring error:', error);
      } finally {
        this.isRunning = false;
      }
    });

    // Daily cleanup of old pending social media incidents (optional)
    cron.schedule('0 2 * * *', async () => {
      console.log('Running daily cleanup of old pending social media incidents...');
      // Implementation: Remove very old pending incidents from social media
      // to prevent database bloat from false positives
    });

    console.log('Sentiment monitoring scheduler started - running every 30 minutes');

    // Schedule daily email reports at 7:00 AM GMT
    cron.schedule('0 7 * * *', async () => {
      try {
        console.log('Sending daily incident report...');
        await emailService.sendDailyReport();
      } catch (error) {
        console.error('Failed to send daily report:', error);
      }
    });

    console.log('Daily email reporting scheduled for 7:00 AM GMT');
  }

  stop() {
    console.log('Stopping social media scraping scheduler...');
    // cron jobs will be stopped when process exits
  }
}

export const scheduler = new SocialMediaScheduler();