import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
    if (error) {
      setBusy(false);
      toast.error(error.message);
      return;
    }

    const { error: rErr } = await supabase
      .from("user_roles")
      .insert({ user_id: session.user.id, society_id: societyId, role: "admin" });
    if (rErr) {
      setBusy(false);
      toast.error(rErr.message);
      return;
    }

    const { error: pErr } = await supabase.from("profiles").upsert({
      id: session.user.id,
      full_name: session.user.user_metadata?.full_name ?? session.user.email,
      email: session.user.email,
      society_id: societyId,
    });
    if (pErr) {
      setBusy(false);
      toast.error(pErr.message);
      return;
    }

    await refresh();
    toast.success("Society created!");
    nav({ to: "/" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-brand p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Set up your society</CardTitle>
          <CardDescription>
            You'll become the admin and can add members and record transactions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div>
              <Label>Society name *</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Sunrise Heights CHS"
              />
            </div>
            <div>
              <Label>Address</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Sector 12, Mumbai - 400001"
              />
            </div>
            <div>
              <Label>Registration No.</Label>
              <Input
                value={reg}
                onChange={(e) => setReg(e.target.value)}
                placeholder="MUM/CHS/2024/12345"
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Creating…" : "Create society"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
