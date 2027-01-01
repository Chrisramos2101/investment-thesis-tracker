CREATE SCHEMA "investment_thesis_management";
--> statement-breakpoint
CREATE SCHEMA "research_management";
--> statement-breakpoint
CREATE SCHEMA "user_access_management";
--> statement-breakpoint
CREATE TABLE "user_access_management"."users" (
	"user_id" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"role" text NOT NULL,
	"workspace_status" text DEFAULT 'active' NOT NULL,
	"date_joined" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"anonymized_at" timestamp with time zone,
	"retention_hold" boolean DEFAULT false NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_access_management"."thesis_permissions" (
	"permission_id" text PRIMARY KEY NOT NULL,
	"collaborator_user_id" text NOT NULL,
	"thesis_id" text NOT NULL,
	"access_level" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_access_management"."admin_user_audit_events" (
	"audit_event_id" text PRIMARY KEY NOT NULL,
	"administrator_user_id" text NOT NULL,
	"affected_user_id" text NOT NULL,
	"action" text NOT NULL,
	"previous_value" text NOT NULL,
	"new_value" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investment_thesis_management"."assumptions" (
	"assumption_id" text PRIMARY KEY NOT NULL,
	"thesis_id" text NOT NULL,
	"description" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investment_thesis_management"."investment_theses" (
	"thesis_id" text PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"title" text NOT NULL,
	"investment_name" text NOT NULL,
	"reasoning" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"retention_hold" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investment_thesis_management"."risks" (
	"risk_id" text PRIMARY KEY NOT NULL,
	"thesis_id" text NOT NULL,
	"description" text NOT NULL,
	"severity" text NOT NULL,
	"mitigation" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investment_thesis_management"."thesis_revisions" (
	"revision_id" text PRIMARY KEY NOT NULL,
	"thesis_id" text NOT NULL,
	"changed_by_user_id" text,
	"changed_by_name" text NOT NULL,
	"change_summary" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research_management"."research_evidence" (
	"evidence_id" text PRIMARY KEY NOT NULL,
	"thesis_id" text NOT NULL,
	"added_by_user_id" text,
	"added_by_name" text NOT NULL,
	"source_type" text NOT NULL,
	"title" text NOT NULL,
	"source_url" text,
	"summary" text NOT NULL,
	"date_added" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_access_management"."thesis_permissions" ADD CONSTRAINT "thesis_permissions_collaborator_user_id_users_user_id_fk" FOREIGN KEY ("collaborator_user_id") REFERENCES "user_access_management"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_access_management"."thesis_permissions" ADD CONSTRAINT "thesis_permissions_thesis_id_investment_theses_thesis_id_fk" FOREIGN KEY ("thesis_id") REFERENCES "investment_thesis_management"."investment_theses"("thesis_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_thesis_management"."assumptions" ADD CONSTRAINT "assumptions_thesis_id_investment_theses_thesis_id_fk" FOREIGN KEY ("thesis_id") REFERENCES "investment_thesis_management"."investment_theses"("thesis_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_thesis_management"."investment_theses" ADD CONSTRAINT "investment_theses_owner_user_id_users_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "user_access_management"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_thesis_management"."risks" ADD CONSTRAINT "risks_thesis_id_investment_theses_thesis_id_fk" FOREIGN KEY ("thesis_id") REFERENCES "investment_thesis_management"."investment_theses"("thesis_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_thesis_management"."thesis_revisions" ADD CONSTRAINT "thesis_revisions_thesis_id_investment_theses_thesis_id_fk" FOREIGN KEY ("thesis_id") REFERENCES "investment_thesis_management"."investment_theses"("thesis_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_thesis_management"."thesis_revisions" ADD CONSTRAINT "thesis_revisions_changed_by_user_id_users_user_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "user_access_management"."users"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_management"."research_evidence" ADD CONSTRAINT "research_evidence_thesis_id_investment_theses_thesis_id_fk" FOREIGN KEY ("thesis_id") REFERENCES "investment_thesis_management"."investment_theses"("thesis_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_management"."research_evidence" ADD CONSTRAINT "research_evidence_added_by_user_id_users_user_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "user_access_management"."users"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "thesis_permissions_thesis_collaborator_unique" ON "user_access_management"."thesis_permissions" USING btree ("thesis_id","collaborator_user_id");