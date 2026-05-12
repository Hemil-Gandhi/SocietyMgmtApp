
-- Roles enum and table
CREATE TYPE public.app_role AS ENUM ('admin', 'member');

CREATE TABLE public.societies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  registration_no TEXT,
  logo_url TEXT,
  financial_year_start_month INT NOT NULL DEFAULT 4,
  maintenance_1bhk NUMERIC NOT NULL DEFAULT 1500,
  maintenance_2bhk NUMERIC NOT NULL DEFAULT 2500,
  maintenance_3bhk NUMERIC NOT NULL DEFAULT 3500,
  receipt_counter INT NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  society_id UUID REFERENCES public.societies(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  society_id UUID REFERENCES public.societies(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, society_id, role)
);

CREATE TABLE public.members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  flat_no TEXT NOT NULL,
  wing TEXT,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  flat_type TEXT NOT NULL DEFAULT '2BHK',
  move_in_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_members_society ON public.members(society_id);

CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  payment_mode TEXT,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  receipt_no TEXT NOT NULL,
  period TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tx_society ON public.transactions(society_id);
CREATE INDEX idx_tx_member ON public.transactions(member_id);

CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  vendor TEXT,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  description TEXT,
  paid_by TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_exp_society ON public.expenses(society_id);

-- Security definer helpers
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _society_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND society_id = _society_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_of(_society_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), _society_id, 'admin'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.current_society_id()
RETURNS UUID
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT society_id FROM public.profiles WHERE id = auth.uid();
$$;

-- Receipt no generator
CREATE OR REPLACE FUNCTION public.generate_receipt_no()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  next_no INT;
BEGIN
  IF NEW.receipt_no IS NULL OR NEW.receipt_no = '' THEN
    UPDATE public.societies
      SET receipt_counter = receipt_counter + 1
      WHERE id = NEW.society_id
      RETURNING receipt_counter INTO next_no;
    NEW.receipt_no := 'RCPT-' || to_char(now(), 'YYYY') || '-' || lpad(next_no::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_generate_receipt_no
BEFORE INSERT ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.generate_receipt_no();

-- Profile auto-creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.email);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- RLS
ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- Profiles: users see/update own profile
CREATE POLICY "own profile select" ON public.profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT WITH CHECK (id = auth.uid());

-- user_roles: users can read their own, admins can manage roles in their society
CREATE POLICY "own roles select" ON public.user_roles FOR SELECT USING (user_id = auth.uid() OR public.is_admin_of(society_id));
CREATE POLICY "self insert role" ON public.user_roles FOR INSERT WITH CHECK (user_id = auth.uid() OR public.is_admin_of(society_id));
CREATE POLICY "admin manage roles" ON public.user_roles FOR DELETE USING (public.is_admin_of(society_id));

-- societies: anyone authenticated can create; members of society can read; admin can update
CREATE POLICY "members can view society" ON public.societies FOR SELECT
  USING (id = public.current_society_id() OR public.is_admin_of(id));
CREATE POLICY "any auth can create society" ON public.societies FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid());
CREATE POLICY "admin update society" ON public.societies FOR UPDATE
  USING (public.is_admin_of(id));
CREATE POLICY "admin delete society" ON public.societies FOR DELETE
  USING (public.is_admin_of(id));

-- members
CREATE POLICY "society members view" ON public.members FOR SELECT
  USING (society_id = public.current_society_id() OR public.is_admin_of(society_id));
CREATE POLICY "admin manage members ins" ON public.members FOR INSERT
  WITH CHECK (public.is_admin_of(society_id));
CREATE POLICY "admin manage members upd" ON public.members FOR UPDATE
  USING (public.is_admin_of(society_id));
CREATE POLICY "admin manage members del" ON public.members FOR DELETE
  USING (public.is_admin_of(society_id));

-- transactions: admin sees all of society, members see their own
CREATE POLICY "tx society or own" ON public.transactions FOR SELECT
  USING (
    public.is_admin_of(society_id) OR
    member_id IN (SELECT id FROM public.members WHERE user_id = auth.uid())
  );
CREATE POLICY "admin insert tx" ON public.transactions FOR INSERT
  WITH CHECK (public.is_admin_of(society_id));
CREATE POLICY "admin update tx" ON public.transactions FOR UPDATE
  USING (public.is_admin_of(society_id));
CREATE POLICY "admin delete tx" ON public.transactions FOR DELETE
  USING (public.is_admin_of(society_id));

-- expenses: admin only
CREATE POLICY "expenses society view" ON public.expenses FOR SELECT
  USING (public.is_admin_of(society_id) OR society_id = public.current_society_id());
CREATE POLICY "admin insert exp" ON public.expenses FOR INSERT
  WITH CHECK (public.is_admin_of(society_id));
CREATE POLICY "admin update exp" ON public.expenses FOR UPDATE
  USING (public.is_admin_of(society_id));
CREATE POLICY "admin delete exp" ON public.expenses FOR DELETE
  USING (public.is_admin_of(society_id));
