CREATE TABLE "incidents" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"location" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"incident_type" text NOT NULL,
	"severity" text NOT NULL,
	"incident_date" timestamp NOT NULL,
	"incident_time" text,
	"contact_email" text,
	"allow_contact" text DEFAULT 'no' NOT NULL,
	"media_files" jsonb,
	"shareable_url" text,
	"created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"is_approved" text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentiment_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"content" text NOT NULL,
	"platform" text NOT NULL,
	"author" text NOT NULL,
	"search_term" text NOT NULL,
	"location" text,
	"url" text,
	"timestamp" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
