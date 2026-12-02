ALTER TABLE public.profiles
  ADD COLUMN occupation text,
  ADD COLUMN interests text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN avatar_path text,
  ADD COLUMN profile_visibility jsonb NOT NULL DEFAULT '{"display_name": false, "occupation": false, "interests": false, "skills": false, "bio": false}'::jsonb;

COMMENT ON COLUMN public.profiles.avatar_url IS 'DEPRECATED: legacy avatar URL field; private profile photo uploads use avatar_path.';

CREATE OR REPLACE VIEW public.public_profiles WITH (security_barrier = true) AS
SELECT
  id,
  CASE WHEN profile_visibility @> '{"display_name": true}'::jsonb THEN NULLIF(full_name, '') END AS display_name,
  CASE WHEN profile_visibility @> '{"occupation": true}'::jsonb THEN NULLIF(occupation, '') END AS occupation,
  CASE WHEN profile_visibility @> '{"interests": true}'::jsonb THEN interests END AS interests,
  CASE WHEN profile_visibility @> '{"skills": true}'::jsonb THEN skills END AS skills,
  CASE WHEN profile_visibility @> '{"bio": true}'::jsonb THEN NULLIF(bio, '') END AS bio
FROM public.profiles
WHERE profile_visibility @> '{"display_name": true}'::jsonb
   OR profile_visibility @> '{"occupation": true}'::jsonb
   OR profile_visibility @> '{"interests": true}'::jsonb
   OR profile_visibility @> '{"skills": true}'::jsonb
   OR profile_visibility @> '{"bio": true}'::jsonb;

GRANT SELECT ON public.public_profiles TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_profile_for_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE POLICY "Users can read their own SolveSphere avatar" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'solvesphere-avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can upload their own SolveSphere avatar" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'solvesphere-avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can update their own SolveSphere avatar" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'solvesphere-avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'solvesphere-avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can delete their own SolveSphere avatar" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'solvesphere-avatars' AND (storage.foldername(name))[1] = auth.uid()::text);