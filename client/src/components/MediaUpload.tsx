import { useState, useRef, useEffect } from "react";
import { Video, X, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RecordingForm, type RecordingFormValues } from "@/components/RecordingForm";

export function MediaUpload() {
  const [isRecording, setIsRecording] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [uploading, setUploading] = useState(false);

  // ✅ New state
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [currentDeviceIndex, setCurrentDeviceIndex] = useState<number>(0);

  // ✅ Azure upload state
  const [uploadedBlobName, setUploadedBlobName] = useState<string | null>(null);
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ✅ Detect iOS Safari
  const isIOS = () =>
   /iPad|iPhone|iPod/.test(navigator.userAgent) &&
  typeof (window as any).MSStream === "undefined";

  useEffect(() => {
    if (mediaStream && videoRef.current) {
      videoRef.current.srcObject = mediaStream;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play().catch((err) => console.warn("Autoplay blocked:", err));
      };
    }
  }, [mediaStream]);

  // ✅ Get list of available cameras (needed for iOS switching)
  const enumerateCameras = async () => {
    try {
      await navigator.mediaDevices.getUserMedia({ video: true }); // request once so labels are visible
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === "videoinput");
      setAvailableCameras(cams);
    } catch (err) {
      console.warn("Could not enumerate devices:", err);
    }
  };

  const getStream = async (
    mode: "user" | "environment" = facingMode,
    deviceId?: string
  ) => {
    // stop previous stream tracks
    mediaStream?.getTracks().forEach((t) => t.stop());

    const constraints = deviceId
      ? { video: { deviceId: { exact: deviceId } }, audio: true }
      : { video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true };

    return await navigator.mediaDevices.getUserMedia(constraints);
  };

  const startRecording = async () => {
    try {
      if (isIOS() && availableCameras.length === 0) {
        await enumerateCameras();
      }

      const stream = await getStream();
      setMediaStream(stream);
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
        stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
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
  };

  // ✅ Flip camera with smart detection
  const flipCamera = async () => {
    try {
      if (isIOS() && availableCameras.length > 1) {
        const nextIndex = (currentDeviceIndex + 1) % availableCameras.length;
        const nextDevice = availableCameras[nextIndex];
        const stream = await getStream(undefined, nextDevice.deviceId);
        setMediaStream(stream);
        setCurrentDeviceIndex(nextIndex);
      } else {
        const newMode = facingMode === "user" ? "environment" : "user";
        setFacingMode(newMode);
        const stream = await getStream(newMode);
        setMediaStream(stream);
      }
    } catch (err) {
      console.error("Failed to flip camera:", err);
      alert("Could not switch camera.");
    }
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
      {!uploadedBlobName && (
        <Button onClick={startRecording} variant="outline" size="sm" className="bg-red-500 text-white">
          <Video className="h-4 w-4 mr-2" /> Record Video
        </Button>
      )}

      {isRecording && (
        <Card>
          <CardContent className="p-4">
            <video
              ref={videoRef}
              className="w-full h-64 max-w-md mx-auto rounded-lg bg-black"
              muted
              autoPlay
              playsInline
            />
            <div className="text-center mt-3 flex flex-col gap-2 items-center">
              <div className="bg-red-600 text-white px-3 py-1 rounded-full inline-flex items-center gap-2 text-sm font-medium">
                Recording: {formatRecordingTime(recordingTime)}
              </div>
              <div className="flex gap-3">
                <Button onClick={stopRecording} className="bg-red-500 text-white">
                  Stop Recording
                </Button>
                {availableCameras.length > 1 || !isIOS() ? (
                  <Button variant="secondary" onClick={flipCamera}>
                    <RefreshCcw className="h-4 w-4 mr-2" /> Flip Camera
                  </Button>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {recordedBlob && !uploadedBlobName && (
        <Card>
          <CardContent className="p-4 space-y-4">
            <video src={URL.createObjectURL(recordedBlob)} controls className="w-full rounded-lg" />
            <Button onClick={handleDirectUpload} disabled={uploading} className="w-full bg-primary text-white">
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
