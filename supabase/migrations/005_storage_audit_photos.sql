-- Private Storage bucket and RLS policies for construction audit photos (Step 4)
-- Path convention: {project_id}/{audit_id}.{ext}

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'audit-photos',
    'audit-photos',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "audit_photos_select_member"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'audit-photos'
        AND public.is_project_member((storage.foldername(name))[1]::uuid)
    );

CREATE POLICY "audit_photos_insert_architect"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'audit-photos'
        AND public.is_project_architect((storage.foldername(name))[1]::uuid)
    );

CREATE POLICY "audit_photos_delete_architect"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'audit-photos'
        AND public.is_project_architect((storage.foldername(name))[1]::uuid)
    );
