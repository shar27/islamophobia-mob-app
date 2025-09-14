import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  doublePrecision,
  jsonb,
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
    severity: z.enum(["low", "medium", "high"]),
    incidentTime: z.enum([
      "Morning",
      "Afternoon",
      "Evening",
      "Notsure",
    ]),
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
