CREATE TABLE "portada_objects" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"type" text,
	CONSTRAINT "portada_objects_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "portada_pages" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"slug" text,
	"template_id" text,
	"category_id" text,
	CONSTRAINT "portada_pages_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "portada_templates" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"page_type" text,
	CONSTRAINT "portada_templates_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "portada_objects" ADD CONSTRAINT "portada_objects_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portada_pages" ADD CONSTRAINT "portada_pages_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portada_templates" ADD CONSTRAINT "portada_templates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portada_pages_template_idx" ON "portada_pages" USING btree ("tenant_id","template_id");
--> statement-breakpoint
-- Datos (ADR 0028, Portada): estructuras, bloques y páginas pasan a sus tablas, en el mismo orden y con
-- versión 1; en `documents` queda solo `schemaVersion`. Los bloques son un mapa por id en el documento:
-- el orden no significa nada (posición 0, se ordenan por id).
--> statement-breakpoint
INSERT INTO "portada_templates" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by", "page_type")
SELECT d."tenant_id", e.value->>'id', (e.ord - 1)::integer, left(coalesce(e.value->>'description', ''), 200), e.value, 1, d."updated_at", d."updated_by", e.value->>'pageType'
FROM "documents" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d."data"->'templates') = 'array' THEN d."data"->'templates' ELSE '[]'::jsonb END) WITH ORDINALITY AS e(value, ord)
WHERE d."module" = 'portada' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "portada_objects" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by", "type")
SELECT d."tenant_id", e.value->>'id', 0, left(coalesce(e.value->>'name', ''), 200), e.value, 1, d."updated_at", d."updated_by", e.value->>'type'
FROM "documents" d, jsonb_each(CASE WHEN jsonb_typeof(d."data"->'objects') = 'object' THEN d."data"->'objects' ELSE '{}'::jsonb END) AS e(key, value)
WHERE d."module" = 'portada' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "portada_pages" ("tenant_id", "id", "position", "name", "data", "version", "updated_at", "updated_by", "slug", "template_id", "category_id")
SELECT d."tenant_id", e.value->>'id', (e.ord - 1)::integer, left(coalesce(e.value->>'name', ''), 200), e.value, 1, d."updated_at", d."updated_by", e.value->>'slug', e.value->>'templateId', e.value->>'categoryId'
FROM "documents" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d."data"->'pages') = 'array' THEN d."data"->'pages' ELSE '[]'::jsonb END) WITH ORDINALITY AS e(value, ord)
WHERE d."module" = 'portada' AND jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value->'id') = 'string'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "documents" SET "data" = "data" - 'templates' - 'objects' - 'pages' WHERE "module" = 'portada';
