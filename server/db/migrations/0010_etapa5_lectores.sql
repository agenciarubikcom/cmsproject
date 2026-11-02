CREATE TABLE "reader_external_identities" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"reader_id" text NOT NULL,
	"provider" text NOT NULL,
	"issuer" text NOT NULL,
	"subject" text NOT NULL,
	"provider_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reader_external_identities_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "reader_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"reader_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "reader_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"reader_id" text NOT NULL,
	"purpose" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "readers" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text DEFAULT '' NOT NULL,
	"email" text NOT NULL,
	"password_hash" text,
	"status" text NOT NULL,
	"email_verified_at" timestamp with time zone,
	"marketing_consent" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone,
	CONSTRAINT "readers_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "reader_external_identities" ADD CONSTRAINT "reader_external_identities_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reader_external_identities" ADD CONSTRAINT "reader_external_identities_tenant_id_reader_id_readers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","reader_id") REFERENCES "public"."readers"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reader_sessions" ADD CONSTRAINT "reader_sessions_tenant_id_reader_id_readers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","reader_id") REFERENCES "public"."readers"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reader_tokens" ADD CONSTRAINT "reader_tokens_tenant_id_reader_id_readers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","reader_id") REFERENCES "public"."readers"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readers" ADD CONSTRAINT "readers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reader_identities_issuer_subject_key" ON "reader_external_identities" USING btree ("tenant_id","issuer","subject");--> statement-breakpoint
CREATE INDEX "reader_sessions_reader_idx" ON "reader_sessions" USING btree ("tenant_id","reader_id");--> statement-breakpoint
CREATE INDEX "reader_tokens_reader_idx" ON "reader_tokens" USING btree ("tenant_id","reader_id");--> statement-breakpoint
CREATE UNIQUE INDEX "readers_tenant_email_key" ON "readers" USING btree ("tenant_id","email");