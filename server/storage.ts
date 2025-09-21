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

/** Normalize mediaFiles to a clean string[] for JSONB storage. */
function normalizeMediaFiles(input: unknown): string[] | null {
  if (input == null) return null;

  if (Array.isArray(input)) {
    const arr = input
      .map((v) => (typeof v === "string" ? v : String(v)))
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return arr.length ? arr : null;
  }

  if (typeof input === "string") {
    const s = input.trim();
    if (!s) return null;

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
            .filter((x: string) => x.length > 0);
          return arr.length ? arr : null;
        }
        if (typeof parsed === "string") {
          const one = parsed.trim();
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
    await db.delete(incidents).where(eq(incidents.id, id));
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
 * We accept coords because media_incidents does not store latitude/longitude.
 * This DOES NOT alter the IStorage interface or any existing routes.
 */
export async function publishMediaIncidentToIncidents(
  media: MediaIncident,
  coords: { latitude: number; longitude: number },
  overrides?: Partial<Pick<
    InsertIncident,
    "description" | "incidentType" | "severity" | "incidentTime" | "mediaFiles"
  >>
): Promise<Incident> {
  const incidentDateStr = ensureDateString(media.incidentDate);

  const insertPayload: InsertIncident = {
    title: media.title,
    description:
      overrides?.description ??
      `Reported incident: ${media.title} — ${media.location}.`,
    location: media.location,
    latitude: coords.latitude,
    longitude: coords.longitude,
    incidentType: (overrides?.incidentType ?? (media.incidentType as any) ?? "verbal") as InsertIncident["incidentType"],
    severity: (overrides?.severity ?? (media.severity as any) ?? "medium") as InsertIncident["severity"],
    incidentDate: incidentDateStr,
    incidentTime: normalizeIncidentTime(overrides?.incidentTime ?? media.incidentTime),
    allowContact: "no", // ✅ explicitly add default
    mediaFiles: overrides?.mediaFiles ?? (media.mediaFiles ?? []),
  };

  return storage.createIncident(insertPayload);
}

