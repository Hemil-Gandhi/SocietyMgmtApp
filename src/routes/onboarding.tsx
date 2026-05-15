import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Building2, Sparkles } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/onboarding")({ component: Onboarding });

function Onboarding() {
  const { session, profile, loading, refresh } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [reg, setReg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!session) nav({ to: "/login" });
    else if (profile?.society_id) nav({ to: "/" });
  }, [loading, session, profile, nav]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user) return;
    setBusy(true);
    const societyId = crypto.randomUUID();
    const { error } = await supabase
      .from("societies")
      .insert({ id: societyId, name, address, registration_no: reg, created_by: session.user.id });
    if (error) { setBusy(false); toast.error(error.message); return; }

    const { error: rErr } = await supabase
      .from("user_roles")
      .insert({ user_id: session.user.id, society_id: societyId, role: "admin" });
    if (rErr) { setBusy(false); toast.error(rErr.message); return; }

    const { error: pErr } = await supabase.from("profiles").upsert({
      id: session.user.id,
      full_name: session.user.user_metadata?.full_name ?? session.user.email,
      email: session.user.email,
      society_id: societyId,
    });
    if (pErr) { setBusy(false); toast.error(pErr.message); return; }

    await refresh();
    toast.success("Society created!");
    nav({ to: "/" });
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-mesh-admin overflow-hidden p-4">
      <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-gradient-brand opacity-30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-primary/30 blur-3xl" />

      <div className="relative w-full max-w-lg">
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className="h-11 w-11 rounded-2xl bg-gradient-brand text-primary-foreground flex items-center justify-center shadow-elevated">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="font-display text-xl font-bold tracking-tight">SocietyHub</div>
        </div>

        <div className="glass-card rounded-3xl shadow-elevated p-6 md:p-8">
          <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
            <Sparkles className="h-3 w-3" /> Step 1 of 1
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight mt-3">Set up your society</h1>
          <p className="text-sm text-muted-foreground mt-1">You'll become the admin and can add members and record transactions right away.</p>

          <form className="space-y-4 mt-6" onSubmit={submit}>
            <div>
              <Label>Society name *</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Sunrise Heights CHS" />
            </div>
            <div>
              <Label>Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Sector 12, Mumbai - 400001" />
            </div>
            <div>
              <Label>Registration No.</Label>
              <Input value={reg} onChange={(e) => setReg(e.target.value)} placeholder="MUM/CHS/2024/12345" />
            </div>
            <Button type="submit" className="w-full bg-gradient-brand shadow-elevated h-10 rounded-xl" disabled={busy}>
              {busy ? "Creating…" : "Create society"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
