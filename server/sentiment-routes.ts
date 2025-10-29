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

// Get current sentiment posts for slideshow
let cachedPosts: any[] = [];
let lastFetch = 0;
const CACHE_DURATION = 2 * 60 * 1000; // 2 minutes

router.get('/posts', async (req, res) => {
  try {
    const now = Date.now();
    
    // ✅ Use cache if data is less than 2 minutes old
    if (cachedPosts.length > 0 && (now - lastFetch) < CACHE_DURATION) {
      return res.json({
        posts: cachedPosts,
        count: cachedPosts.length,
        lastUpdated: new Date(lastFetch).toISOString(),
        cached: true
      });
    }
    
    // ✅ Fetch fresh data
    const posts = await runSentimentMonitoring();
    cachedPosts = posts;
    lastFetch = now;
    
    res.json({
      posts,
      count: posts.length,
      lastUpdated: new Date().toISOString(),
      cached: false
    });
  } catch (error) {
    console.error('Error fetching sentiment posts:', error);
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
      error: 'Sentiment monitoring failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Clear sentiment cache
router.delete('/clear', async (req, res) => {
  try {
    await clearSentimentCache();
    res.json({ success: true, message: 'Sentiment cache cleared' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to clear sentiment cache' });
  }
});

// Get sentiment statistics
router.get('/stats', async (req, res) => {
  try {
    const posts = await getSentimentPosts();
    
    // Group by search term
    const termStats = posts.reduce((acc, post) => {
      acc[post.searchTerm] = (acc[post.searchTerm] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    // Group by platform
    const platformStats = posts.reduce((acc, post) => {
      acc[post.platform] = (acc[post.platform] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    res.json({
      totalPosts: posts.length,
      termBreakdown: termStats,
      platformBreakdown: platformStats,
      lastUpdated: posts.length > 0 ? posts[0]?.timestamp : null
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get sentiment statistics' });
  }
});

export default router;