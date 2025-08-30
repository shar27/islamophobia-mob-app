import type { Express, Request, Response } from "express";
import { YOUTUBE_CONFIG, buildYouTubeUrl } from "@shared/youtube-config";

export function registerYouTubeRoutes(app: Express) {
  // Proxy endpoint for YouTube API calls
  app.get("/api/youtube/video/:videoId", async (req: Request, res: Response) => {
    try {
      const { videoId } = req.params;
      
      if (!videoId) {
        return res.status(400).json({ error: "Video ID is required" });
      }

      const url = buildYouTubeUrl(YOUTUBE_CONFIG.ENDPOINTS.VIDEOS, {
        id: videoId,
        part: "snippet,statistics,contentDetails"
      });

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`YouTube API error: ${response.status}`);
      }

      const data = await response.json();
      if (!data.items || data.items.length === 0) {
        return res.status(404).json({ error: "Video not found" });
      }

      const video = data.items[0];
      const metadata = {
        title: video.snippet.title,
        description: video.snippet.description,
        thumbnail: video.snippet.thumbnails.high?.url || video.snippet.thumbnails.default?.url,
        channelTitle: video.snippet.channelTitle,
        publishedAt: video.snippet.publishedAt,
        duration: video.contentDetails?.duration,
        viewCount: video.statistics?.viewCount,
        likeCount: video.statistics?.likeCount
      };

      res.json(metadata);
    } catch (error) {
      console.error('YouTube API error:', error);
      res.status(500).json({ error: "Failed to fetch video metadata" });
    }
  });
}