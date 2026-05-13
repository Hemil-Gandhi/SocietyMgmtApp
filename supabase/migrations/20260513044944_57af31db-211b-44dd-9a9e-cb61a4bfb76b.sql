-- Keep the profile auto-creation function current and safe
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.email)
  ON CONFLICT (id) DO UPDATE
  SET full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
      email = COALESCE(EXCLUDED.email, public.profiles.email);
  RETURN NEW;
END;
$$;

-- Recreate the auth trigger if it was missing
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Allow a signed-in user to create their own society without depending on an admin role that does not exist yet
DROP POLICY IF EXISTS "any auth can create society" ON public.societies;
CREATE POLICY "any auth can create society"
ON public.societies
FOR INSERT
TO authenticated
WITH CHECK (created_by = auth.uid());

-- Let the creator see their newly-created society before role/profile setup is completed
DROP POLICY IF EXISTS "members can view society" ON public.societies;
CREATE POLICY "members can view society"
ON public.societies
FOR SELECT
TO authenticated
USING (created_by = auth.uid() OR id = public.current_society_id() OR public.is_admin_of(id));

-- Let the creator update their society during initial setup; admins can continue managing it later
DROP POLICY IF EXISTS "admin update society" ON public.societies;
CREATE POLICY "admin update society"
ON public.societies
FOR UPDATE
TO authenticated
USING (created_by = auth.uid() OR public.is_admin_of(id))
WITH CHECK (created_by = auth.uid() OR public.is_admin_of(id));

-- Allow a user to assign themself as admin for a society they just created
DROP POLICY IF EXISTS "self insert role" ON public.user_roles;
CREATE POLICY "self insert role"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND (
    public.is_admin_of(society_id)
    OR EXISTS (
      SELECT 1
      FROM public.societies s
      WHERE s.id = society_id
        AND s.created_by = auth.uid()
    )
  )
);

-- Make profile updates explicit and safe for users updating their own row
DROP POLICY IF EXISTS "own profile update" ON public.profiles;
CREATE POLICY "own profile update"
ON public.profiles
FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- Backfill any existing authenticated users that are missing profiles
INSERT INTO public.profiles (id, full_name, email)
SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', u.email), u.email
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;