-- Project-to-preset assignments migration (Step 3)
-- Links each project to selected construction presets with member/architect RLS.

CREATE TABLE public.project_presets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    preset_id UUID NOT NULL REFERENCES public.presets(id) ON DELETE RESTRICT,
    estimated_quantity NUMERIC(10, 2) NOT NULL CHECK (estimated_quantity > 0),
    custom_waste_percentage NUMERIC(5, 2) NULL CHECK (custom_waste_percentage >= 0 AND custom_waste_percentage <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_project_presets_project_preset UNIQUE (project_id, preset_id)
);

CREATE INDEX idx_project_presets_project_id ON public.project_presets(project_id);
CREATE INDEX idx_project_presets_preset_id ON public.project_presets(preset_id);

ALTER TABLE public.project_presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "project_presets_select_member"
    ON public.project_presets FOR SELECT
    USING (public.is_project_member(project_id));

CREATE POLICY "project_presets_insert_architect"
    ON public.project_presets FOR INSERT
    WITH CHECK (public.is_project_architect(project_id));

CREATE POLICY "project_presets_update_architect"
    ON public.project_presets FOR UPDATE
    USING (public.is_project_architect(project_id))
    WITH CHECK (public.is_project_architect(project_id));

CREATE POLICY "project_presets_delete_architect"
    ON public.project_presets FOR DELETE
    USING (public.is_project_architect(project_id));
