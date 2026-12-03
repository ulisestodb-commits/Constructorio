-- Multi-role project membership migration (Step 1 adjustment)
-- Adds project_role enum, project_members table, creator trigger, and member-based RLS.

-- 1. Role enum for per-project access control
CREATE TYPE public.project_role AS ENUM ('architect', 'builder', 'client');

-- 2. Project members table
CREATE TABLE public.project_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role public.project_role NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_project_members_project_user UNIQUE (project_id, user_id)
);

CREATE INDEX idx_project_members_project_id ON public.project_members(project_id);
CREATE INDEX idx_project_members_user_id ON public.project_members(user_id);

-- 3. Trigger: automatically assign the project creator as 'architect'
CREATE OR REPLACE FUNCTION public.add_project_creator_as_architect()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.project_members (project_id, user_id, role)
    VALUES (NEW.id, NEW.user_id, 'architect')
    ON CONFLICT (project_id, user_id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_projects_add_creator_member
    AFTER INSERT ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.add_project_creator_as_architect();

-- 4. RLS helper functions (SECURITY DEFINER avoids recursive RLS evaluation on project_members)
CREATE OR REPLACE FUNCTION public.is_project_member(target_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.project_members pm
        WHERE pm.project_id = target_project_id
          AND pm.user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_project_architect(target_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.project_members pm
        WHERE pm.project_id = target_project_id
          AND pm.user_id = auth.uid()
          AND pm.role = 'architect'
    );
$$;

-- RLS for project_members
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "project_members_select_member"
    ON public.project_members FOR SELECT
    USING (public.is_project_member(project_id));

CREATE POLICY "project_members_insert_architect"
    ON public.project_members FOR INSERT
    WITH CHECK (public.is_project_architect(project_id));

CREATE POLICY "project_members_update_architect"
    ON public.project_members FOR UPDATE
    USING (public.is_project_architect(project_id))
    WITH CHECK (public.is_project_architect(project_id));

CREATE POLICY "project_members_delete_architect"
    ON public.project_members FOR DELETE
    USING (public.is_project_architect(project_id));

-- 5. Update RLS policies on projects
DROP POLICY IF EXISTS "projects_select_own" ON public.projects;
DROP POLICY IF EXISTS "projects_insert_own" ON public.projects;
DROP POLICY IF EXISTS "projects_update_own" ON public.projects;
DROP POLICY IF EXISTS "projects_delete_own" ON public.projects;

-- Includes auth.uid() = user_id on SELECT so INSERT ... RETURNING works before AFTER INSERT trigger commits
CREATE POLICY "projects_select_member"
    ON public.projects FOR SELECT
    USING (public.is_project_member(id) OR auth.uid() = user_id);

CREATE POLICY "projects_insert_creator"
    ON public.projects FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "projects_update_architect"
    ON public.projects FOR UPDATE
    USING (public.is_project_architect(id))
    WITH CHECK (public.is_project_architect(id));

CREATE POLICY "projects_delete_architect"
    ON public.projects FOR DELETE
    USING (public.is_project_architect(id));

-- 6. Update RLS policies on milestones
DROP POLICY IF EXISTS "milestones_select_own" ON public.milestones;
DROP POLICY IF EXISTS "milestones_insert_own" ON public.milestones;
DROP POLICY IF EXISTS "milestones_update_own" ON public.milestones;
DROP POLICY IF EXISTS "milestones_delete_own" ON public.milestones;

CREATE POLICY "milestones_select_member"
    ON public.milestones FOR SELECT
    USING (public.is_project_member(project_id));

CREATE POLICY "milestones_insert_architect"
    ON public.milestones FOR INSERT
    WITH CHECK (public.is_project_architect(project_id) AND auth.uid() = user_id);

CREATE POLICY "milestones_update_architect"
    ON public.milestones FOR UPDATE
    USING (public.is_project_architect(project_id))
    WITH CHECK (public.is_project_architect(project_id));

CREATE POLICY "milestones_delete_architect"
    ON public.milestones FOR DELETE
    USING (public.is_project_architect(project_id));

-- 7. Update RLS policies on audits
DROP POLICY IF EXISTS "audits_select_own" ON public.audits;
DROP POLICY IF EXISTS "audits_insert_own" ON public.audits;
DROP POLICY IF EXISTS "audits_update_own" ON public.audits;
DROP POLICY IF EXISTS "audits_delete_own" ON public.audits;

CREATE POLICY "audits_select_member"
    ON public.audits FOR SELECT
    USING (public.is_project_member(project_id));

CREATE POLICY "audits_insert_architect"
    ON public.audits FOR INSERT
    WITH CHECK (public.is_project_architect(project_id) AND auth.uid() = user_id);

CREATE POLICY "audits_update_architect"
    ON public.audits FOR UPDATE
    USING (public.is_project_architect(project_id))
    WITH CHECK (public.is_project_architect(project_id));

CREATE POLICY "audits_delete_architect"
    ON public.audits FOR DELETE
    USING (public.is_project_architect(project_id));
