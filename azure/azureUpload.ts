import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { BlobServiceClient, StorageSharedKeyCredential } from "@azure/storage-blob";

const STORAGE_ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT!;
const STORAGE_KEY = process.env.AZURE_STORAGE_KEY!;
const PENDING_CONTAINER = process.env.PENDING_CONTAINER || "pending-incidents";
const PUBLIC_CONTAINER = process.env.PUBLIC_CONTAINER || "public-incidents";

const credential = new StorageSharedKeyCredential(STORAGE_ACCOUNT, STORAGE_KEY);
const blobService = new BlobServiceClient(`https://${STORAGE_ACCOUNT}.blob.core.windows.net`, credential);

/**
 * 1️⃣ Upload Function → stores file in pending container
 */
app.http("upload", {
  methods: ["POST"],
  authLevel: "function",
  handler: async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      const formData = await req.formData();
      const fileEntry = formData.get("file");

      // ✅ Explicit runtime check
      if (!(fileEntry instanceof File)) {
        return {
          status: 400,
          jsonBody: { error: "Invalid or missing file upload" },
        };
      }

      // At this point TS knows fileEntry is a File
      const file = fileEntry as File;

      const pendingContainer = blobService.getContainerClient(PENDING_CONTAINER);
      await pendingContainer.createIfNotExists();

      const blobName = `${Date.now()}-${file.name}`;
      const blockBlob = pendingContainer.getBlockBlobClient(blobName);

      const arrayBuffer = await file.arrayBuffer();
      await blockBlob.uploadData(arrayBuffer, {
        blobHTTPHeaders: { blobContentType: file.type },
      });

      return {
        status: 200,
        jsonBody: {
          success: true,
          blobName,
          pendingUrl: blockBlob.url,
        },
      };
    } catch (err: any) {
      console.error("Azure upload failed:", err);
      return {
        status: 500,
        jsonBody: {
          error: "Upload failed",
          details: err.message || "Unknown error",
        },
      };
    }
  },
});

/**
 * 2️⃣ Publish Function → moves blob from pending → public
 */
app.http("publish", {
  methods: ["PUT"],
  authLevel: "function",
  handler: async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      const { blobName } = await req.json();
      if (!blobName) return { status: 400, jsonBody: { error: "blobName is required" } };

      const pendingContainer = blobService.getContainerClient(PENDING_CONTAINER);
      const publicContainer = blobService.getContainerClient(PUBLIC_CONTAINER);

      const sourceBlob = pendingContainer.getBlockBlobClient(blobName);
      if (!(await sourceBlob.exists())) {
        return { status: 404, jsonBody: { error: "Blob not found" } };
      }

      const destBlob = publicContainer.getBlockBlobClient(blobName);
      ctx.log(`🚀 Publishing → ${PUBLIC_CONTAINER}/${blobName}`);

      const poller = await destBlob.beginCopyFromURL(sourceBlob.url);
      await poller.pollUntilDone();
      await sourceBlob.delete();

      return {
        status: 200,
        jsonBody: {
          success: true,
          publicUrl: destBlob.url,
          storageKey: `${PUBLIC_CONTAINER}/${blobName}`,
        },
      };
    } catch (error: any) {
      ctx.error("❌ Publish failed:", error.message);
      return { status: 500, jsonBody: { error: error.message || "Failed to publish" } };
    }
  },
});
