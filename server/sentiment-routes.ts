import { Router } from 'express';
import { runSentimentMonitoring, getSentimentPosts, clearSentimentCache } from './sentiment-monitor';
import rateLimit from 'express-rate-limit';

const router = Router();

// Rate limiting for sentiment monitoring
const sentimentLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per 15 minutes
  message: { error: 'Too many sentiment monitoring requests, try again later' },
});

// Get current sentiment posts for slideshow (TODAY ONLY)
router.get('/posts', async (req, res) => {
  try {
    const { db } = await import('./db');
    const { sentimentPosts } = await import('@shared/schema');
    const { sql } = await import('drizzle-orm');
    
    // ✅ Get posts scraped TODAY only (resets at midnight)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayPosts = await db
      .select()
      .from(sentimentPosts)
      .where(sql`${sentimentPosts.createdAt} >= ${today}`)
      .orderBy(sql`${sentimentPosts.createdAt} DESC`)
      .limit(100);
    
    const formattedPosts = todayPosts.map(post => ({
      id: post.id,
      content: post.content,
      platform: post.platform as 'X' | 'instagram' | 'facebook',
      author: post.author,
      timestamp: post.timestamp.toISOString(),
      searchTerm: post.searchTerm,
      url: post.url,
      location: post.location || 'UK'
    }));
    
    res.json({
      posts: formattedPosts,
      count: formattedPosts.length,
      lastUpdated: formattedPosts.length > 0 ? formattedPosts[0]?.timestamp : null
    });
  } catch (error) {
    console.error('Error getting sentiment posts:', error);
    res.status(500).json({ error: 'Failed to get sentiment posts' });
  }
});

// Run sentiment monitoring manually (for testing)
router.post('/monitor', sentimentLimit, async (req, res) => {
  try {
    console.log('Manual sentiment monitoring triggered');
    const posts = await runSentimentMonitoring();
    
    res.json({
      success: true,
      message: `Sentiment monitoring completed. Found ${posts.length} posts.`,
      postsFound: posts.length
    });
  } catch (error) {
    console.error('Sentiment monitoring error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Sentiment monitoring failed' 
    });
  }
});

// Clear sentiment cache (for admin/testing)
router.delete('/cache', async (req, res) => {
  try {
    await clearSentimentCache();
    res.json({ success: true, message: 'Sentiment cache cleared' });
  } catch (error) {
    console.error('Cache clear error:', error);
    res.status(500).json({ error: 'Failed to clear cache' });
  }
});

// Get sentiment statistics
router.get('/stats', async (req, res) => {
  try {
    const { db } = await import('./db');
    const { sentimentPosts } = await import('@shared/schema');
    const { sql } = await import('drizzle-orm');
    
    // Get counts by search term
    const termCounts = await db
      .select({
        searchTerm: sentimentPosts.searchTerm,
        count: sql<number>`count(*)::int`
      })
      .from(sentimentPosts)
      .groupBy(sentimentPosts.searchTerm)
      .orderBy(sql`count(*) DESC`);
    
    // Get daily counts for last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    const dailyCounts = await db
      .select({
        date: sql<string>`DATE(${sentimentPosts.createdAt})`,
        count: sql<number>`count(*)::int`
      })
      .from(sentimentPosts)
      .where(sql`${sentimentPosts.createdAt} >= ${sevenDaysAgo}`)
      .groupBy(sql`DATE(${sentimentPosts.createdAt})`)
      .orderBy(sql`DATE(${sentimentPosts.createdAt}) DESC`);
    
    res.json({
      termCounts,
      dailyCounts
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

export default router;