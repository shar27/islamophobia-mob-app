import { useState } from 'react';
import { VideoPlayer } from './VideoPlayer';
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from '@/components/ui/dialog'; import { Button } from '@/components/ui/button';
import { Play, Image as ImageIcon, Video, Maximize2 } from 'lucide-react';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';

interface MediaDisplayProps {
  mediaFiles: string[];
  className?: string;
}

export function MediaDisplay({ mediaFiles, className = "" }: MediaDisplayProps) {
  const [selectedMedia, setSelectedMedia] = useState<string | null>(null);

  if (!mediaFiles || mediaFiles.length === 0) {
    return null;
  }

  const isVideo = (url: string) => {
    return url.includes('video') ||
      url.includes('.mp4') ||
      url.includes('.webm') ||
      url.includes('.mov') ||
      url.includes('.avi');
  };

  const isImage = (url: string) => {
    return url.includes('image') ||
      url.includes('.jpg') ||
      url.includes('.jpeg') ||
      url.includes('.png') ||
      url.includes('.gif') ||
      url.includes('.webp');
  };

  const isYouTubeUrl = (url: string) => {
    return url.includes('youtube.com') || url.includes('youtu.be');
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

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="text-sm font-medium text-gray-700 flex items-center gap-2">
        <ImageIcon className="w-4 h-4" />
        Media Evidence ({mediaFiles.length})
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {mediaFiles.map((media, index) => (
          <div key={index} className="relative group aspect-square bg-gray-100 rounded-lg overflow-hidden">
            {isYouTubeUrl(media) ? (
              <div className="relative w-full h-full bg-black">
                <iframe
                  src={getYouTubeEmbedUrl(media)}
                  className="w-full h-full"
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  title={`YouTube evidence ${index + 1}`}
                  data-testid={`youtube-preview-${index}`}
                />
                <div className="absolute top-2 left-2 bg-red-600 text-white px-2 py-1 rounded text-xs z-10">
                  YouTube
                </div>
                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        size="sm"
                        className="bg-white/80 text-black hover:bg-white"
                        data-testid={`expand-youtube-${index}`}
                      >
                        <Maximize2 className="w-4 h-4 mr-1" />
                        Watch Full
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-6xl w-full">
                      <VisuallyHidden>
                        <DialogTitle>YouTube Video Player</DialogTitle>
                      </VisuallyHidden>
                      <div className="aspect-video">
                        <iframe
                          src={getYouTubeEmbedUrl(media)}
                          className="w-full h-full"
                          frameBorder="0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          title={`YouTube evidence ${index + 1} - Full View`}
                        />
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            ) : isVideo(media) ? (
              <div className="relative w-full h-full">
                <VideoPlayer
                  src={media}
                  className="w-full h-full"
                  muted={true}
                  data-testid={`video-preview-${index}`}
                />
                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        size="sm"
                        className="bg-white/80 text-black hover:bg-white"
                        data-testid={`expand-video-${index}`}
                      >
                        <Maximize2 className="w-4 h-4 mr-1" />
                        Expand
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-4xl w-full">
                      <VisuallyHidden>
                        <DialogTitle> Video Player</DialogTitle>
                      </VisuallyHidden>
                      <div className="aspect-video">
                        <VideoPlayer
                          src={media}
                          className="w-full h-full"
                          autoPlay={false}
                        />
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            ) : isImage(media) ? (
              <div className="relative w-full h-full">
                <img
                  src={media}
                  alt={`Evidence ${index + 1}`}
                  className="w-full h-full object-cover"
                  data-testid={`image-preview-${index}`}
                />
                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        size="sm"
                        className="bg-white/80 text-black hover:bg-white"
                        data-testid={`expand-image-${index}`}
                      >
                        <Maximize2 className="w-4 h-4 mr-1" />
                        View Full
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-4xl w-full">
                      <VisuallyHidden>
                        <DialogTitle>Attachment</DialogTitle>
                      </VisuallyHidden>
                      <img
                        src={media}
                        alt={`Evidence ${index + 1}`}
                        className="w-full h-auto max-h-[80vh] object-contain"
                      />
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-200">
                <div className="text-center">
                  <Video className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <span className="text-xs text-gray-500">Media File</span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <p className="text-xs text-gray-500">
        Click to expand media. All evidence is reviewed before publication.
      </p>
    </div>
  );
}