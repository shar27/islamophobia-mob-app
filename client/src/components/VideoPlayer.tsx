import { useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  className?: string;
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
}

export function VideoPlayer({ 
  src, 
  poster, 
  className = "", 
  autoPlay = false, 
  muted = false, 
  loop = false 
}: VideoPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [isMuted, setIsMuted] = useState(muted);
  const [volume, setVolume] = useState(0.7);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [showControls, setShowControls] = useState(false);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);

  const handlePlayPause = () => {
    if (!videoElement) return;
    
    if (isPlaying) {
      videoElement.pause();
    } else {
      videoElement.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleMuteToggle = () => {
    if (!videoElement) return;
    videoElement.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (newVolume: number[]) => {
    if (!videoElement) return;
    const vol = newVolume[0];
    videoElement.volume = vol;
    setVolume(vol);
    
    if (vol === 0 && !isMuted) {
      setIsMuted(true);
      videoElement.muted = true;
    } else if (vol > 0 && isMuted) {
      setIsMuted(false);
      videoElement.muted = false;
    }
  };

  const handleSeek = (newTime: number[]) => {
    if (!videoElement) return;
    const time = newTime[0];
    videoElement.currentTime = time;
    setCurrentTime(time);
  };

  const handleFullscreen = () => {
    if (!videoElement) return;
    if (videoElement.requestFullscreen) {
      videoElement.requestFullscreen();
    }
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleVideoRef = (video: HTMLVideoElement | null) => {
    if (!video) return;
    setVideoElement(video);
    
    video.addEventListener('loadedmetadata', () => {
      setDuration(video.duration);
      setIsLoading(false);
    });
    
    video.addEventListener('timeupdate', () => {
      setCurrentTime(video.currentTime);
    });
    
    video.addEventListener('ended', () => {
      setIsPlaying(false);
    });
    
    video.volume = volume;
    video.muted = muted;
  };

  return (
    <div 
      className={`relative bg-black rounded-lg overflow-hidden group ${className}`}
      onMouseEnter={() => setShowControls(true)}
      onMouseLeave={() => setShowControls(false)}
      data-testid="video-player"
    >
      <video
        ref={handleVideoRef}
        poster={poster}
        className="w-full h-full object-contain"
        autoPlay={autoPlay}
        muted={muted}
        loop={loop}
        playsInline
        data-testid="video-element"
        crossOrigin="anonymous"
      >
        <source src={src} type="video/mp4" />
        <source src={src} type="video/webm" />
        <source src={src} type="video/quicktime" />
        Your browser does not support the video tag.
      </video>
      
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50">
          <Loader2 className="w-8 h-8 text-white animate-spin" />
        </div>
      )}
      
      {/* Play/Pause overlay button */}
      <div 
        className="absolute inset-0 flex items-center justify-center cursor-pointer"
        onClick={handlePlayPause}
      >
        {!isPlaying && !isLoading && (
          <Button
            size="lg"
            className="bg-white/20 hover:bg-white/30 text-white border-none backdrop-blur-sm"
            data-testid="play-overlay-button"
          >
            <Play className="w-8 h-8 ml-1" fill="currentColor" />
          </Button>
        )}
      </div>
      
      {/* Controls */}
      <div 
        className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 transition-opacity duration-300 ${
          showControls || !isPlaying ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Progress bar */}
        <div className="mb-3">
          <Slider
            value={[currentTime]}
            max={duration || 100}
            step={1}
            onValueChange={handleSeek}
            className="w-full"
            data-testid="video-progress-slider"
          />
        </div>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={handlePlayPause}
              data-testid="play-pause-button"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </Button>
            
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={handleMuteToggle}
              data-testid="mute-button"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
            
            <div className="w-20">
              <Slider
                value={[isMuted ? 0 : volume]}
                max={1}
                step={0.01}
                onValueChange={handleVolumeChange}
                className="w-full"
                data-testid="volume-slider"
              />
            </div>
          </div>
          
          <div className="flex items-center space-x-3">
            <span className="text-white text-sm" data-testid="video-time">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
            
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={handleFullscreen}
              data-testid="fullscreen-button"
            >
              <Maximize className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}