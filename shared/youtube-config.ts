/// <reference types="vite/client" />

// Detect environment (only needed if you truly support Node + browser)
const isBrowser = typeof window !== "undefined";
const isVite =
  typeof import.meta !== "undefined" &&
  Boolean(import.meta.env?.VITE_YOUTUBE_API_KEY);

// ✅ SAFER: Only use import.meta.env on the client side
// This avoids "process is not defined" in browser builds.
const API_KEY = isVite
  ? import.meta.env.VITE_YOUTUBE_API_KEY
  : (typeof process !== "undefined" && process.env?.YOUTUBE_API_KEY) || "";

// Optional warning so you catch missing key early
if (!API_KEY) {
  console.warn("⚠️ YouTube API key is missing. Requests may fail.");
}

// YouTube API Configuration
export const YOUTUBE_CONFIG = {
  API_KEY,
  BASE_URL: "https://www.googleapis.com/youtube/v3",

  ENDPOINTS: {
    VIDEOS: "/videos",
    SEARCH: "/search",
    CHANNELS: "/channels",
    PLAYLISTS: "/playlists",
    COMMENTS: "/commentThreads"
  },

  DEFAULT_PARAMS: {
    part: "snippet,statistics",
    maxResults: 25
  }
};

// Helper function to build YouTube API URLs
export function buildYouTubeUrl(
  endpoint: string,
  params: Record<string, string | number> = {}
) {
  if (!YOUTUBE_CONFIG.API_KEY) {
    throw new Error(
      "YouTube API key is missing – cannot build request URL."
    );
  }

  const url = new URL(`${YOUTUBE_CONFIG.BASE_URL}${endpoint}`);

  // Add API key
  url.searchParams.set("key", YOUTUBE_CONFIG.API_KEY);

  // Add additional parameters
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, String(value));
  });

  return url.toString();
}

// YouTube API service functions
export const YouTubeAPI = {
  getVideo: (videoId: string) =>
    buildYouTubeUrl(YOUTUBE_CONFIG.ENDPOINTS.VIDEOS, {
      id: videoId,
      part: "snippet,statistics,contentDetails"
    }),

  searchVideos: (query: string, maxResults: number = 10) =>
    buildYouTubeUrl(YOUTUBE_CONFIG.ENDPOINTS.SEARCH, {
      q: query,
      type: "video",
      maxResults,
      part: "snippet"
    }),

  getChannel: (channelId: string) =>
    buildYouTubeUrl(YOUTUBE_CONFIG.ENDPOINTS.CHANNELS, {
      id: channelId,
      part: "snippet,statistics"
    }),

  getVideoMetadata: async (videoId: string) => {
    const response = await fetch(`/api/youtube/video/${videoId}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch video metadata: ${response.status}`);
    }
    return await response.json();
  }
};
