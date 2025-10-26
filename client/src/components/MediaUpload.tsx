import { useState, useRef, useEffect } from "react";
import Webcam from "react-webcam";
import { Video, X, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RecordingForm, type RecordingFormValues } from "@/components/RecordingForm";

interface MediaUploadProps {
  uploadedFiles: string[];
  onFilesChange: (newFiles: string[]) => void;
}

export function MediaUpload({ uploadedFiles, onFilesChange }: MediaUploadProps) {
  const [showCamera, setShowCamera] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [uploading, setUploading] = useState(false);

  // Azure upload state
  const [uploadedBlobName, setUploadedBlobName] = useState<string | null>(null);
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState<string | null>(null);
  const [canFlip, setCanFlip] = useState(false);

  // Webcam related state
  const FACING_MODE_USER = "user";
  const FACING_MODE_ENVIRONMENT = "environment";
  const [facingMode, setFacingMode] = useState<"user" | "environment">(FACING_MODE_ENVIRONMENT);

  const webcamRef = useRef<Webcam>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
useEffect(() => {
  navigator.mediaDevices.enumerateDevices().then((devices) => {
    const cameras = devices.filter((d) => d.kind === "videoinput");
    setCanFlip(cameras.length > 1);
  });
}, []);

  // Initialize camera
  const initializeCamera = () => {
    setShowCamera(true);
    setCameraReady(false);
  };

  // Called when camera stream is ready
  const handleUserMedia = (stream: MediaStream) => {
    console.log("Camera ready, stream:", stream);
    setCameraReady(true);
  };

  // Start recording using react-webcam stream
  const startRecording = async () => {
    try {
      if (!webcamRef.current?.stream) {
        alert("Camera not ready. Please wait a moment and try again.");
        return;
      }

      const stream = webcamRef.current.stream as MediaStream;

      setIsRecording(true);
      setRecordingTime(0);

      const chunks: BlobPart[] = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";

      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        setRecordedBlob(blob);
        setIsRecording(false);
        stream.getTracks().forEach((t) => t.stop()); // stop camera when done
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      recorder.start();
      setMediaRecorder(recorder);
      timerRef.current = setInterval(() => setRecordingTime((t) => t + 1), 1000);
    } catch (err) {
      console.error("Camera/mic access error:", err);
      alert("Could not access camera/microphone.");
    }
  };

  const stopRecording = () => {
    mediaRecorder?.requestData();
    mediaRecorder?.stop();
    setShowCamera(false);
    setCameraReady(false);
  };

  const flipCamera = () => {
    setFacingMode((prev) =>
      prev === FACING_MODE_USER ? FACING_MODE_ENVIRONMENT : FACING_MODE_USER
    );
  };

  const handleDirectUpload = async () => {
    if (!recordedBlob) return alert("No file to upload.");
    setUploading(true);

    try {
      const ext = recordedBlob.type.includes("image")
        ? recordedBlob.type.split("/")[1] || "png"
        : "webm";
      const formData = new FormData();
      formData.append("file", recordedBlob, `incident-${Date.now()}.${ext}`);

      const uploadResponse = await fetch("/api/objects/upload", {
        method: "POST",
        body: formData,
      });

      if (!uploadResponse.ok)
        throw new Error(`Upload failed: ${uploadResponse.status}`);

      const data = await uploadResponse.json();
      const blobName = data.pendingUrl.split("/").pop()?.split("?")[0] || "";
      setUploadedBlobName(blobName);
      setUploadedBlobUrl(data.pendingUrl);
      setRecordedBlob(null);
    } catch (err: any) {
      console.error("❌ Upload failed:", err);
      alert(`Upload failed: ${err.message || err}`);
    } finally {
      setUploading(false);
    }
  };

  const handleMetadataSubmit = async (values: RecordingFormValues) => {
    if (!uploadedBlobUrl) return alert("❌ No uploaded file URL found.");
    const payload = {
      title: values.title,
      location: values.location,
      incidentDate: values.incidentDate,
      incidentTime: values.incidentTime,
      incidentType: values.incidentType,
      severity: "medium",
      mediaFiles: [uploadedBlobName],
    };

    const response = await fetch("/api/media-incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error("❌ Server rejected metadata");
      alert("❌ Failed to save metadata.");
      return;
    }

    alert("✅ Metadata submitted successfully! Pending review.");
    setUploadedBlobName(null);
    setUploadedBlobUrl(null);
  };

  const formatRecordingTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="space-y-4">
      {!uploadedBlobName && !showCamera && (
        <Button
          onClick={initializeCamera}
          variant="outline"
          size="sm"
          className="bg-red-500 text-white"
        >
          <Video className="h-4 w-4 mr-2" /> Record Video
        </Button>
      )}

      {showCamera && (
        <Card>
          <CardContent className="p-4">
            <Webcam
              key={facingMode}
              ref={webcamRef}
              onUserMedia={handleUserMedia}
              className="w-full h-64 max-w-md mx-auto rounded-lg bg-black"
              mirrored={facingMode === FACING_MODE_USER}
              audio={true}
              videoConstraints={{
                facingMode,
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }}
            />
            <div className="text-center mt-3 flex flex-col gap-2 items-center">
              {!cameraReady && (
                <div className="text-sm text-muted-foreground">
                  Initializing camera...
                </div>
              )}
              {isRecording && (
                <div className="bg-red-600 text-white px-3 py-1 rounded-full inline-flex items-center gap-2 text-sm font-medium">
                  Recording: {formatRecordingTime(recordingTime)}
                </div>
              )}
              <div className="flex gap-3">
                {!isRecording && cameraReady && (
                  <Button onClick={startRecording} className="bg-red-500 text-white">
                    Start Recording
                  </Button>
                )}
                {isRecording && (
                  <Button onClick={stopRecording} className="bg-red-500 text-white">
                    Stop Recording
                  </Button>
                )}
                {canFlip && cameraReady && (
                  <Button variant="secondary" onClick={flipCamera}>
                    <RefreshCcw className="h-4 w-4 mr-2" /> Flip Camera
                  </Button>
                )}
                {!isRecording && (
                  <Button variant="outline" onClick={() => { setShowCamera(false); setCameraReady(false); }}>
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {recordedBlob && !uploadedBlobName && (
        <Card>
          <CardContent className="p-4 space-y-4">
            <video src={URL.createObjectURL(recordedBlob)} controls className="w-full rounded-lg" />
            <Button
              onClick={handleDirectUpload}
              disabled={uploading}
              className="w-full bg-primary text-white"
            >
              {uploading ? "Uploading..." : "Upload & Continue"}
            </Button>
            <Button onClick={() => setRecordedBlob(null)} variant="destructive" className="w-full">
              <X className="h-4 w-4 mr-2" /> Discard
            </Button>
          </CardContent>
        </Card>
      )}

      {uploadedBlobName && (
        <Card>
          <CardContent className="p-4">
            <h2 className="text-lg font-semibold mb-4">Complete Incident Details</h2>
            <RecordingForm blobName={uploadedBlobName} onSubmit={handleMetadataSubmit} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
