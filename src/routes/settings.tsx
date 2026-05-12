import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/app-layout";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({ component: () => <AppLayout><SettingsPage /></AppLayout> });

function SettingsPage() {
  const { profile, role } = useAuth();
  const [s, setS] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile?.society_id) return;
    supabase.from("societies").select("*").eq("id", profile.society_id).maybeSingle().then(({ data }) => setS(data));
  }, [profile?.society_id]);

  if (!s) return <div className="p-8">Loading…</div>;
  const isAdmin = role === "admin";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("societies").update({
      name: s.name, address: s.address, registration_no: s.registration_no, logo_url: s.logo_url,
      financial_year_start_month: Number(s.financial_year_start_month),
      maintenance_1bhk: Number(s.maintenance_1bhk),
      maintenance_2bhk: Number(s.maintenance_2bhk),
      maintenance_3bhk: Number(s.maintenance_3bhk),
    }).eq("id", s.id);
    setBusy(false);
    if (error) toast.error(error.message); else toast.success("Settings saved");
  };

  return (
    <div className="p-4 md:p-8 max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">Society profile and maintenance rates.</p>
      </div>
      <Card>
        <CardHeader><CardTitle>Society details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div><Label>Society name</Label><Input disabled={!isAdmin} value={s.name || ""} onChange={(e) => setS({ ...s, name: e.target.value })} /></div>
            <div><Label>Address</Label><Input disabled={!isAdmin} value={s.address || ""} onChange={(e) => setS({ ...s, address: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Registration No.</Label><Input disabled={!isAdmin} value={s.registration_no || ""} onChange={(e) => setS({ ...s, registration_no: e.target.value })} /></div>
              <div><Label>Logo URL</Label><Input disabled={!isAdmin} value={s.logo_url || ""} onChange={(e) => setS({ ...s, logo_url: e.target.value })} /></div>
            </div>

            <div className="pt-4 border-t">
              <h3 className="font-semibold mb-3">Monthly maintenance rates</h3>
              <div className="grid grid-cols-3 gap-3">
                <div><Label>1BHK (₹)</Label><Input disabled={!isAdmin} type="number" value={s.maintenance_1bhk} onChange={(e) => setS({ ...s, maintenance_1bhk: e.target.value })} /></div>
                <div><Label>2BHK (₹)</Label><Input disabled={!isAdmin} type="number" value={s.maintenance_2bhk} onChange={(e) => setS({ ...s, maintenance_2bhk: e.target.value })} /></div>
                <div><Label>3BHK (₹)</Label><Input disabled={!isAdmin} type="number" value={s.maintenance_3bhk} onChange={(e) => setS({ ...s, maintenance_3bhk: e.target.value })} /></div>
              </div>
            </div>

            <div>
              <Label>Financial year starts in</Label>
              <Select disabled={!isAdmin} value={String(s.financial_year_start_month)} onValueChange={(v) => setS({ ...s, financial_year_start_month: v })}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["January","February","March","April","May","June","July","August","September","October","November","December"].map((m, i) =>
                    <SelectItem key={i} value={String(i+1)}>{m}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            {isAdmin && <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
