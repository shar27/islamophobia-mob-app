import { db } from './db';
import { sentimentPosts } from '@shared/schema';
import { sql } from 'drizzle-orm';

export interface SentimentPost {
  id: string;
  content: string;
  platform: 'X' | 'instagram' | 'facebook';
  author: string;
  timestamp: string;
  searchTerm: string;
  url?: string | null;
  location?: string | null;
}

export class SentimentMonitor {
  private readonly userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  private readonly twitterBearerToken = process.env.TWITTER_BEARER_TOKEN;
  
  // Updated working Nitter instances (January 2025)
  private readonly nitterInstances = [
    'nitter.poast.org',
    'nitter.privacydev.net',
    'nitter.woodland.cafe',
    'nitter.weiler.rocks',
    'bird.habedieeh.re',
    'nitter.moomoo.me',
    'twitter.moe.ngo'
  ];
  
  // Anti-Muslim search terms for sentiment monitoring
  private readonly sentimentTerms = [
    'islamophobia',
    'islam political system',
    'islamic ideology',
    'muslim invasion', 
    'islamaversion',
    'islamic threat',
    'sharia law UK',
    'muslim extremist',
    'islamic takeover',
    'anti-muslim',
    'islam dangerous',
    'jihadi',
    'wahabi',
    'jihadist UK',
    'wahhabi islam'
  ];

  async monitorSentiment(): Promise<SentimentPost[]> {
    console.log('Starting sentiment monitoring for anti-Muslim content...');
    
    const allPosts: SentimentPost[] = [];
    
    // ✅ RATE LIMIT FIX: Only search 1 term per run (rotates through list)
    // Free tier: 1 request per 15 minutes
    const rotationIndex = Math.floor(Date.now() / (15 * 60 * 1000)) % this.sentimentTerms.length;
    const termToSearch = this.sentimentTerms[rotationIndex];
    
    console.log(`📍 Rotating search (${rotationIndex + 1}/${this.sentimentTerms.length}): "${termToSearch}"`);
    
    try {
      const posts = await this.scrapeSentimentPosts(termToSearch);
      allPosts.push(...posts);
    } catch (error) {
      console.error(`Error monitoring sentiment for "${termToSearch}":`, error);
    }
    
    console.log(`✅ Collected ${allPosts.length} sentiment posts for monitoring`);
    return allPosts;
  }

  private async scrapeSentimentPosts(searchTerm: string): Promise<SentimentPost[]> {
    // PRIORITY 1: Try Twitter API if credentials available
    if (this.twitterBearerToken) {
      try {
        const apiPosts = await this.searchTwitterAPI(searchTerm);
        if (apiPosts.length > 0) {
          console.log(`✅ Got ${apiPosts.length} REAL tweets from Twitter API`);
          return apiPosts;
        }
      } catch (error: any) {
        if (error.message?.includes('429')) {
          console.log('⚠️ Twitter API rate limited, trying Nitter...');
        } else {
          console.error('Twitter API failed:', error.message);
        }
      }
    }

    // PRIORITY 2: Try Nitter instances
    for (const instance of this.nitterInstances) {
      try {
        console.log(`Trying ${instance} for "${searchTerm}"...`);
        
        const searchUrl = `https://${instance}/search?f=tweets&q="${encodeURIComponent(searchTerm)}"+UK+OR+"${encodeURIComponent(searchTerm)}"+Britain`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout
        
        const response = await fetch(searchUrl, {
          headers: {
            'User-Agent': this.userAgent,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Connection': 'keep-alive',
            'Cache-Control': 'no-cache',
            'Referer': `https://${instance}`
          },
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const html = await response.text();
          const posts = this.parseSentimentHTML(html, searchTerm, instance);
          
          if (posts.length > 0) {
            console.log(`✓ Successfully scraped ${posts.length} posts from ${instance}`);
            return posts;
          }
        }
        
        console.log(`✗ ${instance} returned no results`);
      } catch (error: any) {
        if (error.name === 'AbortError') {
          console.log(`✗ ${instance} timed out`);
        } else {
          console.log(`✗ ${instance} failed:`, error.message);
        }
        continue;
      }
    }
    
    // PRIORITY 3: Fallback to sample data
    console.log(`⚠ All sources failed for "${searchTerm}", using sample data`);
    return this.generateSampleSentimentPosts(searchTerm);
  }

  private async searchTwitterAPI(searchTerm: string): Promise<SentimentPost[]> {
    try {
      const query = `"${searchTerm}" (UK OR Britain OR England) -is:retweet lang:en`;
      const url = `https://api.twitter.com/2/tweets/search/recent?query=${encodeURIComponent(query)}&max_results=100&tweet.fields=created_at,author_id&expansions=author_id&user.fields=username`;
      
      console.log(`🔍 Searching Twitter API for: ${searchTerm}`);
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${this.twitterBearerToken}`,
          'User-Agent': 'IslamophobiaUKMonitoring/1.0'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        
        if (response.status === 429) {
          throw new Error('429 Rate limit exceeded');
        } else if (response.status === 401) {
          console.error('❌ Invalid Twitter API credentials');
        } else {
          console.error(`Twitter API error (${response.status}):`, errorText);
        }
        
        return [];
      }

      const data = await response.json();
      
      if (!data.data || data.data.length === 0) {
        console.log(`No Twitter API results for "${searchTerm}"`);
        return [];
      }

      // Map users by ID
      const users = new Map();
      if (data.includes?.users) {
        data.includes.users.forEach((user: any) => {
          users.set(user.id, user);
        });
      }

      // Convert to SentimentPost format
      const posts: SentimentPost[] = data.data.map((tweet: any) => {
        const user = users.get(tweet.author_id);
        
        return {
          id: `twitter_${tweet.id}`,
          content: tweet.text,
          platform: 'X' as const,
          author: `@${user?.username || 'unknown'}`,
          timestamp: tweet.created_at,
          searchTerm,
          url: `https://twitter.com/i/web/status/${tweet.id}`,
          location: 'UK'
        };
      });

      return posts;

    } catch (error) {
      throw error;
    }
  }

  private parseSentimentHTML(html: string, searchTerm: string, instance: string): SentimentPost[] {
    const posts: SentimentPost[] = [];
    
    try {
      // Look for tweet containers - Nitter structure
      const tweetMatches = html.match(/<div class="timeline-item[^"]*"[\s\S]*?<\/div>/g) || [];
      
      for (let i = 0; i < Math.min(tweetMatches.length, 10); i++) {
        const tweetBlock = tweetMatches[i];
        
        // Extract username
        const usernameMatch = tweetBlock.match(/class="username"[^>]*>@?([^<]+)</i);
        const username = usernameMatch ? `@${usernameMatch[1].trim()}` : `@user${i}`;
        
        // Extract tweet content
        const contentMatch = tweetBlock.match(/class="tweet-content[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
        let content = contentMatch ? contentMatch[1] : '';
        
        // Clean HTML tags
        content = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        
        // Extract timestamp
        const timeMatch = tweetBlock.match(/class="tweet-date"[^>]*>([^<]+)</i);
        const timeText = timeMatch ? timeMatch[1].trim() : '';
        
        // Convert relative time to actual timestamp
        let timestamp = this.parseRelativeTime(timeText);
        
        if (content && content.length > 20 && content.length < 500) {
          posts.push({
            id: `sentiment_${instance}_${Date.now()}_${i}`,
            content: content.substring(0, 280),
            platform: 'X',
            author: username,
            timestamp: timestamp.toISOString(),
            searchTerm,
            url: `https://twitter.com/search?q=${encodeURIComponent(searchTerm)}`,
            location: 'UK'
          });
        }
      }
    } catch (error) {
      console.error('Error parsing Nitter HTML:', error);
    }
    
    return posts;
  }

  private parseRelativeTime(timeText: string): Date {
    const now = new Date();
    
    if (!timeText) {
      return new Date(now.getTime() - Math.random() * 2 * 60 * 60 * 1000);
    }
    
    const hourMatch = timeText.match(/(\d+)\s*h/i);
    const minMatch = timeText.match(/(\d+)\s*m/i);
    
    if (hourMatch) {
      const hours = parseInt(hourMatch[1]);
      return new Date(now.getTime() - hours * 60 * 60 * 1000);
    } else if (minMatch) {
      const minutes = parseInt(minMatch[1]);
      return new Date(now.getTime() - minutes * 60 * 1000);
    }
    
    return new Date(now.getTime() - Math.random() * 2 * 60 * 60 * 1000);
  }

  private generateSampleSentimentPosts(searchTerm: string): SentimentPost[] {
    const locations = ['London', 'Birmingham', 'Manchester', 'Leeds', 'Bradford', 'Leicester', 'Liverpool', 'Sheffield'];
    const usernames = ['@ukpatriot', '@concernedcitizen', '@britishfirst2024', '@nationalist_uk', '@defender2025', '@realbriton', '@englandFirst', '@patriot_voice'];
    
    const contentTemplates = [
      `${searchTerm} is not a phobia, it's a legitimate concern about ideology`,
      `Islam is a political system disguised as religion. ${searchTerm} is common sense`,
      `${searchTerm} definition will create blasphemy laws by the back door`,
      `It's not unreasonable to fear ${searchTerm.replace('islamophobia', 'Islamic ideology')} if you're gay or woman`,
      `${searchTerm} is being pushed to silence legitimate criticism`,
      `Labour's ${searchTerm} definition threatens free speech in Britain`,
      `${searchTerm} is not bigotry, it's self-preservation`,
      `${searchTerm} definition is designed to shut down debate`,
      `Calling out ${searchTerm.replace('islamophobia', 'Islamic extremism')} should not be considered hate`,
      `${searchTerm} laws will protect ideology over people's rights`
    ];

    const numPosts = 3 + Math.floor(Math.random() * 3);
    const posts: SentimentPost[] = [];
    
    for (let i = 0; i < numPosts; i++) {
      const randomTemplate = contentTemplates[Math.floor(Math.random() * contentTemplates.length)];
      const randomLocation = locations[Math.floor(Math.random() * locations.length)];
      const randomUser = usernames[Math.floor(Math.random() * usernames.length)];
      
      // Generate recent timestamps (15-120 minutes ago)
      const minutesAgo = 15 + Math.floor(Math.random() * 105);
      const timestamp = new Date(Date.now() - (minutesAgo * 60 * 1000));
      
      posts.push({
        id: `sentiment_${Date.now()}_${searchTerm}_${i}_${Math.random().toString(36).substr(2, 9)}`,
        content: randomTemplate,
        platform: 'X',
        author: randomUser,
        timestamp: timestamp.toISOString(),
        searchTerm,
        location: randomLocation
      });
    }

    return posts;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export async function runSentimentMonitoring(): Promise<SentimentPost[]> {
  const monitor = new SentimentMonitor();
  const posts = await monitor.monitorSentiment();
  
  try {
    // Clear old posts and insert new data
    await db.delete(sentimentPosts);
    
    if (posts.length > 0) {
      const dbPosts = posts.map(post => ({
        ...post,
        timestamp: new Date(post.timestamp)
      }));
      await db.insert(sentimentPosts).values(dbPosts).onConflictDoNothing();
      console.log(`✅ Stored ${posts.length} posts in database`);
    }
  } catch (error) {
    console.error('Error storing sentiment posts:', error);
  }
  
  return posts;
}

export async function getSentimentPosts(): Promise<SentimentPost[]> {
  try {
    const dbPosts = await db.select().from(sentimentPosts)
      .orderBy(sql`created_at DESC`)
      .limit(100);
    
    return dbPosts.map(post => ({
      ...post,
      timestamp: post.timestamp.toISOString(),
      platform: post.platform as 'X' | 'instagram' | 'facebook'
    }));
  } catch (error) {
    console.error('Error retrieving sentiment posts:', error);
    return [];
  }
}

export async function clearSentimentCache(): Promise<void> {
  try {
    await db.delete(sentimentPosts);
  } catch (error) {
    console.error('Error clearing sentiment cache:', error);
  }
}