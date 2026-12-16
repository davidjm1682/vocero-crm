CREATE TABLE "aviso_enviado" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"clave" text NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aviso_enviado" ADD CONSTRAINT "aviso_enviado_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "aviso_enviado_org_clave_uq" ON "aviso_enviado" USING btree ("organization_id","clave");