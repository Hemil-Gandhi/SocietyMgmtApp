CREATE SCHEMA IF NOT EXISTS app_private;
GRANT USAGE ON SCHEMA app_private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION app_private.has_role(_user_id uuid, _society_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND society_id = _society_id
      AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION app_private.is_admin_of(_society_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app_private
AS $$
  SELECT app_private.has_role(auth.uid(), _society_id, 'admin'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION app_private.current_society_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT society_id FROM public.profiles WHERE id = auth.uid();
$$;

REVOKE ALL ON FUNCTION app_private.has_role(uuid, uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION app_private.is_admin_of(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION app_private.current_society_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.has_role(uuid, uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.is_admin_of(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.current_society_id() TO authenticated, service_role;

DROP POLICY IF EXISTS "admin delete society" ON public.societies;
DROP POLICY IF EXISTS "admin update society" ON public.societies;
DROP POLICY IF EXISTS "members can view society" ON public.societies;
CREATE POLICY "members can view society" ON public.societies
FOR SELECT TO authenticated
USING (created_by = auth.uid() OR id = app_private.current_society_id() OR app_private.is_admin_of(id));
CREATE POLICY "admin update society" ON public.societies
FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR app_private.is_admin_of(id))
WITH CHECK (created_by = auth.uid() OR app_private.is_admin_of(id));
CREATE POLICY "admin delete society" ON public.societies
FOR DELETE TO authenticated
USING (app_private.is_admin_of(id));

DROP POLICY IF EXISTS "admin manage roles" ON public.user_roles;
DROP POLICY IF EXISTS "own roles select" ON public.user_roles;
DROP POLICY IF EXISTS "self insert role" ON public.user_roles;
CREATE POLICY "own roles select" ON public.user_roles
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR app_private.is_admin_of(society_id));
CREATE POLICY "self insert role" ON public.user_roles
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND (
    app_private.is_admin_of(society_id)
    OR EXISTS (
      SELECT 1 FROM public.societies s
      WHERE s.id = society_id
        AND s.created_by = auth.uid()
    )
  )
);
CREATE POLICY "admin manage roles" ON public.user_roles
FOR DELETE TO authenticated
USING (app_private.is_admin_of(society_id));

DROP POLICY IF EXISTS "society members view" ON public.members;
DROP POLICY IF EXISTS "admin manage members ins" ON public.members;
DROP POLICY IF EXISTS "admin manage members upd" ON public.members;
DROP POLICY IF EXISTS "admin manage members del" ON public.members;
CREATE POLICY "society members view" ON public.members
FOR SELECT TO authenticated
USING (society_id = app_private.current_society_id() OR app_private.is_admin_of(society_id));
CREATE POLICY "admin manage members ins" ON public.members
FOR INSERT TO authenticated
WITH CHECK (app_private.is_admin_of(society_id));
CREATE POLICY "admin manage members upd" ON public.members
FOR UPDATE TO authenticated
USING (app_private.is_admin_of(society_id))
WITH CHECK (app_private.is_admin_of(society_id));
CREATE POLICY "admin manage members del" ON public.members
FOR DELETE TO authenticated
USING (app_private.is_admin_of(society_id));

DROP POLICY IF EXISTS "tx society or own" ON public.transactions;
DROP POLICY IF EXISTS "admin insert tx" ON public.transactions;
DROP POLICY IF EXISTS "admin update tx" ON public.transactions;
DROP POLICY IF EXISTS "admin delete tx" ON public.transactions;
CREATE POLICY "tx society or own" ON public.transactions
FOR SELECT TO authenticated
USING (
  app_private.is_admin_of(society_id)
  OR member_id IN (SELECT id FROM public.members WHERE user_id = auth.uid())
);
CREATE POLICY "admin insert tx" ON public.transactions
FOR INSERT TO authenticated
WITH CHECK (app_private.is_admin_of(society_id));
CREATE POLICY "admin update tx" ON public.transactions
FOR UPDATE TO authenticated
USING (app_private.is_admin_of(society_id))
WITH CHECK (app_private.is_admin_of(society_id));
CREATE POLICY "admin delete tx" ON public.transactions
FOR DELETE TO authenticated
USING (app_private.is_admin_of(society_id));

DROP POLICY IF EXISTS "expenses society view" ON public.expenses;
DROP POLICY IF EXISTS "admin insert exp" ON public.expenses;
DROP POLICY IF EXISTS "admin update exp" ON public.expenses;
DROP POLICY IF EXISTS "admin delete exp" ON public.expenses;
CREATE POLICY "expenses society view" ON public.expenses
FOR SELECT TO authenticated
USING (app_private.is_admin_of(society_id) OR society_id = app_private.current_society_id());
CREATE POLICY "admin insert exp" ON public.expenses
FOR INSERT TO authenticated
WITH CHECK (app_private.is_admin_of(society_id));
CREATE POLICY "admin update exp" ON public.expenses
FOR UPDATE TO authenticated
USING (app_private.is_admin_of(society_id))
WITH CHECK (app_private.is_admin_of(society_id));
CREATE POLICY "admin delete exp" ON public.expenses
FOR DELETE TO authenticated
USING (app_private.is_admin_of(society_id));

REVOKE ALL ON FUNCTION public.has_role(uuid, uuid, public.app_role) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_admin_of(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_society_id() FROM PUBLIC, anon, authenticated;