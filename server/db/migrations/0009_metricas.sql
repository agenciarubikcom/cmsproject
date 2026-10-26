CREATE TABLE "daily_visitors" (
	"tenant_id" text NOT NULL,
	"day" date NOT NULL,
	"visitors" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "daily_visitors_tenant_id_day_pk" PRIMARY KEY("tenant_id","day")
);
--> statement-breakpoint
CREATE TABLE "page_views" (
	"tenant_id" text NOT NULL,
	"day" date NOT NULL,
	"kind" text NOT NULL,
	"ref_id" text DEFAULT '' NOT NULL,
	"referrer" text NOT NULL,
	"device" text NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "page_views_tenant_id_day_kind_ref_id_referrer_device_pk" PRIMARY KEY("tenant_id","day","kind","ref_id","referrer","device")
);
--> statement-breakpoint
CREATE TABLE "visitor_hashes" (
	"tenant_id" text NOT NULL,
	"day" date NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "visitor_hashes_tenant_id_day_hash_pk" PRIMARY KEY("tenant_id","day","hash")
);
--> statement-breakpoint
ALTER TABLE "daily_visitors" ADD CONSTRAINT "daily_visitors_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_views" ADD CONSTRAINT "page_views_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_views_ref_idx" ON "page_views" USING btree ("tenant_id","kind","ref_id","day");