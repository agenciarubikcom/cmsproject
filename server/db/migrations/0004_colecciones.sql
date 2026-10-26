CREATE TABLE "banner_positions" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"key" text,
	"enabled" boolean,
	CONSTRAINT "banner_positions_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "menus" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "menus_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "module_placements" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"module_id" text,
	CONSTRAINT "module_placements_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "note_templates" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"page_type" text,
	"active" boolean,
	CONSTRAINT "note_templates_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "reusable_modules" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"type" text,
	"active" boolean,
	CONSTRAINT "reusable_modules_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "banner_positions" ADD CONSTRAINT "banner_positions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "menus" ADD CONSTRAINT "menus_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_placements" ADD CONSTRAINT "module_placements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_templates" ADD CONSTRAINT "note_templates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reusable_modules" ADD CONSTRAINT "reusable_modules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "module_placements_module_idx" ON "module_placements" USING btree ("tenant_id","module_id");
--> statement-breakpoint
-- Datos (ADR 0028): los ítems de cada documento pasan a su tabla, en el mismo orden y con versión 1. En
-- `documents` queda solo lo que no es un ítem. Un ítem sin id (no debería haber) se descarta; si hay ids
-- repetidos queda el primero.
INSERT INTO "note_templates" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by", "page_type", "active")
SELECT d."tenant_id", e.value->>'id', (e.ord - 1)::integer, left(coalesce(e.value->>'name', ''), 200), e.value, 1, d."updated_at", d."updated_by", e.value->>'pageType', CASE WHEN jsonb_typeof(e.value->'active') = 'boolean' THEN (e.value->'active')::boolean END
FROM "documents" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d."data"->'templates') = 'array' THEN d."data"->'templates' ELSE '[]'::jsonb END) WITH ORDINALITY AS e(value, ord)
WHERE d."module" = 'noteTemplates' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "reusable_modules" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by", "type", "active")
SELECT d."tenant_id", e.value->>'id', (e.ord - 1)::integer, left(coalesce(e.value->>'name', ''), 200), e.value, 1, d."updated_at", d."updated_by", e.value->>'type', CASE WHEN jsonb_typeof(e.value->'active') = 'boolean' THEN (e.value->'active')::boolean END
FROM "documents" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d."data"->'modules') = 'array' THEN d."data"->'modules' ELSE '[]'::jsonb END) WITH ORDINALITY AS e(value, ord)
WHERE d."module" = 'modulos' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "module_placements" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by", "module_id")
SELECT d."tenant_id", e.value->>'id', (e.ord - 1)::integer, left(coalesce(e.value->>'name', ''), 200), e.value, 1, d."updated_at", d."updated_by", e.value->>'moduleId'
FROM "documents" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d."data"->'placements') = 'array' THEN d."data"->'placements' ELSE '[]'::jsonb END) WITH ORDINALITY AS e(value, ord)
WHERE d."module" = 'modulos' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "menus" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by")
SELECT d."tenant_id", e.value->>'id', (e.ord - 1)::integer, left(coalesce(e.value->>'name', ''), 200), e.value, 1, d."updated_at", d."updated_by"
FROM "documents" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d."data"->'menus') = 'array' THEN d."data"->'menus' ELSE '[]'::jsonb END) WITH ORDINALITY AS e(value, ord)
WHERE d."module" = 'menus' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "banner_positions" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by", "key", "enabled")
SELECT d."tenant_id", e.value->>'id', (e.ord - 1)::integer, left(coalesce(e.value->>'name', ''), 200), e.value, 1, d."updated_at", d."updated_by", e.value->>'key', CASE WHEN jsonb_typeof(e.value->'enabled') = 'boolean' THEN (e.value->'enabled')::boolean END
FROM "documents" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d."data"->'positions') = 'array' THEN d."data"->'positions' ELSE '[]'::jsonb END) WITH ORDINALITY AS e(value, ord)
WHERE d."module" = 'banners' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "documents" SET "data" = "data" - 'templates' WHERE "module" = 'noteTemplates';
--> statement-breakpoint
UPDATE "documents" SET "data" = "data" - 'modules' - 'placements' WHERE "module" = 'modulos';
--> statement-breakpoint
UPDATE "documents" SET "data" = "data" - 'menus' WHERE "module" = 'menus';
--> statement-breakpoint
UPDATE "documents" SET "data" = "data" - 'positions' WHERE "module" = 'banners';
