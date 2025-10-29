import cron from 'node-cron';
import { runSentimentMonitoring } from './sentiment-monitor';
import { emailService } from './email-service';

export class SocialMediaScheduler {
  private isRunning = false;

  start() {
    console.log('Starting social media scraping scheduler...');

    // ✅ OPTIMIZED FOR FREE TIER: Run every 20 minutes (not every 5)
    // Free tier allows 1 request per 15 min, so 20 min gives safe buffer
    // This rotates through all 15 search terms = 1 complete cycle every 5 hours
    cron.schedule('*/20 * * * *', async () => {
      if (this.isRunning) {
        console.log('Previous sentiment monitoring job still running, skipping...');
        return;
      }

      this.isRunning = true;
      console.log('🔄 Running scheduled sentiment monitoring (Twitter API Free Tier)...');
      
      try {
        await runSentimentMonitoring();
        process.env.LAST_SCRAPE_RUN = new Date().toISOString();
      } catch (error) {
        console.error('Scheduled sentiment monitoring error:', error);
      } finally {
        this.isRunning = false;
      }
    });

    // Daily cleanup of old pending social media incidents
    cron.schedule('0 2 * * *', async () => {
      console.log('Running daily cleanup of old pending social media incidents...');
      // Implementation: Remove very old pending incidents from social media
    });

    console.log('✅ Sentiment monitoring scheduler started');
    console.log('📍 Running every 20 minutes (optimized for Twitter API Free Tier)');
    console.log('📍 Rotates through 15 search terms = 1 complete cycle every 5 hours');

    // Schedule daily email reports at 7:00 AM GMT
    cron.schedule('0 7 * * *', async () => {
      try {
        console.log('Sending daily incident report...');
        await emailService.sendDailyReport();
      } catch (error) {
        console.error('Failed to send daily report:', error);
      }
    });

    console.log('✅ Daily email reporting scheduled for 7:00 AM GMT');
  }

  stop() {
    console.log('Stopping social media scraping scheduler...');
  }
}

export const scheduler = new SocialMediaScheduler();