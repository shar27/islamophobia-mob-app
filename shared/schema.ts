import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const incidents = pgTable("incidents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull(),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  incidentType: text("incident_type").notNull(),
  severity: text("severity").notNull(),
  incidentDate: timestamp("incident_date").notNull(),
  incidentTime: text("incident_time"),
  contactEmail: text("contact_email"),
  allowContact: text("allow_contact").default("no").notNull(), // yes, no
  mediaFiles: text("media_files").array(), // URLs to uploaded media files (images and videos)
  shareableUrl: text("shareable_url"), // Generated shareable URL for social media
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  isApproved: text("is_approved").default("pending").notNull(), // pending, approved, rejected
});

export const insertIncidentSchema = createInsertSchema(incidents).omit({
  id: true,
  createdAt: true,
  isApproved: true,
  shareableUrl: true,
}).extend({
  title: z.string().min(5, "Title must be at least 5 characters").max(200, "Title too long"),
  description: z.string().min(10, "Description must be at least 10 characters").max(2000, "Description too long"),
  location: z.string().min(2, "Location is required").max(200, "Location too long"),
  incidentType: z.enum(["verbal", "physical", "online", "workplace", "education", "public", "property", "other"]),
  severity: z.enum(["low", "medium", "high"]),
  incidentDate: z.string().min(1, "Incident date is required"),
  incidentTime: z.string().optional(),
  contactEmail: z.string().optional().refine((email) => !email || z.string().email().safeParse(email).success, "Invalid email format"),
  allowContact: z.enum(["yes", "no"]).default("no"),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  mediaFiles: z.array(z.string()).optional().default([]), // Support images and videos
}).refine((data) => {
  // Additional validation: ensure UK coordinates
  const ukBounds = {
    minLat: 49.5,
    maxLat: 60.5,
    minLng: -8.5,
    maxLng: 2.0
  };
  
  return data.latitude >= ukBounds.minLat && 
         data.latitude <= ukBounds.maxLat &&
         data.longitude >= ukBounds.minLng && 
         data.longitude <= ukBounds.maxLng;
}, {
  message: "Coordinates must be within UK boundaries",
  path: ["latitude"]
});

export type InsertIncident = z.infer<typeof insertIncidentSchema>;
export type Incident = typeof incidents.$inferSelect;

// Sentiment posts table for persistent storage
export const sentimentPosts = pgTable("sentiment_posts", {
  id: varchar("id").primaryKey(),
  content: text("content").notNull(),
  platform: text("platform").notNull(),
  author: text("author").notNull(),
  searchTerm: text("search_term").notNull(),
  location: text("location"),
  url: text("url"),
  timestamp: timestamp("timestamp").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertSentimentPostSchema = createInsertSchema(sentimentPosts).omit({
  createdAt: true,
});

export type InsertSentimentPost = z.infer<typeof insertSentimentPostSchema>;
export type SentimentPost = typeof sentimentPosts.$inferSelect;
