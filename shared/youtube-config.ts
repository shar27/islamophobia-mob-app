// YouTube API Configuration
export const YOUTUBE_CONFIG = {
  API_KEY: import.meta.env.VITE_YOUTUBE_API_KEY,
  BASE_URL: "https://www.googleapis.com/youtube/v3",
  
  // Common endpoints
  ENDPOINTS: {
    VIDEOS: "/videos",
    SEARCH: "/search",
    CHANNELS: "/channels",
    PLAYLISTS: "/playlists",
    COMMENTS: "/commentThreads"
  },
  
  // Default parameters
  DEFAULT_PARAMS: {
    part: "snippet,statistics",
    maxResults: 25
  }
};

// Helper function to build YouTube API URLs
export function buildYouTubeUrl(endpoint: string, params: Record<string, string | number> = {}) {
  const url = new URL(`${YOUTUBE_CONFIG.BASE_URL}${endpoint}`);
  
  // Add API key
  url.searchParams.set('key', YOUTUBE_CONFIG.API_KEY ?? "");
  
  // Add additional parameters
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, String(value));
  });
  
  return url.toString();
}

// YouTube API service functions
export const YouTubeAPI = {
  // Get video details by ID
  getVideo: (videoId: string) => 
    buildYouTubeUrl(YOUTUBE_CONFIG.ENDPOINTS.VIDEOS, {
      id: videoId,
      part: "snippet,statistics,contentDetails"
    }),
  
  // Search videos
  searchVideos: (query: string, maxResults: number = 10) =>
    buildYouTubeUrl(YOUTUBE_CONFIG.ENDPOINTS.SEARCH, {
      q: query,
      type: "video",
      maxResults,
      part: "snippet"
    }),
  
  // Get channel details
  getChannel: (channelId: string) =>
    buildYouTubeUrl(YOUTUBE_CONFIG.ENDPOINTS.CHANNELS, {
      id: channelId,
      part: "snippet,statistics"
    }),

  // Get video metadata (via backend proxy to avoid CSP issues)
  getVideoMetadata: async (videoId: string) => {
    const response = await fetch(`/api/youtube/video/${videoId}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch video metadata: ${response.status}`);
    }
    return await response.json();
  }
};