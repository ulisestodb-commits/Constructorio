-- Idempotent migration: add progress_percentage to milestones and make audits.image_url nullable.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'milestones'
          AND column_name = 'progress_percentage'
    ) THEN
        ALTER TABLE public.milestones
            ADD COLUMN progress_percentage DOUBLE PRECISION NOT NULL DEFAULT 0
            CHECK (progress_percentage >= 0 AND progress_percentage <= 100);

        UPDATE public.milestones
        SET progress_percentage = 100
        WHERE status = 'completed';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'audits'
          AND column_name = 'image_url'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.audits
            ALTER COLUMN image_url DROP NOT NULL;
    END IF;
END $$;
