-- Initial multi-tenant schema for Constructorio MVP (Step 1)
-- Strict tenant isolation enforced with Row Level Security (RLS) on every table.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Trigger helper to keep updated_at synchronized on row modifications
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 1. Projects
CREATE TABLE public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    total_m2 NUMERIC(10, 2) NOT NULL CHECK (total_m2 > 0),
    start_date DATE NOT NULL,
    target_days INTEGER NOT NULL CHECK (target_days > 0),
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_projects_user_id ON public.projects(user_id);

CREATE TRIGGER trg_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "projects_select_own"
    ON public.projects FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "projects_insert_own"
    ON public.projects FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "projects_update_own"
    ON public.projects FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "projects_delete_own"
    ON public.projects FOR DELETE
    USING (auth.uid() = user_id);

-- 2. Milestones
CREATE TABLE public.milestones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    target_day INTEGER NOT NULL CHECK (target_day > 0),
    depends_on_milestone_id UUID NULL REFERENCES public.milestones(id) ON DELETE SET NULL,
    validation_type TEXT NOT NULL CHECK (validation_type IN ('ai_visual', 'manual_checklist')),
    status TEXT NOT NULL DEFAULT 'pending',
    completed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_milestones_project_id ON public.milestones(project_id);
CREATE INDEX idx_milestones_user_id ON public.milestones(user_id);
CREATE INDEX idx_milestones_depends_on ON public.milestones(depends_on_milestone_id);

CREATE TRIGGER trg_milestones_updated_at
    BEFORE UPDATE ON public.milestones
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "milestones_select_own"
    ON public.milestones FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "milestones_insert_own"
    ON public.milestones FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "milestones_update_own"
    ON public.milestones FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "milestones_delete_own"
    ON public.milestones FOR DELETE
    USING (auth.uid() = user_id);

-- 3. Presets (nullable user_id allows standard global presets)
CREATE TABLE public.presets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    unit TEXT NOT NULL,
    base_consumption_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    waste_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (waste_percentage >= 0),
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_presets_user_id ON public.presets(user_id);
CREATE INDEX idx_presets_category ON public.presets(category);

CREATE TRIGGER trg_presets_updated_at
    BEFORE UPDATE ON public.presets
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "presets_select_own_or_global"
    ON public.presets FOR SELECT
    USING (user_id IS NULL OR auth.uid() = user_id);

CREATE POLICY "presets_insert_own"
    ON public.presets FOR INSERT
    WITH CHECK (user_id IS NOT NULL AND auth.uid() = user_id);

CREATE POLICY "presets_update_own"
    ON public.presets FOR UPDATE
    USING (user_id IS NOT NULL AND auth.uid() = user_id)
    WITH CHECK (user_id IS NOT NULL AND auth.uid() = user_id);

CREATE POLICY "presets_delete_own"
    ON public.presets FOR DELETE
    USING (user_id IS NOT NULL AND auth.uid() = user_id);

-- 4. Audits
CREATE TABLE public.audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    previous_audit_id UUID NULL REFERENCES public.audits(id) ON DELETE SET NULL,
    progress_percentage NUMERIC(5, 2) NULL CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
    ai_observations TEXT NULL,
    calculated_materials_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audits_project_id ON public.audits(project_id);
CREATE INDEX idx_audits_user_id ON public.audits(user_id);
CREATE INDEX idx_audits_previous_audit_id ON public.audits(previous_audit_id);

CREATE TRIGGER trg_audits_updated_at
    BEFORE UPDATE ON public.audits
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.audits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audits_select_own"
    ON public.audits FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "audits_insert_own"
    ON public.audits FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "audits_update_own"
    ON public.audits FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "audits_delete_own"
    ON public.audits FOR DELETE
    USING (auth.uid() = user_id);
