CREATE TYPE "public"."distribution_method" AS ENUM('equal', 'energy', 'custom', 'split_60_40');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('consumer', 'producer', 'prosumer');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'operator');--> statement-breakpoint
CREATE TABLE "app_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"display_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" DEFAULT 'operator' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "distribution_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distribution_id" uuid NOT NULL,
	"member_id" uuid,
	"member_name" text NOT NULL,
	"member_email" text,
	"member_pod" text,
	"energy_kwh" numeric(14, 3) DEFAULT '0' NOT NULL,
	"weight" numeric(18, 6) NOT NULL,
	"percentage" numeric(12, 6) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "distributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"reference_period" text NOT NULL,
	"payment_date" date,
	"gross_amount" numeric(14, 2) NOT NULL,
	"reserve_percent" numeric(5, 2) DEFAULT '0' NOT NULL,
	"reserve_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
	"net_amount" numeric(14, 2) NOT NULL,
	"method" "distribution_method" NOT NULL,
	"recipient_count" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"pod" text,
	"role" "member_role" DEFAULT 'consumer' NOT NULL,
	"shared_energy_kwh" numeric(14, 3) DEFAULT '0' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "distribution_allocations" ADD CONSTRAINT "distribution_allocations_distribution_id_distributions_id_fk" FOREIGN KEY ("distribution_id") REFERENCES "public"."distributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_allocations" ADD CONSTRAINT "distribution_allocations_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "allocations_distribution_idx" ON "distribution_allocations" USING btree ("distribution_id");--> statement-breakpoint
CREATE INDEX "allocations_member_idx" ON "distribution_allocations" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "distributions_created_at_idx" ON "distributions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "members_name_idx" ON "members" USING btree ("name");