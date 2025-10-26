import 'dotenv/config'
import {
  incidents,
  type Incident,
  type InsertIncident,
  // ✅ import the MediaIncident type from your shared schema (media_incidents table)
  type MediaIncident,
} from "@shared/schema";
import { db } from "./db";
import { eq, gte, lte, and, or, ilike, desc } from "drizzle-orm";
import crypto from "crypto";
import { processNewIncidentApproval } from "./ai-approval";
import { BlobServiceClient, StorageSharedKeyCredential } from "@azure/storage-blob";


export interface IStorage {
  getIncidents(): Promise<Incident[]>;
  getApprovedIncidents(): Promise<Incident[]>;
  getAllIncidents(): Promise<Incident[]>;
  getIncidentById(id: string): Promise<Incident | undefined>;
  createIncident(incident: InsertIncident): Promise<Incident>;
  updateIncidentApproval(id: string, status: 'approved' | 'rejected' | 'pending'): Promise<void>;
  deleteIncident(id: string): Promise<void>;
  getIncidentsByDateRange(startDate: Date, endDate: Date): Promise<Incident[]>;
  getIncidentsBySeverity(severity: string[]): Promise<Incident[]>;
  searchIncidentsByLocation(query: string): Promise<Incident[]>;
}

/** Normalize mediaFiles to a clean string[] for JSONB storage. 
 * ✅ Extract just filenames from URLs to avoid storing full URLs without SAS tokens
 */
function normalizeMediaFiles(input: unknown): string[] | null {
  if (input == null) return null;

  if (Array.isArray(input)) {
    const arr = input
      .map((v) => (typeof v === "string" ? v : String(v)))
      .map((s) => s.trim())
      .map((s) => {
        // ✅ If it's a full URL, extract just the filename
        if (s.startsWith('http')) {
          return s.split('/').pop()?.split('?')[0] || s;
        }
        return s;
      })
      .filter((s) => s.length > 0);
    return arr.length ? arr : null;
  }

  if (typeof input === "string") {
    const s = input.trim();
    if (!s) return null;

    // ✅ If it's a full URL, extract just the filename
    if (s.startsWith('http')) {
      const filename = s.split('/').pop()?.split('?')[0];
      return filename ? [filename] : null;
    }

    if (s.startsWith("{") && s.endsWith("}")) {
      const inner = s.slice(1, -1).trim();
      return inner ? [inner] : null;
    }

    if ((s.startsWith("[") && s.endsWith("]")) || (s.startsWith('"') && s.endsWith('"'))) {
      try {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) {
          const arr = parsed
            .map((v: unknown) => (typeof v === "string" ? v : String(v)))
            .map((x: string) => x.trim())
            .map((x: string) => {
              // ✅ Extract filename from URL
              if (x.startsWith('http')) {
                return x.split('/').pop()?.split('?')[0] || x;
              }
              return x;
            })
            .filter((x: string) => x.length > 0);
          return arr.length ? arr : null;
        }
        if (typeof parsed === "string") {
          const one = parsed.trim();
          // ✅ Extract filename from URL
          if (one.startsWith('http')) {
            const filename = one.split('/').pop()?.split('?')[0];
            return filename ? [filename] : null;
          }
          return one ? [one] : null;
        }
      } catch {
        // fall through to treat as plain string
      }
    }

    return [s];
  }

  try {
    const s = JSON.stringify(input);
    return s ? [s] : null;
  } catch {
    return null;
  }
}

/** Coerce incidentTime to the allowed set used by your InsertIncident schema. */
function normalizeIncidentTime(value: unknown): "Morning" | "Afternoon" | "Evening" | "Unknown" {
  const v = (typeof value === "string" ? value : "").trim();
  if (v === "Morning" || v === "Afternoon" || v === "Evening" || v === "Unknown") return v;
  return "Unknown";
}

/** Format a date (UTC date string) as YYYY-MM-DD for InsertIncident.incidentDate */
function ensureDateString(d: Date | string): string {
  if (d instanceof Date) return d.toISOString();
  // If it is already a string, assume upstream validated with Zod; still return as is
  return d;
}

// Resolve an Azure public blob name from a mediaFiles entry.
// Returns null when the entry isn't a public-blob URL/filename (e.g., YouTube/Twitter IDs).
function resolvePublicBlobName(entry: string, publicContainer: string): string | null {
  try {
    if (entry.includes("://")) {
      const u = new URL(entry);
      const m = u.pathname.match(new RegExp(`/${publicContainer}/([^?]+)$`));
      if (m && m[1]) return decodeURIComponent(m[1]);
      return null;
    }
    if (/\.(webm|mp4|mov|m4v|mp3|wav|jpg|jpeg|png|gif)$/i.test(entry)) {
      return entry.trim();
    }
    return null;
  } catch {
    return null;
  }
}


export class DatabaseStorage implements IStorage {
  async getIncidents(): Promise<Incident[]> {
    return await db.select().from(incidents).orderBy(desc(incidents.createdAt));
  }

  async getApprovedIncidents(): Promise<Incident[]> {
    return await db
      .select()
      .from(incidents)
      .where(eq(incidents.isApproved, "approved"))
      .orderBy(desc(incidents.createdAt));
  }

  async getIncidentById(id: string): Promise<Incident | undefined> {
    const [incident] = await db.select().from(incidents).where(eq(incidents.id, id));
    return incident || undefined;
  }

  async createIncident(insertIncident: InsertIncident): Promise<Incident> {
    const incidentId = crypto.randomUUID();

    const baseHost =
      process.env.NODE_ENV === "production"
        ? "https://islamophobiauk.co.uk"
        : (process.env.REPLIT_DOMAINS?.split(",")[0] || "http://localhost:8080");

    const shareableUrl = `${baseHost}/incident/${incidentId}`;

    const normalizedMedia = normalizeMediaFiles((insertIncident as any).mediaFiles);
    const normalizedIncidentTime = normalizeIncidentTime(insertIncident.incidentTime);

    const [incident] = await db
      .insert(incidents)
      .values({
        id: incidentId,
        title: insertIncident.title,
        // If a caller passes empty description, generate a minimal one server-side
        description:
          (insertIncident.description && insertIncident.description.trim().length > 0)
            ? insertIncident.description
            : `Reported incident in ${insertIncident.location}.`,
        location: insertIncident.location,
        latitude: insertIncident.latitude,
        longitude: insertIncident.longitude,
        incidentType: insertIncident.incidentType,
        severity: insertIncident.severity,
        incidentDate: new Date(insertIncident.incidentDate), // ensure Date for Drizzle/PG
        incidentTime: normalizedIncidentTime,
        // contact fields are optional; allowContact defaults to "no" in schema, but we persist whatever comes
        contactEmail: insertIncident.contactEmail || null,
        allowContact: insertIncident.allowContact ?? "no",
        mediaFiles: normalizedMedia, // serialized as JSONB array
        shareableUrl,
        isApproved: "pending",
      partnerId: insertIncident.partnerId || null, // ← maps to partner_id
sourceUrl: insertIncident.sourceUrl || null,   // ← maps to source_url

      })
      .returning();

    // AI auto-approval (best-effort)
    try {
      const approvalResult = await processNewIncidentApproval(incident);
      if (approvalResult.approved) {
        await this.updateIncidentApproval(incident.id, "approved");
        incident.isApproved = "approved";
        console.log(`[AUTO-APPROVAL] Auto-approved incident: ${incident.title}`);
      } else {
        console.log(
          `[AUTO-APPROVAL] Incident flagged for manual review: ${approvalResult.reasoning}`,
        );
      }
    } catch (error) {
      console.error("[AUTO-APPROVAL] Error during AI approval process:", error);
      // leave as pending
    }

    return incident;
  }

  async getIncidentsByDateRange(startDate: Date, endDate: Date): Promise<Incident[]> {
    return await db
      .select()
      .from(incidents)
      .where(
        and(
          gte(incidents.incidentDate, startDate),
          lte(incidents.incidentDate, endDate),
          eq(incidents.isApproved, "approved"),
        ),
      )
      .orderBy(desc(incidents.createdAt));
  }

  async getIncidentsBySeverity(severities: string[]): Promise<Incident[]> {
    if (severities.length === 0) return this.getApprovedIncidents();

    return await db
      .select()
      .from(incidents)
      .where(
        and(
          or(...severities.map((severity) => eq(incidents.severity, severity))),
          eq(incidents.isApproved, "approved"),
        ),
      )
      .orderBy(desc(incidents.createdAt));
  }

  async getAllIncidents(): Promise<Incident[]> {
    return await db.select().from(incidents).orderBy(desc(incidents.createdAt));
  }

  async updateIncidentApproval(id: string, status: "approved" | "rejected" | "pending"): Promise<void> {
    await db.update(incidents).set({ isApproved: status }).where(eq(incidents.id, id));
  }

async deleteIncident(id: string): Promise<void> {
  // Load row first so we can see mediaFiles before the DB row is gone
  const incident = await db.query.incidents.findFirst({
    where: eq(incidents.id, id),
  });

  // Best-effort: delete any blobs in the PUBLIC container
  if (incident?.mediaFiles?.length) {
    const ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT || "";
    const KEY     = process.env.AZURE_STORAGE_KEY || "";
    const PUBLIC  = process.env.PUBLIC_CONTAINER || "public-incidents";

    if (!ACCOUNT || !KEY) {
      console.warn("[DEL] Missing AZURE_STORAGE_ACCOUNT/KEY — skipping blob cleanup");
    } else {
      const credential  = new StorageSharedKeyCredential(ACCOUNT, KEY);
      const service     = new BlobServiceClient(`https://${ACCOUNT}.blob.core.windows.net`, credential);
      const container   = service.getContainerClient(PUBLIC);

      for (const m of incident.mediaFiles) {
        try {
          // --- NEW: skip non-Azure entries (e.g., YouTube/Twitter IDs)
          if (!m.includes("blob.core.windows.net") && !/\.(webm|mp4|mov|m4v|mp3|wav|jpg|jpeg|png|gif)$/i.test(m)) {
            console.log("[DEL] skip non-Azure mediaFiles entry:", m);
            continue;
          }

          let blobName: string | null = null;

          if (m.includes("://")) {
            // Full URL → require it to be in your PUBLIC container
            const u = new URL(m);
            const match = u.pathname.match(new RegExp(`^/${PUBLIC}/(.+)$`));
            if (match && match[1]) {
              blobName = decodeURIComponent(match[1]);
            } else {
              console.log("[DEL] skip URL not in public container:", u.pathname);
              continue;
            }
          } else {
            // Plain filename (from our own publish step)
            blobName = m.trim();
          }

          if (!blobName) {
            console.log("[DEL] skip empty blobName derived from:", m);
            continue;
          }

          const blob = container.getBlobClient(blobName);
          const exists = await blob.exists();
          console.log(`[DEL] target "${PUBLIC}/${blobName}" exists?`, exists);

          const result = await blob.deleteIfExists();
          console.log(`[DEL] deleteIfExists "${PUBLIC}/${blobName}":`, result.succeeded ? "deleted" : "not-found");
        } catch (e) {
          console.warn("[DEL] blob cleanup error for", m, e);
        }
      }
    }
  }

  // Finally remove the DB row
  await db.delete(incidents).where(eq(incidents.id, id));
  console.log("[DEL] DB incident deleted:", id);
}

  async searchIncidentsByLocation(query: string): Promise<Incident[]> {
    return await db
      .select()
      .from(incidents)
      .where(and(ilike(incidents.location, `%${query}%`), eq(incidents.isApproved, "approved")))
      .orderBy(desc(incidents.createdAt));
  }
}

export const storage = new DatabaseStorage();

/**
 * ✅ Helper used by admin approval flow to copy a media incident into the main incidents table.
 * Accepts partial data from `media_incidents` and uses safe defaults so missing fields don't break.
 */
export async function publishMediaIncidentToIncidents(
  media: MediaIncident, // strict typing
  coords: { latitude: number; longitude: number },
  overrides?: Partial<Pick<
    InsertIncident,
    "description" | "incidentType" | "severity" | "incidentTime" | "mediaFiles"
  >>
): Promise<Incident> {
  const incidentDateStr = ensureDateString(media.incidentDate);

  const insertPayload: InsertIncident = {
    title: media.title,
    description: overrides?.description ?? `Reported incident: ${media.title} — ${media.location}.`,
    location: media.location,
    latitude: coords.latitude,
    longitude: coords.longitude,
    incidentType: (overrides?.incidentType ?? media.incidentType) as InsertIncident["incidentType"],
    severity: (overrides?.severity ?? media.severity) as InsertIncident["severity"],
    incidentDate: incidentDateStr,
    incidentTime: normalizeIncidentTime(overrides?.incidentTime ?? media.incidentTime),
    allowContact: "no",
    mediaFiles: overrides?.mediaFiles ?? (media.mediaFiles ?? []),
  };

  return storage.createIncident(insertPayload);
}

