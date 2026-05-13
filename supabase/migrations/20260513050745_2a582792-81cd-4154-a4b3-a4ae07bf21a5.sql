
-- Auto-link member signups: when a new auth user is created, look for a matching members.email
-- and (a) attach members.user_id, (b) set profiles.society_id, (c) grant member role.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m RECORD;
BEGIN
  -- ensure profile exists
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email))
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;

  -- find an unlinked member with matching email
  SELECT id, society_id INTO m
  FROM public.members
  WHERE lower(email) = lower(NEW.email) AND user_id IS NULL
  LIMIT 1;

  IF m.id IS NOT NULL THEN
    UPDATE public.members SET user_id = NEW.id WHERE id = m.id;
    UPDATE public.profiles SET society_id = m.society_id WHERE id = NEW.id;
    INSERT INTO public.user_roles (user_id, society_id, role)
    VALUES (NEW.id, m.society_id, 'member')
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill: link any existing auth users to matching members
DO $$
DECLARE u RECORD; m RECORD;
BEGIN
  FOR u IN SELECT id, email FROM auth.users LOOP
    SELECT id, society_id INTO m FROM public.members
      WHERE lower(email) = lower(u.email) AND user_id IS NULL LIMIT 1;
    IF m.id IS NOT NULL THEN
      UPDATE public.members SET user_id = u.id WHERE id = m.id;
      UPDATE public.profiles SET society_id = m.society_id WHERE id = u.id AND society_id IS NULL;
      INSERT INTO public.user_roles (user_id, society_id, role)
        VALUES (u.id, m.society_id, 'member') ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END $$;

-- Allow members to insert their own role row when linking via email match
DROP POLICY IF EXISTS "self insert role" ON public.user_roles;
CREATE POLICY "self insert role" ON public.user_roles
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid() AND (
    app_private.is_admin_of(society_id)
    OR EXISTS (SELECT 1 FROM public.societies s WHERE s.id = user_roles.society_id AND s.created_by = auth.uid())
    OR EXISTS (SELECT 1 FROM public.members mm WHERE mm.society_id = user_roles.society_id AND mm.user_id = auth.uid())
  )
);
