import { useState, useRef, useEffect } from "react";
import { Video, X } from "lucide-react";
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

  // ✅ NEW STATE: store both blobName and full pendingUrl
  const [uploadedBlobName, setUploadedBlobName] = useState<string | null>(null);
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mediaStream && videoRef.current) {
      videoRef.current.srcObject = mediaStream;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play().catch((err) => {
          console.warn("Autoplay blocked:", err);
        });
      };
    }
  }, [mediaStream]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });

      setMediaStream(stream);
      setIsRecording(true);
      setRecordingTime(0);

      const chunks: BlobPart[] = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";

      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        console.log("🎥 Final Blob Size:", blob.size, "bytes");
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
    if (mediaRecorder) {
      mediaRecorder.requestData();
      mediaRecorder.stop();
    }
  };

  const handleLocalFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      console.log("📂 Selected file:", file.name, file.size, "bytes");
      setRecordedBlob(file);
    }
  };

  const handleDirectUpload = async () => {
    if (!recordedBlob) return alert("No file to upload.");
    console.log("⬆️ Uploading file. Size:", recordedBlob.size, "bytes");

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
      console.log("✅ Uploaded to Azure:", data.pendingUrl);

      // ✅ Save both blob name & full URL
      const blobName = data.pendingUrl.split("/").pop()?.split("?")[0] || "";
      setUploadedBlobName(blobName);
      setUploadedBlobUrl(data.pendingUrl);

      setRecordedBlob(null); // clear preview
    } catch (err: any) {
      console.error("❌ Upload failed:", err);
      alert(`Upload failed: ${err.message || err}`);
    } finally {
      setUploading(false);
    }
  };

  const handleMetadataSubmit = async (values: RecordingFormValues) => {
    console.log("📝 Submitting metadata:", values);

    if (!uploadedBlobUrl) {
      alert("❌ No uploaded file URL found.");
      return;
    }

    const payload = {
      title: values.title,
      location: values.location,
      incidentDate: values.incidentDate,
      incidentTime: values.incidentTime,
      incidentType: values.incidentType,
      severity: "medium",
      mediaFiles: [uploadedBlobName], // ✅ Use full Azure URL
    };

    console.log("📦 Final payload to POST:", payload);

    const response = await fetch("/api/media-incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      console.error("❌ Server rejected metadata:", error);
      alert("❌ Failed to save metadata. Check console for details.");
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
        <>
          <Button onClick={startRecording} variant="outline" size="sm">
            <Video className="h-4 w-4 mr-2" /> Record Video
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Upload from Device
          </Button>
          <input
            type="file"
            accept="image/*,video/*"
            ref={fileInputRef}
            className="hidden"
            onChange={handleLocalFileSelect}
          />
        </>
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
            <div className="text-center mt-3">
              <div className="bg-red-600 text-white px-3 py-1 rounded-full inline-flex items-center gap-2 text-sm font-medium">
                Recording: {formatRecordingTime(recordingTime)}
              </div>
              <Button onClick={stopRecording} className="mt-3 bg-red-500 text-white">
                Stop Recording
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {recordedBlob && !uploadedBlobName && (
        <Card>
          <CardContent className="p-4 space-y-4">
            {recordedBlob.type.startsWith("video/") ? (
              <video src={URL.createObjectURL(recordedBlob)} controls className="w-full rounded-lg" />
            ) : (
              <img src={URL.createObjectURL(recordedBlob)} alt="Preview" className="w-full rounded-lg" />
            )}

            <Button
              onClick={handleDirectUpload}
              disabled={uploading}
              className="w-full bg-primary text-white"
            >
              {uploading ? "Uploading..." : "Upload & Continue"}
            </Button>
            <Button
              onClick={() => setRecordedBlob(null)}
              variant="destructive"
              className="w-full"
            >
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
