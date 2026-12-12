-- Idempotent migration: add project_type ('obra_nueva' | 'remodelacion') to public.projects.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'projects'
          AND column_name = 'project_type'
    ) THEN
        ALTER TABLE public.projects
            ADD COLUMN project_type TEXT NOT NULL DEFAULT 'obra_nueva'
            CHECK (project_type IN ('obra_nueva', 'remodelacion'));
    END IF;
END $$;
