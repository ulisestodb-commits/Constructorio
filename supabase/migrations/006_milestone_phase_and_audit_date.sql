-- Idempotent migration: add explicit phase to milestones and audit_date to audits.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'milestones'
          AND column_name = 'phase'
    ) THEN
        ALTER TABLE public.milestones
            ADD COLUMN phase TEXT NOT NULL DEFAULT 'obra_gris'
            CHECK (phase IN ('obra_gris', 'terminaciones'));

        UPDATE public.milestones
        SET phase = 'terminaciones'
        WHERE name IN (
            'Aberturas y carpintería',
            'Pisos y revestimientos',
            'Terminación de instalaciones',
            'Pintura y entrega final'
        );
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'audits'
          AND column_name = 'audit_date'
    ) THEN
        ALTER TABLE public.audits
            ADD COLUMN audit_date DATE;

        UPDATE public.audits
        SET audit_date = created_at::date;

        ALTER TABLE public.audits
            ALTER COLUMN audit_date SET NOT NULL;

        ALTER TABLE public.audits
            ALTER COLUMN audit_date SET DEFAULT CURRENT_DATE;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_audits_project_audit_date
    ON public.audits(project_id, audit_date DESC, created_at DESC);
