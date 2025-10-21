import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { VideoPlayer } from '@/components/VideoPlayer';
import { Search, Play, Image as ImageIcon, Youtube, Calendar, MapPin, AlertTriangle } from 'lucide-react';
import { useParams } from "wouter"; // ✅ NEW - useParams to get :id from URL
import type { Incident } from '@shared/schema';

interface MediaItem {
  id: string;
  type: 'image' | 'video' | 'youtube';
  url: string;
  thumbnail?: string;
  title: string;
  location: string;
  date: string;
  severity: string;
  incidentId: string;
}

export default function Gallery() {
  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'images' | 'videos' | 'youtube'>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);

  const params = useParams<{ id?: string }>(); // ✅ NEW - captures /v/:id if present

  const { data: incidents = [], isLoading } = useQuery<Incident[]>({
    queryKey: ['/api/incidents'],
  });

  const shareUrl = selectedMedia ? `${window.location.origin}/v/${selectedMedia.id}` : "";

  // ✅ FIXED: reactively opens modal when /v/:id is present AND incidents are loaded
  useEffect(() => {
    if (params?.id && incidents.length > 0) {
      const match = incidents.find((i) => i.id === params.id);
      if (match) {
        setSelectedMedia({
          id: match.id,
          type: match.mediaFiles?.[0] && match.mediaFiles[0].includes("youtube") ? "youtube" : "video",
          url: match.mediaFiles?.[0] ?? "",
          title: match.title,
          location: match.location,
          date: String(match.incidentDate), // don't format, just show as string
          severity: match.severity,
          incidentId: match.id,
        });
      }
    }
  }, [params?.id, incidents]); // ✅ depends on both params.id and incidents

  const isYouTubeUrl = (url: string) => {
    return url.includes('youtube.com') || url.includes('youtu.be');
  };

  const isVideoFile = (url: string) => {
    return url.includes('video') || url.includes('.mp4') || url.includes('.webm') || url.includes('.mov');
  };

  const isImageFile = (url: string) => {
    return url.includes('image') || url.includes('.jpg') || url.includes('.jpeg') || url.includes('.png');
  };

  const getYouTubeEmbedUrl = (url: string) => {
    // Handle YouTube Shorts URLs
    if (url.includes('/shorts/')) {
      const shortsMatch = url.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) {
        return `https://www.youtube.com/embed/${shortsMatch[1]}`;
      }
    }

    // Handle regular YouTube URLs
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return match && match[2].length === 11
      ? `https://www.youtube.com/embed/${match[2]}`
      : url;
  };

  const getYouTubeThumbnail = (url: string) => {
    // Handle YouTube Shorts URLs
    if (url.includes('/shorts/')) {
      const shortsMatch = url.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) {
        return `https://img.youtube.com/vi/${shortsMatch[1]}/maxresdefault.jpg`;
      }
    }

    // Handle regular YouTube URLs
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return match && match[2].length === 11
      ? `https://img.youtube.com/vi/${match[2]}/maxresdefault.jpg`
      : '';
  };

  // Extract all media items from incidents
  const allMediaItems: MediaItem[] = incidents.flatMap(incident => {
    if (!incident.mediaFiles || incident.mediaFiles.length === 0) return [];

    return incident.mediaFiles.map((media, index) => ({
      id: `${incident.id}-${index}`,
      type: isYouTubeUrl(media) ? 'youtube' : isVideoFile(media) ? 'video' : 'image',
      url: media,
      thumbnail: isYouTubeUrl(media) ? getYouTubeThumbnail(media) : undefined,
      title: incident.title,
      location: incident.location,
      date: new Date(incident.incidentDate).toLocaleDateString('en-UK', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      }),
      severity: incident.severity,
      incidentId: incident.id
    }));
  });

  // Filter media items
  const filteredMedia = allMediaItems.filter(item => {
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.location.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesMediaType = mediaFilter === 'all' ||
      (mediaFilter === 'images' && item.type === 'image') ||
      (mediaFilter === 'videos' && item.type === 'video') ||
      (mediaFilter === 'youtube' && item.type === 'youtube');
    const matchesSeverity = severityFilter === 'all' || item.severity === severityFilter;

    return matchesSearch && matchesMediaType && matchesSeverity;
  });

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'text-red-800 bg-red-100';
      case 'high': return 'text-red-600 bg-red-50';
      case 'medium': return 'text-orange-600 bg-orange-50';
      case 'low': return 'text-green-600 bg-green-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading media gallery...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto p-6">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Media Gallery</h1>
          <p className="text-gray-600">
            Browse photos, videos, and YouTube evidence from reported incidents across the UK
          </p>
        </div>

        {/* Filters */}
        <Card className="mb-8">
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search incidents or locations"
                  className="pl-10"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  data-testid="input-gallery-search"
                />
              </div>

              <Select value={mediaFilter} onValueChange={(value: any) => setMediaFilter(value)}>
                <SelectTrigger data-testid="select-media-filter">
                  <SelectValue placeholder="Media Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Media</SelectItem>
                  <SelectItem value="images">Images Only</SelectItem>
                  <SelectItem value="videos">Videos Only</SelectItem>
                  <SelectItem value="youtube">YouTube Only</SelectItem>
                </SelectContent>
              </Select>

              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger data-testid="select-severity-filter">
                  <SelectValue placeholder="Severity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Severities</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>

              <div className="text-sm text-gray-600 flex items-center">
                <ImageIcon className="w-4 h-4 mr-2" />
                {filteredMedia.length} items found
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Media Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filteredMedia.map((item) => (
            <Card key={item.id} className="group hover:shadow-lg transition-shadow cursor-pointer">
              <div
                className="aspect-square bg-gray-100 relative overflow-hidden rounded-t-lg"
                onClick={() => setSelectedMedia(item)}
                data-testid={`media-thumbnail-${item.id}`}
              >
                {item.type === 'youtube' ? (
                  <div className="relative w-full h-full">
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.src = `https://img.youtube.com/vi/${item.url.split('v=')[1]?.split('&')[0] || ''}/hqdefault.jpg`;
                        }}
                      />
                    ) : (
                      <div className="w-full h-full bg-black flex items-center justify-center">
                        <Youtube className="w-12 h-12 text-red-600" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="w-8 h-8 text-white" />
                    </div>
                    <div className="absolute top-2 right-2 bg-red-600 text-white px-2 py-1 rounded text-xs">
                      YouTube
                    </div>
                  </div>
                ) : item.type === 'video' ? (
                  <div className="relative w-full h-full">
                    <video
                      src={item.url}
                      className="w-full h-full object-cover"
                      muted
                      preload="metadata"
                    />
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="w-8 h-8 text-white" />
                    </div>
                    <div className="absolute top-2 right-2 bg-blue-600 text-white px-2 py-1 rounded text-xs">
                      Video
                    </div>
                  </div>
                ) : (
                  <div className="relative w-full h-full">
                    <img
                      src={item.url}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 right-2 bg-green-600 text-white px-2 py-1 rounded text-xs">
                      Photo
                    </div>
                  </div>
                )}
              </div>

              <CardContent className="p-3">
                <h3 className="font-medium text-sm text-gray-900 mb-1 line-clamp-2">
                  {item.title}
                </h3>
                <div className="flex items-center text-xs text-gray-500 mb-1">
                  <MapPin className="w-3 h-3 mr-1" />
                  <span className="truncate">{item.location}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center text-xs text-gray-500">
                    <Calendar className="w-3 h-3 mr-1" />
                    {item.date}
                  </div>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${getSeverityColor(item.severity)}`}>
                    {item.severity}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredMedia.length === 0 && (
          <div className="text-center py-12">
            <ImageIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No media found</h3>
            <p className="text-gray-600">
              Try adjusting your search terms or filters to find media content.
            </p>
          </div>
        )}

        {/* Media Viewer Dialog */}
        <Dialog open={!!selectedMedia} onOpenChange={() => setSelectedMedia(null)}>
          <DialogContent className="max-w-6xl w-full">
            {selectedMedia && (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <AlertTriangle
                      className={`w-5 h-5 ${selectedMedia.severity === "critical"
                          ? "text-red-800"
                          : selectedMedia.severity === "high"
                            ? "text-red-600"
                            : selectedMedia.severity === "medium"
                              ? "text-orange-600"
                              : "text-green-600"
                        }`}
                    />
                    {selectedMedia.title}
                  </DialogTitle>

                  {/* ✅ Changed to flex-col by default, switch to row only at lg breakpoint (≥1024px) */}
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 text-sm text-gray-600">
                    <div className="flex flex-wrap gap-4">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        {selectedMedia.location}
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {selectedMedia.date}
                      </div>
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${getSeverityColor(
                          selectedMedia.severity
                        )}`}
                      >
                        {selectedMedia.severity}
                      </span>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="self-start lg:self-auto"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `${window.location.origin}/v/${selectedMedia?.incidentId ?? ""}`
                        );
                        alert("✅ Shareable link copied!");
                      }}
                    >
                      Share Link
                    </Button>
                  </div>
                </DialogHeader>


                <div className="aspect-video bg-black rounded-lg overflow-hidden">
                  {selectedMedia.type === 'youtube' ? (
                    <iframe
                      src={getYouTubeEmbedUrl(selectedMedia.url)}
                      className="w-full h-full"
                      frameBorder="0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      title={selectedMedia.title}
                    />
                  ) : selectedMedia.type === 'video' ? (
                    <VideoPlayer
                      src={selectedMedia.url}
                      className="w-full h-full"
                      autoPlay={false}
                    />
                  ) : (
                    <img
                      src={selectedMedia.url}
                      alt={selectedMedia.title}
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}