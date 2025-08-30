import { Router } from 'express';
import { SocialMediaScraper, runScheduledScraping } from './social-scraper';
import rateLimit from 'express-rate-limit';

const router = Router();

// Rate limiting for social media endpoints
const socialMediaLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 requests per hour
  message: { error: 'Too many social media scraping requests, try again later' },
});

// Internal endpoint for automatic scraping (not exposed to frontend)
router.post('/internal/scrape', async (req, res) => {
  try {
    console.log('Automatic social media scraping triggered');
    
    const scraper = new SocialMediaScraper();
    const incidents = await scraper.scrapeAllPlatforms();
    await scraper.saveIncidentsToDatabase(incidents);

    // Update environment variables for status tracking
    process.env.LAST_SCRAPE_RUN = new Date().toISOString();
    process.env.DAILY_INCIDENTS_COLLECTED = incidents.length.toString();

    res.json({
      success: true,
      message: `Social media monitoring completed. Found ${incidents.length} incidents.`,
      incidentsFound: incidents.length
    });
  } catch (error) {
    console.error('Automatic scraping error:', error);
    res.status(500).json({ 
      error: 'Social media monitoring failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get social media monitoring status
router.get('/status', async (req, res) => {
  try {
    // Get real data from database instead of env variables
    const { db } = await import('./db');
    const { sentimentPosts } = await import('@shared/schema');
    
    // Get total tweets count
    const totalTweets = await db.select().from(sentimentPosts);
    
    // Get tweets from today based on actual tweet timestamp (not when inserted)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTweets = totalTweets.filter(tweet => {
      const tweetDate = new Date(tweet.timestamp);
      return tweetDate >= today;
    });
    
    // Get the most recent tweet timestamp for lastRun
    const mostRecentTweet = totalTweets.length > 0 
      ? totalTweets.reduce((latest, current) => 
          new Date(current.timestamp) > new Date(latest.timestamp) ? current : latest
        )
      : null;
    
    const status = {
      lastRun: mostRecentTweet ? new Date(mostRecentTweet.timestamp).toISOString() : 'Never',
      incidentsCollected: todayTweets.length,
      totalIncidents: totalTweets.length,
      note: `Showing ${todayTweets.length} tweets from today (${today.toDateString()}) out of ${totalTweets.length} total`
    };

    res.json(status);
  } catch (error) {
    console.error('Error getting social status:', error);
    res.status(500).json({ error: 'Failed to get monitoring status' });
  }
});

// Get recent social media incidents
router.get('/recent', async (req, res) => {
  try {
    const { db } = await import('./db');
    const { sentimentPosts } = await import('@shared/schema');
    
    // Get the 5 most recent tweets, ordered newest first
    const { desc } = await import('drizzle-orm');
    const recentTweets = await db.select()
      .from(sentimentPosts)
      .orderBy(desc(sentimentPosts.timestamp))
      .limit(5);
    
    // Map to clean format
    const tweets = recentTweets.map(tweet => ({
      content: tweet.content,
      author: tweet.author,
      platform: tweet.platform,
      location: tweet.location,
      timestamp: tweet.timestamp,
      url: tweet.url
    }));

    res.json({
      success: true,
      tweets,
      count: tweets.length
    });
  } catch (error) {
    console.error('Error getting recent tweets:', error);
    res.status(500).json({ error: 'Failed to get recent social media incidents' });
  }
});

export default router;