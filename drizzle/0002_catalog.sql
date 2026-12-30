CREATE SCHEMA "catalog";
--> statement-breakpoint
CREATE TYPE "catalog"."parameter_kind" AS ENUM('number', 'range', 'option');--> statement-breakpoint
CREATE TYPE "catalog"."preference" AS ENUM('higher', 'lower', 'none');--> statement-breakpoint
CREATE TYPE "catalog"."revision_status" AS ENUM('draft', 'in_review', 'published', 'superseded');--> statement-breakpoint
CREATE TYPE "catalog"."visibility" AS ENUM('public', 'internal');--> statement-breakpoint
CREATE TABLE "catalog"."category" (
	"id" smallint PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"singular" text NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "category_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "catalog"."category" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."category_parameter" (
	"category_id" smallint NOT NULL,
	"parameter_id" smallint NOT NULL,
	"position" smallint NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"highlighted" boolean DEFAULT false NOT NULL,
	CONSTRAINT "category_parameter_category_id_parameter_id_pk" PRIMARY KEY("category_id","parameter_id")
);
--> statement-breakpoint
ALTER TABLE "catalog"."category_parameter" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."component" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "catalog"."component_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"part_number" text NOT NULL,
	"part_number_key" text GENERATED ALWAYS AS (upper(regexp_replace(replace(part_number, ',', '.'), '(?<!\d)\.|\.(?!\d)|[^A-Za-z0-9.]', '', 'g'))) STORED NOT NULL,
	"category_id" smallint NOT NULL,
	"manufacturer_id" integer NOT NULL,
	"visibility" "catalog"."visibility" DEFAULT 'public' NOT NULL,
	"published_revision_id" integer,
	"search_text" text DEFAULT '' NOT NULL,
	"search" "tsvector" DEFAULT ''::tsvector NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "component_slug_unique" UNIQUE("slug"),
	CONSTRAINT "component_part_number" UNIQUE("manufacturer_id","part_number_key")
);
--> statement-breakpoint
ALTER TABLE "catalog"."component" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."manufacturer" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "catalog"."manufacturer_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "manufacturer_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "catalog"."manufacturer" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."parameter" (
	"id" smallint PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"kind" "catalog"."parameter_kind" NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"preference" "catalog"."preference" DEFAULT 'none' NOT NULL,
	CONSTRAINT "parameter_key_unique" UNIQUE("key"),
	CONSTRAINT "parameter_key_free" CHECK (key not in ('kategorie', 'q', 'hersteller', 'sortierung', 'seite', 'teil'))
);
--> statement-breakpoint
ALTER TABLE "catalog"."parameter" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."parameter_option" (
	"parameter_id" smallint NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "parameter_option_parameter_id_key_pk" PRIMARY KEY("parameter_id","key")
);
--> statement-breakpoint
ALTER TABLE "catalog"."parameter_option" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."procurement" (
	"component_id" integer PRIMARY KEY NOT NULL,
	"price_cents" integer NOT NULL,
	"lead_time_weeks" smallint NOT NULL,
	"note" text
);
--> statement-breakpoint
ALTER TABLE "catalog"."procurement" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."revision" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "catalog"."revision_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"component_id" integer NOT NULL,
	"number" smallint NOT NULL,
	"status" "catalog"."revision_status" DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"change_note" text DEFAULT '' NOT NULL,
	"author_id" text NOT NULL,
	"reviewer_id" text,
	"review_comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	CONSTRAINT "revision_number" UNIQUE("component_id","number"),
	CONSTRAINT "revision_of_component" UNIQUE("id","component_id"),
	CONSTRAINT "revision_four_eyes" CHECK (reviewer_id is distinct from author_id),
	CONSTRAINT "revision_reviewed" CHECK (status not in ('published', 'superseded') or reviewer_id is not null)
);
--> statement-breakpoint
ALTER TABLE "catalog"."revision" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "catalog"."revision_value" (
	"revision_id" integer NOT NULL,
	"parameter_id" smallint NOT NULL,
	"min" double precision,
	"typ" double precision,
	"max" double precision,
	"option_key" text,
	"condition" text,
	"low" double precision GENERATED ALWAYS AS (coalesce(min, typ)) STORED,
	"high" double precision GENERATED ALWAYS AS (coalesce(max, typ)) STORED,
	CONSTRAINT "revision_value_revision_id_parameter_id_pk" PRIMARY KEY("revision_id","parameter_id"),
	CONSTRAINT "revision_value_filled" CHECK ((num_nonnulls(min, typ, max) > 0) <> (option_key is not null)),
	CONSTRAINT "revision_value_ordered" CHECK (min <= typ and typ <= max and min <= max)
);
--> statement-breakpoint
ALTER TABLE "catalog"."revision_value" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "catalog"."category_parameter" ADD CONSTRAINT "category_parameter_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "catalog"."category"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."category_parameter" ADD CONSTRAINT "category_parameter_parameter_id_parameter_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "catalog"."parameter"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."component" ADD CONSTRAINT "component_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "catalog"."category"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."component" ADD CONSTRAINT "component_manufacturer_id_manufacturer_id_fk" FOREIGN KEY ("manufacturer_id") REFERENCES "catalog"."manufacturer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."component" ADD CONSTRAINT "component_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."component" ADD CONSTRAINT "component_published_revision" FOREIGN KEY ("published_revision_id","id") REFERENCES "catalog"."revision"("id","component_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."parameter_option" ADD CONSTRAINT "parameter_option_parameter_id_parameter_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "catalog"."parameter"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."procurement" ADD CONSTRAINT "procurement_component_id_component_id_fk" FOREIGN KEY ("component_id") REFERENCES "catalog"."component"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."revision" ADD CONSTRAINT "revision_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "auth"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."revision" ADD CONSTRAINT "revision_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "auth"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."revision" ADD CONSTRAINT "revision_component" FOREIGN KEY ("component_id") REFERENCES "catalog"."component"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."revision_value" ADD CONSTRAINT "revision_value_revision_id_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "catalog"."revision"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."revision_value" ADD CONSTRAINT "revision_value_parameter_id_parameter_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "catalog"."parameter"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."revision_value" ADD CONSTRAINT "revision_value_option" FOREIGN KEY ("parameter_id","option_key") REFERENCES "catalog"."parameter_option"("parameter_id","key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "component_category" ON "catalog"."component" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "component_search" ON "catalog"."component" USING gin ("search");--> statement-breakpoint
CREATE INDEX "component_search_text" ON "catalog"."component" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "revision_one_open" ON "catalog"."revision" USING btree ("component_id") WHERE status in ('draft', 'in_review');--> statement-breakpoint
CREATE UNIQUE INDEX "revision_one_published" ON "catalog"."revision" USING btree ("component_id") WHERE status = 'published';--> statement-breakpoint
CREATE INDEX "revision_value_parameter" ON "catalog"."revision_value" USING btree ("parameter_id");--> statement-breakpoint
CREATE POLICY "category_read" ON "catalog"."category" AS PERMISSIVE FOR SELECT TO "catalog_app" USING (true);--> statement-breakpoint
CREATE POLICY "category_parameter_read" ON "catalog"."category_parameter" AS PERMISSIVE FOR SELECT TO "catalog_app" USING (true);--> statement-breakpoint
CREATE POLICY "component_read" ON "catalog"."component" AS PERMISSIVE FOR SELECT TO "catalog_app" USING ((select auth.is_staff()) or (published_revision_id is not null and (visibility = 'public' or (select auth.actor_role()) is not null)));--> statement-breakpoint
CREATE POLICY "component_create" ON "catalog"."component" AS PERMISSIVE FOR INSERT TO "catalog_app" WITH CHECK ((select auth.is_staff()) and created_by = (select auth.actor_id()) and published_revision_id is null);--> statement-breakpoint
CREATE POLICY "manufacturer_read" ON "catalog"."manufacturer" AS PERMISSIVE FOR SELECT TO "catalog_app" USING (true);--> statement-breakpoint
CREATE POLICY "parameter_read" ON "catalog"."parameter" AS PERMISSIVE FOR SELECT TO "catalog_app" USING (true);--> statement-breakpoint
CREATE POLICY "parameter_option_read" ON "catalog"."parameter_option" AS PERMISSIVE FOR SELECT TO "catalog_app" USING (true);--> statement-breakpoint
CREATE POLICY "procurement_read" ON "catalog"."procurement" AS PERMISSIVE FOR SELECT TO "catalog_app" USING ((select auth.is_staff()));--> statement-breakpoint
CREATE POLICY "revision_read" ON "catalog"."revision" AS PERMISSIVE FOR SELECT TO "catalog_app" USING ((select auth.is_staff()) or (status = 'published' and component_id in (select id from catalog.component)));--> statement-breakpoint
CREATE POLICY "revision_create" ON "catalog"."revision" AS PERMISSIVE FOR INSERT TO "catalog_app" WITH CHECK ((select auth.is_staff()) and author_id = (select auth.actor_id()) and status = 'draft');--> statement-breakpoint
CREATE POLICY "revision_edit" ON "catalog"."revision" AS PERMISSIVE FOR UPDATE TO "catalog_app" USING ((select auth.is_staff()) and author_id = (select auth.actor_id()) and status = 'draft') WITH CHECK ((select auth.is_staff()) and author_id = (select auth.actor_id()) and status = 'draft');--> statement-breakpoint
CREATE POLICY "revision_value_read" ON "catalog"."revision_value" AS PERMISSIVE FOR SELECT TO "catalog_app" USING ((select auth.is_staff()) or revision_id in (select published_revision_id from catalog.component));--> statement-breakpoint
CREATE POLICY "revision_value_write" ON "catalog"."revision_value" AS PERMISSIVE FOR INSERT TO "catalog_app" WITH CHECK (revision_id in (select id from catalog.revision where (select auth.is_staff()) and author_id = (select auth.actor_id()) and status = 'draft'));--> statement-breakpoint
CREATE POLICY "revision_value_clear" ON "catalog"."revision_value" AS PERMISSIVE FOR DELETE TO "catalog_app" USING (revision_id in (select id from catalog.revision where (select auth.is_staff()) and author_id = (select auth.actor_id()) and status = 'draft'));