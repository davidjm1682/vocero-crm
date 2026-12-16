CREATE TABLE "propiedad" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"nombre" text NOT NULL,
	"operacion" text NOT NULL,
	"tipo" text NOT NULL,
	"comuna" text NOT NULL,
	"direccion" text,
	"precio" integer NOT NULL,
	"moneda" text DEFAULT 'CLP' NOT NULL,
	"gastos_comunes" integer,
	"dormitorios" integer,
	"banos" integer,
	"metros" integer,
	"descripcion" text,
	"foto_portada" text,
	"foto_living" text,
	"foto_dormitorio" text,
	"foto_cocina" text,
	"disponible" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "propiedad" ADD CONSTRAINT "propiedad_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "propiedad_org_busqueda_idx" ON "propiedad" USING btree ("organization_id","operacion","comuna");