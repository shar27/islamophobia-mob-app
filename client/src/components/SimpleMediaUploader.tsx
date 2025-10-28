import React, { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Upload } from "lucide-react";

interface SimpleMediaUploaderProps {
  uploadedFiles: string[];
  onFilesChange: (newFiles: string[]) => void;
}

export function SimpleMediaUploader({
  uploadedFiles,
  onFilesChange,
}: SimpleMediaUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadedBlobName, setUploadedBlobName] = useState<string | null>(null);
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState<string | null>(null);

  // ✅ Ref to the hidden file input
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (file: File) => {
    if (!file) return alert("❌ No file selected.");
    setUploading(true);

    try {
      const ext = file.type.split("/")[1] || "webm";
      const formData = new FormData();
      formData.append("file", file, `incident-${Date.now()}.${ext}`);

      const uploadResponse = await fetch("/api/objects/upload", {
        method: "POST",
        body: formData,
      });

      if (!uploadResponse.ok)
        throw new Error(`Upload failed: ${uploadResponse.status}`);

      const data = await uploadResponse.json();
      const blobName =
        data.pendingUrl.split("/").pop()?.split("?")[0] || "";
      setUploadedBlobName(blobName);
      setUploadedBlobUrl(data.pendingUrl);

      const newFiles = [...uploadedFiles, data.pendingUrl];
      onFilesChange(newFiles);
    } catch (err: any) {
      console.error("❌ Upload failed:", err);
      alert(`Upload failed: ${err.message || err}`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        type="file"
        accept="video/*,image/*"
        ref={fileInputRef}
        className="hidden"
        disabled={uploading}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileUpload(file);
        }}
      />

      {/* ✅ Button triggers the hidden input */}
      <Button
        type="button"
        variant="outline"
        className="flex items-center gap-2"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
      >
        <Upload className="w-4 h-4" />
        {uploading ? "Uploading..." : "Upload Media"}
      </Button>

      {uploadedFiles.length > 0 && (
        <div className="mt-2 space-y-1 text-xs text-gray-600">
          {uploadedFiles.map((url, i) => (
            <div key={i}>
              ✅{" "}
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-blue-600"
              >
                {url.split("/").pop()}
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
