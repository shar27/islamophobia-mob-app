import 'dotenv/config'
import { incidents, type Incident, type InsertIncident } from "@shared/schema";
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

  // Already an array → coerce items to strings & trim
  if (Array.isArray(input)) {
    const arr = input
      .map((v) => (typeof v === "string" ? v : String(v)))
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return arr.length ? arr : null;
  }

  // Single string (accepts either "https://..." or "{https://...}")
  if (typeof input === "string") {
    const s = input.trim();
    if (!s) return null;

    // Handle accidental "{url}" brace format people paste from PG arrays
    if (s.startsWith("{") && s.endsWith("}")) {
      const inner = s.slice(1, -1).trim();
      return inner ? [inner] : null;
    }

    // Handle JSON-encoded string array if someone sends '["url"]'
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

  // Anything else (object, number, etc.) → stringify single item
  try {
    const s = JSON.stringify(input);
    return s ? [s] : null;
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

    // ✅ Normalize fields that can be undefined/empty and especially mediaFiles for JSONB
    const normalizedMedia = normalizeMediaFiles((insertIncident as any).mediaFiles);
    const normalizedIncidentTime =
      insertIncident.incidentTime && insertIncident.incidentTime.trim().length > 0
        ? insertIncident.incidentTime
        : null;

    const [incident] = await db
      .insert(incidents)
      .values({
        id: incidentId,
        title: insertIncident.title,
        description: insertIncident.description,
        location: insertIncident.location,
        latitude: insertIncident.latitude,
        longitude: insertIncident.longitude,
        incidentType: insertIncident.incidentType,
        severity: insertIncident.severity,
        incidentDate: new Date(insertIncident.incidentDate), // ensure Date for Drizzle/PG
        incidentTime: normalizedIncidentTime,
        contactEmail: insertIncident.contactEmail || null,
        allowContact: insertIncident.allowContact,
        mediaFiles: normalizedMedia, // ✅ will be serialized as valid JSONB array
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
