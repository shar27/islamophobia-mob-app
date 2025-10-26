import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  doublePrecision,
  jsonb,
  varchar,
  boolean
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

/* ----------------------- INCIDENTS ----------------------- */
export const incidents = pgTable("incidents", {
  // Seed + app use string IDs (slugs, UUIDs, etc.) → keep as text, no default
  id: text("id").primaryKey(),

  title: text("title").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull(),

  // keep full precision for map coords
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),

  incidentType: text("incident_type").notNull(),
  severity: text("severity").notNull(),

  // your seed used timestamp without tz; this is fine
  incidentDate: timestamp("incident_date").notNull(),
  incidentTime: text("incident_time"),
  contactEmail: text("contact_email"),
  allowContact: text("allow_contact").default("no").notNull(),

  // store as JSONB array of URLs
  mediaFiles: jsonb("media_files").$type<string[] | null>(),

  shareableUrl: text("shareable_url"),

  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  isApproved: text("is_approved").default("pending").notNull(),
  sourceUrl: varchar("source_url", { length: 500 }),
  partnerId: varchar("partner_id", { length: 100 }),
  verifiedBy: varchar("verified_by", { length: 100 }),
});

export const insertIncidentSchema = createInsertSchema(incidents)
  .omit({
    id: true,
    createdAt: true,
    isApproved: true,
    shareableUrl: true,
  })
  .extend({
    title: z.string().min(5).max(200),
    description: z.string().min(10).max(2000),
    location: z.string().min(2).max(200),
    incidentType: z.enum([
      "verbal",
      "physical",
      "online",
      "workplace",
      "education",
      "public",
      "property",
      "other",
    ]),
    severity: z.enum(["low", "medium", "high"]),
    incidentDate: z.string().min(1),
    incidentTime: z.enum([
  "Morning",
  "Afternoon",
  "Evening",
  "Unknown",
]).default("Unknown"),
    contactEmail: z
      .string()
      .optional()
      .refine(
        (email) => !email || z.string().email().safeParse(email).success,
        "Invalid email format"
      ),
    allowContact: z.enum(["yes", "no"]).default("no"),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    mediaFiles: z.array(z.string()).optional().default([]),
    sourceUrl: z.string().optional().nullable(),
partnerId: z.string().optional().nullable(),
verifiedBy: z.string().optional().nullable(),
  })
  .refine(
    (data) => {
      const uk = { minLat: 49.5, maxLat: 60.5, minLng: -8.5, maxLng: 2.0 };
      return (
        data.latitude >= uk.minLat &&
        data.latitude <= uk.maxLat &&
        data.longitude >= uk.minLng &&
        data.longitude <= uk.maxLng
      );
    },
    { message: "Coordinates must be within UK boundaries", path: ["latitude"] }
  );

export type InsertIncident = z.infer<typeof insertIncidentSchema>;
export type Incident = typeof incidents.$inferSelect;


/* ----------------------- MEDIA INCIDENTS ----------------------- */


export const mediaIncidents = pgTable("media_incidents", {
  id: text("id").primaryKey(),

  // Basic user-provided info
  title: text("title").notNull(),
  location: text("location").notNull(),

  // Optional metadata (we'll fill more later)
  incidentDate: timestamp("incident_date").notNull(),
  incidentTime: text("incident_time").default("Unknown"),
  incidentType: text("incident_type").default("verbal"),
  severity: text("severity").default("medium"),

  // Uploaded media URLs (pending container)
  mediaFiles: jsonb("media_files").$type<string[] | null>(),

  // Status: pending by default, admin moves to published/rejected
  status: text("status").default("pending").notNull(),

  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertMediaIncidentSchema = createInsertSchema(mediaIncidents)
  .omit({ id: true, createdAt: true, status: true })
  .extend({
    title: z.string().min(5).max(200),
    location: z.string().min(2).max(200),
    incidentDate: z.string().min(1),
    incidentTime: z.enum(["Morning", "Afternoon", "Evening", "Unknown"]).default("Unknown"),
    incidentType: z.enum([
      "verbal",
      "physical",
      "online",
      "workplace",
      "education",
      "public",
      "property",
      "other",
    ]).default("verbal"),
    severity: z.enum(["low", "medium", "high"]).default("medium"),
mediaFiles: z.array(z.string()).nonempty(),
  });

export type InsertMediaIncident = z.infer<typeof insertMediaIncidentSchema>;
export type MediaIncident = typeof mediaIncidents.$inferSelect;




/* ------------------- SENTIMENT POSTS --------------------- */
export const sentimentPosts = pgTable("sentiment_posts", {
  // scheduler uses string ids like "sentiment_..."; make it text PK
  id: text("id").primaryKey(),

  content: text("content").notNull(),
  platform: text("platform").notNull(),
  author: text("author").notNull(),

  searchTerm: text("search_term").notNull(),

  location: text("location"),
  url: text("url"),

  // exists in DB; used by API ordering/windowing
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull(),

  createdAt: timestamp("created_at", { withTimezone: true })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const insertSentimentPostSchema = createInsertSchema(sentimentPosts).omit({
  createdAt: true,
});
export type InsertSentimentPost = z.infer<typeof insertSentimentPostSchema>;
export type SentimentPost = typeof sentimentPosts.$inferSelect;


/* ----------------------- PARTNERS ----------------------- */
export const partners = pgTable("partners", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  domain: varchar("domain", { length: 255 }).notNull(),
  entraIdEmail: varchar("entra_id_email", { length: 255 }).unique(),
  entraIdObjectId: varchar("entra_id_object_id", { length: 255 }).unique(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`),
  isActive: boolean("is_active").default(true),
  settings: jsonb("settings").$type<Record<string, any> | null>().default({}),
});

export const insertPartnerSchema = createInsertSchema(partners)
  .extend({
    name: z.string().min(1).max(100),
    domain: z.string().min(3).max(255),
    entraIdEmail: z.string().email().optional().nullable(),
    entraIdObjectId: z.string().optional().nullable(),
    isActive: z.boolean().default(true),
    settings: z.record(z.any()).optional().default({}),
  });

export type InsertPartner = z.infer<typeof insertPartnerSchema>;
export type Partner = typeof partners.$inferSelect;