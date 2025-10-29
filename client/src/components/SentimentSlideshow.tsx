import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye, EyeOff, RefreshCw, TrendingUp, ChevronDown } from "lucide-react";

interface SentimentPost {
  id: string;
  content: string;
  platform: "X" | "instagram" | "facebook";
  author: string;
  timestamp: string;
  searchTerm: string;
  url?: string;
  location?: string;
}

interface SentimentResponse {
  posts: SentimentPost[];
  count: number;
  lastUpdated: string | null;
}

export function SentimentSlideshow() {
  const [isVisible, setIsVisible] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);

  const {
    data: sentimentData,
    refetch,
    isLoading,
  } = useQuery<SentimentResponse>({
    queryKey: ["/api/sentiment/posts"],
    enabled: isVisible,
    refetchInterval: isVisible ? 30000 : false, // Refresh every 30 seconds when visible
    staleTime: 0,  // ✅ NEW: Always fetch fresh data
  gcTime: 0,
  });

  const posts = sentimentData?.posts || [];

  // Auto-advance slideshow
  useEffect(() => {
    if (!isVisible || posts.length === 0) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % posts.length);
    }, 5000); // Change slide every 5 seconds

    return () => clearInterval(interval);
  }, [isVisible, posts.length]);

  const currentPost = posts[currentIndex];

  const getPlatformColor = (platform: string) => {
    switch (platform) {
      case "X":
        return "bg-black";
      case "instagram":
        return "bg-pink-500";
      case "facebook":
        return "bg-blue-600";
      default:
        return "bg-gray-500";
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

    if (diffHours > 0) {
      return `${diffHours}h ago`;
    } else if (diffMinutes > 0) {
      return `${diffMinutes}m ago`;
    } else {
      return "Just now";
    }
  };

  const getNextUpdateTime = () => {
    const now = new Date();
    const nextUpdates = [6, 14, 22]; // 6 AM, 2 PM, 10 PM

    for (const hour of nextUpdates) {
      const nextUpdate = new Date();
      nextUpdate.setHours(hour, 0, 0, 0);

      if (nextUpdate > now) {
        return nextUpdate.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
      }
    }

    // Next day at 6 AM
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(6, 0, 0, 0);
    return `Tomorrow ${tomorrow.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  };

  if (!isVisible) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <Button
          onClick={() => setIsVisible(true)}
          className="bg-orange-600 hover:bg-orange-700 text-white shadow-lg"
          data-testid="button-show-sentiment"
        >
          <TrendingUp className="w-4 h-4 mr-2" />
          Anti-Muslim Posts
        </Button>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 w-96"
      data-testid="sentiment-slideshow"
    >
      <Card className="bg-white dark:bg-gray-800 shadow-xl border-orange-200 dark:border-orange-800">
        <CardHeader className="pb-2">
          <div className="flex justify-between items-center">
            <CardTitle className="text-sm font-medium text-orange-800 dark:text-orange-200">
              Anti-Muslim Posts Monitor
            </CardTitle>
            <div className="flex gap-2">
              {/* NEW: chevron closes the widget (same as EyeOff) to show the orange button */}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsVisible(false)}
                data-testid="button-chevron-close"
                aria-label="Minimize"
                title="Minimize"
              >
                <ChevronDown className="w-4 h-4" />
              </Button>

              <Button
                size="sm"
                variant="ghost"
                onClick={() => refetch()}
                disabled={isLoading}
                data-testid="button-refresh-sentiment"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
                />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsVisible(false)}
                data-testid="button-hide-sentiment"
              >
                <EyeOff className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {posts.length > 0 && (
            <div className="flex justify-between items-center text-xs text-gray-600 dark:text-gray-400">
              <span>
                {currentIndex + 1} of {posts.length} anti-Muslim X Posts
              </span>
              <span>Auto-refreshes every 30s</span>
            </div>
          )}
        </CardHeader>

        <CardContent className="pt-0">
          {isLoading ? (
            <div
              className="text-center py-8 text-gray-500"
              data-testid="sentiment-loading"
            >
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
              Loading anti-Muslim X posts...
            </div>
          ) : posts.length === 0 ? (
            <div
              className="text-center py-8 text-gray-500"
              data-testid="sentiment-no-data"
            >
              <TrendingUp className="w-6 h-6 mx-auto mb-2" />
              No anti-Muslim X Posts available
            </div>
          ) : currentPost ? (
            <div
              className="space-y-3"
              data-testid={`sentiment-post-${currentIndex}`}
            >
              <div className="flex justify-between items-start">
                <Badge
                  className={`${getPlatformColor(currentPost.platform)} text-white`}
                >
                  {currentPost.platform}
                </Badge>
                <Badge variant="outline" className="text-xs">
                  {currentPost.searchTerm}
                </Badge>
              </div>

              <div className="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">
                <p className="text-sm text-gray-800 dark:text-gray-200 leading-relaxed">
                  "{currentPost.content}"
                </p>
              </div>

              <div className="flex justify-between items-center text-xs text-gray-500 dark:text-gray-400">
                <span data-testid="sentiment-author">
                  {currentPost.author}
                </span>
                <span data-testid="sentiment-location">
                  {currentPost.location || "UK"}
                </span>
                <span data-testid="sentiment-timestamp">
                  {formatTimestamp(currentPost.timestamp)}
                </span>
              </div>

              {/* ✅ NEW: Link to original tweet for verification */}
              {currentPost.url && (
                <div className="pt-2">
                  <a
                    href={currentPost.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 underline flex items-center gap-1"
                    data-testid="sentiment-tweet-link"
                  >
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    View original post on X
                  </a>
                </div>
              )}

              {/* Progress bar */}
              <div className="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-1">
                <div
                  className="bg-orange-500 h-1 rounded-full transition-all duration-5000 ease-linear"
                  style={{ width: "100%" }}
                />
              </div>
            </div>
          ) : null}

          <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-600">
            <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
              Monitoring anti-Muslim X Posts • Auto-updates 3x daily (6 AM, 2
              PM, 10 PM) • Not verified incidents
            </p>
            <p className="text-xs text-orange-600 dark:text-orange-400 text-center mt-1">
              Click refresh for new X Posts • {posts.length} anti-Muslim X Posts
              currently tracked • Next update: {getNextUpdateTime()}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}