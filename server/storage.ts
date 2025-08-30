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

export class DatabaseStorage implements IStorage {
  async getIncidents(): Promise<Incident[]> {
    return await db.select().from(incidents).orderBy(desc(incidents.createdAt));
  }

  async getApprovedIncidents(): Promise<Incident[]> {
    return await db.select().from(incidents)
      .where(eq(incidents.isApproved, "approved"))
      .orderBy(desc(incidents.createdAt));
  }

  async getIncidentById(id: string): Promise<Incident | undefined> {
    const [incident] = await db.select().from(incidents).where(eq(incidents.id, id));
    return incident || undefined;
  }

  async createIncident(insertIncident: InsertIncident): Promise<Incident> {
    const incidentId = crypto.randomUUID();
    const shareableUrl = `${process.env.NODE_ENV === 'production' ? 'https://islamophobiauk.co.uk' : process.env.REPLIT_DOMAINS?.split(',')[0] || 'localhost:5000'}/incident/${incidentId}`;
    
    // Create incident with pending status initially
    const [incident] = await db
      .insert(incidents)
      .values({
        id: incidentId,
        ...insertIncident,
        incidentDate: new Date(insertIncident.incidentDate),
        incidentTime: insertIncident.incidentTime || null,
        contactEmail: insertIncident.contactEmail || null,
        shareableUrl,
        isApproved: 'pending'
      })
      .returning();

    // Process AI auto-approval
    try {
      const approvalResult = await processNewIncidentApproval(incident);
      
      if (approvalResult.approved) {
        // Update the incident to approved status
        await this.updateIncidentApproval(incident.id, 'approved');
        incident.isApproved = 'approved';
        console.log(`[AUTO-APPROVAL] Auto-approved incident: ${incident.title}`);
      } else {
        console.log(`[AUTO-APPROVAL] Incident flagged for manual review: ${approvalResult.reasoning}`);
      }
    } catch (error) {
      console.error('[AUTO-APPROVAL] Error during AI approval process:', error);
      // If AI approval fails, leave as pending for manual review
    }

    return incident;
  }

  async getIncidentsByDateRange(startDate: Date, endDate: Date): Promise<Incident[]> {
    return await db.select().from(incidents)
      .where(
        and(
          gte(incidents.incidentDate, startDate),
          lte(incidents.incidentDate, endDate),
          eq(incidents.isApproved, "approved")
        )
      )
      .orderBy(desc(incidents.createdAt));
  }

  async getIncidentsBySeverity(severities: string[]): Promise<Incident[]> {
    if (severities.length === 0) return this.getApprovedIncidents();
    
    return await db.select().from(incidents)
      .where(
        and(
          or(...severities.map(severity => eq(incidents.severity, severity))),
          eq(incidents.isApproved, "approved")
        )
      )
      .orderBy(desc(incidents.createdAt));
  }

  async getAllIncidents(): Promise<Incident[]> {
    return await db.select().from(incidents).orderBy(desc(incidents.createdAt));
  }

  async updateIncidentApproval(id: string, status: 'approved' | 'rejected' | 'pending'): Promise<void> {
    await db.update(incidents)
      .set({ isApproved: status })
      .where(eq(incidents.id, id));
  }

  async deleteIncident(id: string): Promise<void> {
    await db.delete(incidents).where(eq(incidents.id, id));
  }

  async searchIncidentsByLocation(query: string): Promise<Incident[]> {
    return await db.select().from(incidents)
      .where(
        and(
          ilike(incidents.location, `%${query}%`),
          eq(incidents.isApproved, "approved")
        )
      )
      .orderBy(desc(incidents.createdAt));
  }
}

export const storage = new DatabaseStorage();