import { useState, useRef } from "react";
import { Camera, Video, Upload, X, Share2, FileVideo, Youtube, Link } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ObjectUploader } from "./ObjectUploader";
import { VideoPlayer } from "./VideoPlayer";
import { apiRequest } from "@/lib/queryClient";
import type { UploadResult } from "@uppy/core";

interface MediaUploadProps {
  onFilesChange: (files: string[]) => void;
  uploadedFiles: string[];
}

export function MediaUpload({ onFilesChange, uploadedFiles }: MediaUploadProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [showYoutubeDialog, setShowYoutubeDialog] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);

  const startVideoRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1920, max: 1920 }, 
          height: { ideal: 1080, max: 1080 },
          frameRate: { ideal: 30, max: 60 }
        }, 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 44100
        }
      });
      setMediaStream(stream);
      setIsRecording(true);
      setRecordingTime(0);

      // Start recording timer
      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      // Use the best available codec for longer recordings
      let mimeType = 'video/webm;codecs=vp9,opus';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm;codecs=vp8,opus';
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm';
      }

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: mimeType,
        videoBitsPerSecond: 2500000, // 2.5 Mbps for good quality
        audioBitsPerSecond: 128000   // 128 kbps for audio
      });
      mediaRecorderRef.current = mediaRecorder;
      
      const chunks: BlobPart[] = [];
      
      // Collect data every 10 seconds to handle long recordings better
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunks, { type: mimeType });
        
        // Check file size (warn if over 100MB but still allow)
        const fileSizeMB = blob.size / (1024 * 1024);
        if (fileSizeMB > 100) {
          const proceed = confirm(
            `Recording is ${fileSizeMB.toFixed(1)}MB. Large files may take time to upload. Continue?`
          );
          if (!proceed) {
            // Stop all tracks and reset
            stream.getTracks().forEach(track => track.stop());
            setMediaStream(null);
            setIsRecording(false);
            return;
          }
        }
        
        // Upload recorded video to object storage
        try {
          const uploadResponse = await apiRequest('/api/objects/upload', { method: 'POST' });
          
          // Upload blob directly to signed URL
          const uploadResult = await fetch(uploadResponse.uploadURL, {
            method: 'PUT',
            body: blob,
            headers: {
              'Content-Type': mimeType
            }
          });
          
          if (uploadResult.ok) {
            // Set ACL policy for uploaded video
            await apiRequest('/api/objects/set-policy', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ mediaUrl: uploadResponse.uploadURL })
            });
            
            onFilesChange([...uploadedFiles, uploadResponse.uploadURL]);
          } else {
            // Fallback to blob URL for local preview
            const videoUrl = URL.createObjectURL(blob);
            onFilesChange([...uploadedFiles, videoUrl]);
          }
        } catch (error) {
          console.error('Error uploading recorded video:', error);
          // Fallback to blob URL for local preview
          const videoUrl = URL.createObjectURL(blob);
          onFilesChange([...uploadedFiles, videoUrl]);
        }
        
        // Stop all tracks and timer
        stream.getTracks().forEach(track => track.stop());
        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        setMediaStream(null);
        setIsRecording(false);
        setRecordingTime(0);
      };

      // Start recording with timeslice for better handling of long recordings
      mediaRecorder.start(10000); // Request data every 10 seconds
    } catch (error) {
      console.error("Error accessing camera:", error);
      alert("Unable to access camera. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
    }
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const formatRecordingTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      const fileUrls = Array.from(files).map(file => URL.createObjectURL(file));
      onFilesChange([...uploadedFiles, ...fileUrls]);
    }
  };

  const addYouTubeLink = () => {
    if (youtubeUrl.trim()) {
      // Validate YouTube URL (including Shorts)
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+/;
      const shortsRegex = /youtube\.com\/shorts\/[a-zA-Z0-9_-]{11}/;
      
      if (youtubeRegex.test(youtubeUrl) || shortsRegex.test(youtubeUrl)) {
        onFilesChange([...uploadedFiles, youtubeUrl]);
        setYoutubeUrl("");
        setShowYoutubeDialog(false);
      } else {
        alert("Please enter a valid YouTube URL (regular videos or Shorts)");
      }
    }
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

  const removeFile = (index: number) => {
    const newFiles = uploadedFiles.filter((_, i) => i !== index);
    onFilesChange(newFiles);
  };

  const takePhoto = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();
      
      video.onloadedmetadata = () => {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        
        if (ctx) {
          ctx.drawImage(video, 0, 0);
          canvas.toBlob((blob) => {
            if (blob) {
              const photoUrl = URL.createObjectURL(blob);
              onFilesChange([...uploadedFiles, photoUrl]);
            }
          });
        }
        
        stream.getTracks().forEach(track => track.stop());
      };
    } catch (error) {
      console.error("Error accessing camera:", error);
      alert("Unable to access camera. Please check permissions.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="text-sm font-medium text-gray-700">Media Evidence (Optional)</div>
      
      {/* Recording Controls */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={takePhoto}
          className="flex items-center gap-2"
          data-testid="button-take-photo"
        >
          <Camera className="h-4 w-4" />
          Take Photo
        </Button>
        
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={isRecording ? stopRecording : startVideoRecording}
          className={`flex items-center gap-2 ${isRecording ? 'bg-red-50 text-red-600 border-red-300' : ''}`}
          data-testid="button-record-video"
        >
          <Video className={`h-4 w-4 ${isRecording ? 'animate-pulse' : ''}`} />
          {isRecording ? `Stop Recording (${formatRecordingTime(recordingTime)})` : 'Record Video'}
        </Button>
        
        <ObjectUploader
          maxNumberOfFiles={5}
          maxFileSize={524288000} // 500MB for long video support
          allowedFileTypes={['image/*', 'video/*']}
          onGetUploadParameters={async () => {
            const response = await apiRequest('/api/objects/upload', { method: 'POST' });
            return {
              method: 'PUT' as const,
              url: response.uploadURL,
            };
          }}
          onComplete={async (result: UploadResult<Record<string, unknown>, Record<string, unknown>>) => {
            const uploadedUrls = result.successful.map((file) => file.uploadURL);
            
            // Process each uploaded file
            for (const url of uploadedUrls) {
              try {
                await apiRequest('/api/objects/set-policy', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ mediaUrl: url })
                });
              } catch (error) {
                console.error('Error setting media policy:', error);
              }
            }
            
            onFilesChange([...uploadedFiles, ...uploadedUrls]);
          }}
          buttonClassName="flex items-center gap-2"
        >
          <Upload className="h-4 w-4" />
          Upload Files
        </ObjectUploader>

        <Dialog open={showYoutubeDialog} onOpenChange={setShowYoutubeDialog}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
              data-testid="button-add-youtube"
            >
              <Youtube className="h-4 w-4" />
              Add YouTube Link
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add YouTube Video</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="youtube-url">YouTube Video URL</Label>
                <Input
                  id="youtube-url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  data-testid="input-youtube-url"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowYoutubeDialog(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={addYouTubeLink}
                  data-testid="button-add-youtube-confirm"
                >
                  Add Video
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Live Video Preview */}
      {isRecording && (
        <Card>
          <CardContent className="p-4">
            <video
              ref={videoRef}
              className="w-full max-w-md mx-auto rounded-lg"
              muted
              autoPlay
              playsInline
            />
            <div className="text-center mt-3">
              <div className="bg-red-600 text-white px-3 py-1 rounded-full inline-flex items-center gap-2 text-sm font-medium">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                Recording: {formatRecordingTime(recordingTime)}
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Click "Stop Recording" when finished. No time limit - record as long as needed.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Uploaded Files Preview */}
      {uploadedFiles.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-medium text-gray-700">Uploaded Media:</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {uploadedFiles.map((file, index) => (
              <div key={index} className="relative group">
                <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                  {isYouTubeUrl(file) ? (
                    <div className="w-full h-full relative bg-black">
                      <iframe
                        src={getYouTubeEmbedUrl(file)}
                        className="w-full h-full"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        title={`YouTube video ${index + 1}`}
                      />
                      <div className="absolute top-2 left-2 bg-red-600 text-white px-2 py-1 rounded text-xs">
                        YouTube
                      </div>
                    </div>
                  ) : file.includes('video') || file.includes('webm') || file.includes('.mp4') ? (
                    <VideoPlayer
                      src={file}
                      className="w-full h-full"
                    />
                  ) : (
                    <img
                      src={file}
                      alt="Uploaded media"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                  data-testid={`button-remove-media-${index}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      
      <p className="text-xs text-gray-500">
        You can record videos for any duration, take photos, upload files, or add YouTube links to document incidents. 
        For long recordings over 100MB, upload time may vary. All media will be reviewed before publication.
      </p>
    </div>
  );
}