-- Spare PACEs held by the school, not yet assigned to a student.
ALTER TYPE "StudentPaceSupplySource" ADD VALUE 'Extras';

CREATE TABLE "PaceExtraStock" (
  "id" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "paceNumber" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "updatedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PaceExtraStock_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaceExtraStock_paceNumber_check" CHECK ("paceNumber" BETWEEN 1001 AND 1144),
  CONSTRAINT "PaceExtraStock_quantity_check" CHECK ("quantity" >= 0)
);

CREATE UNIQUE INDEX "PaceExtraStock_subjectId_paceNumber_key"
  ON "PaceExtraStock"("subjectId", "paceNumber");
CREATE INDEX "PaceExtraStock_updatedById_idx" ON "PaceExtraStock"("updatedById");

ALTER TABLE "PaceExtraStock"
  ADD CONSTRAINT "PaceExtraStock_subjectId_fkey"
  FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaceExtraStock"
  ADD CONSTRAINT "PaceExtraStock_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaceExtraStock" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PaceExtraStock" FORCE ROW LEVEL SECURITY;

CREATE POLICY "pace_extra_stock_head_all" ON "PaceExtraStock"
  FOR ALL
  USING (current_setting('app.user_role', true) = 'Head')
  WITH CHECK (current_setting('app.user_role', true) = 'Head');

-- Writes always come with supply or order changes that already notify inventory views.
INSERT INTO oasis_private.model_coverage (model,areas,audience) VALUES
('PaceExtraStock',ARRAY[]::text[],'excluded');

-- Managed Postgres runs migrations as postgres. Hand the new table to oasis_owner,
-- grant only oasis_app, and close Supabase client roles. Plain CI/local databases skip missing roles.
DO $$
DECLARE client_role text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'oasis_owner') THEN
    ALTER TABLE "PaceExtraStock" OWNER TO oasis_owner;
  END IF;
  REVOKE ALL ON TABLE "PaceExtraStock" FROM PUBLIC;
  FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = client_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE "PaceExtraStock" FROM %I', client_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'oasis_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "PaceExtraStock" TO oasis_app;
  END IF;
END;
$$;
