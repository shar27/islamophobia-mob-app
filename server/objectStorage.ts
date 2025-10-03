

import express, { Request, Response } from "express";
import multer from "multer";
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";

const router = express.Router();

/* ------------------ ENV CONFIG ------------------ */
const STORAGE_ACCOUNT =
  process.env.AZURE_STORAGE_ACCOUNT || "";
  console.log("AZURE STORAGE ACCOUNT:", STORAGE_ACCOUNT);

const STORAGE_KEY =
  process.env.AZURE_STORAGE_KEY || "";
const PENDING_CONTAINER =
  process.env.PENDING_CONTAINER || "pending-incidents";
const PUBLIC_CONTAINER =
  process.env.PUBLIC_CONTAINER || "public-incidents";

if (!STORAGE_ACCOUNT || !STORAGE_KEY) {
  console.warn(
    "⚠️ Missing Azure storage configuration. Ensure AZURE_STORAGE_ACCOUNT and AZURE_STORAGE_KEY are set."
  );
}

const credential = new StorageSharedKeyCredential(STORAGE_ACCOUNT, STORAGE_KEY);
const blobService = new BlobServiceClient(
  `https://${STORAGE_ACCOUNT}.blob.core.windows.net`,
  credential
);

/* ------------------ MULTER CONFIG ------------------ */
const upload = multer({ storage: multer.memoryStorage() });

/* ------------------ UPLOAD ROUTE ------------------ */
/**
 * POST /api/objects/upload
 * Uploads a file to Azure Blob Storage -> pending-incidents container.
 */
router.post("/upload", upload.single("file"), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const { originalname, buffer, mimetype } = req.file;
    const containerClient = blobService.getContainerClient(PENDING_CONTAINER);

    // Ensure container exists (creates only if missing)
    await containerClient.createIfNotExists({ access: "container" });

    // Use timestamp + random suffix to prevent overwrites
    const uniqueName = `${Date.now()}-${originalname}`;
    const blockBlobClient = containerClient.getBlockBlobClient(uniqueName);

    await blockBlobClient.uploadData(buffer, {
      blobHTTPHeaders: { blobContentType: mimetype || "application/octet-stream" },
    });

    console.log(`✅ Uploaded ${uniqueName} to ${PENDING_CONTAINER}`);

    return res.json({
      pendingUrl: blockBlobClient.url,
      storageKey: `${PENDING_CONTAINER}/${uniqueName}`,
    });
  } catch (err: any) {
    console.error("❌ Upload failed:", err.message || err);
    return res.status(500).json({
      error: "Failed to upload file",
      details: err.message || "Unknown error",
    });
  }
});

/* ------------------ PUBLISH ROUTE ------------------ */
/**
 * PUT /api/objects/set-policy
 * Moves blob from pending -> public container and deletes source.
 */
router.put("/set-policy", async (req: Request, res: Response) => {
  try {
    const { mediaUrl } = req.body;
    if (!mediaUrl) {
      return res.status(400).json({ error: "mediaUrl is required to apply policy" });
    }

    // Parse container + blob name from full URL
    const url = new URL(mediaUrl);
    const [, containerName, ...blobParts] = url.pathname.split("/");
    const blobName = blobParts.join("/");

    if (!containerName || !blobName) {
      return res.status(400).json({ error: "Invalid mediaUrl format" });
    }

    // Source blob reference
    const sourceContainer = blobService.getContainerClient(containerName);
    const sourceBlob = sourceContainer.getBlobClient(blobName);

    const exists = await sourceBlob.exists();
    if (!exists) {
      return res.status(404).json({ error: "Blob not found in storage" });
    }

    // Copy to public container
    const destContainer = blobService.getContainerClient(PUBLIC_CONTAINER);
    await destContainer.createIfNotExists({ access: "container" });

    const destBlob = destContainer.getBlockBlobClient(blobName);
    console.log(`🚀 Copying from ${sourceBlob.url} → ${destBlob.url}`);
    const copyPoller = await destBlob.beginCopyFromURL(sourceBlob.url);
    await copyPoller.pollUntilDone();

    // Delete source blob after successful copy
    await sourceBlob.delete();

    return res.json({
      success: true,
      message: "✅ Media published to public container",
      publicUrl: destBlob.url,
      storageKey: `${PUBLIC_CONTAINER}/${blobName}`,
    });
  } catch (error: any) {
    console.error("❌ Azure set-policy error:", error.message || error);
    return res.status(500).json({
      error: "Failed to apply policy",
      details: error.message || "Unknown error",
    });
  }
});

export default router;
