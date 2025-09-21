import { useState } from "react";
import type { ReactNode } from "react";
import Uppy from "@uppy/core";
import { DashboardModal } from "@uppy/react";
import XHRUpload from "@uppy/xhr-upload";
import type { UploadResult } from "@uppy/core";
import { Button } from "@/components/ui/button";

interface ObjectUploaderProps {
  maxNumberOfFiles?: number;
  maxFileSize?: number;
  allowedFileTypes?: string[];
  onComplete?: (
    result: UploadResult<Record<string, unknown>, Record<string, unknown>>
  ) => void;
  buttonClassName?: string;
  children: ReactNode;
}

/**
 * ObjectUploader component that works with Azure Blob Storage
 * via a standard Express POST endpoint.
 */
export function ObjectUploader({
  maxNumberOfFiles = 1,
  maxFileSize = 104857600, // 100MB default
  allowedFileTypes = ["image/*", "video/*"],
  onComplete,
  buttonClassName,
  children,
}: ObjectUploaderProps) {
  const [showModal, setShowModal] = useState(false);
  const [uppy] = useState(() =>
    new Uppy({
      restrictions: {
        maxNumberOfFiles,
        maxFileSize,
        allowedFileTypes,
      },
      autoProceed: false,
    })
      .use(XHRUpload, {
        endpoint: "/api/objects/upload",
        formData: true,
        fieldName: "file", // must match multer field name
      })
      .on("complete", (result) => {
        console.log("✅ Upload complete:", result);
        const uploadedUrl = result.successful?.[0]?.response?.body?.pendingUrl;
        if (uploadedUrl) {
          console.log("📦 Uploaded blob:", uploadedUrl);
          onComplete?.(uploadedUrl); // pass just the URL, not the whole result
        } else {
          console.warn("⚠️ Upload finished but no pendingUrl returned", result);
        }
      })

  );

  return (
    <div>
      <Button
        onClick={() => setShowModal(true)}
        className={buttonClassName}
        data-testid="upload-media-button"
      >
        {children}
      </Button>

      <DashboardModal
        uppy={uppy}
        open={showModal}
        onRequestClose={() => setShowModal(false)}
        proudlyDisplayPoweredByUppy={false}
        note="Upload images (.jpg, .png, .gif) or videos (.mp4, .webm, .mov) up to 100MB"
      />
    </div>
  );
}
