import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/app-layout";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatINR, formatINRShort, formatDate } from "@/lib/format";
import { ArrowUpRight, IndianRupee, Users, Receipt, AlertCircle, Plus, FileBarChart2, Download, Share2, CheckCircle2, Clock } from "lucide-react";
import { downloadReceiptPDF, receiptShareText, type ReceiptData } from "@/lib/receipt-pdf";

export const Route = createFileRoute("/")({ component: DashboardRoute });

function DashboardRoute() {
  return <AppLayout><RoleDashboard /></AppLayout>;
}

function RoleDashboard() {
  const { role } = useAuth();
  return role === "member" ? <MemberDashboard /> : <Dashboard />;
}

interface Stats {
  monthCollection: number;
  monthExpense: number;
  membersCount: number;
  pendingCount: number;
  recentTx: any[];
  recentExp: any[];
}

function Dashboard() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    if (!profile?.society_id) return;
    (async () => {
      const sid = profile.society_id!;
      const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
      const startISO = start.toISOString().slice(0, 10);

      const [{ data: tx }, { data: exp }, { count: members }, { data: recentTx }, { data: recentExp }] = await Promise.all([
        supabase.from("transactions").select("amount, status").eq("society_id", sid).gte("date", startISO),
        supabase.from("expenses").select("amount").eq("society_id", sid).gte("date", startISO),
        supabase.from("members").select("*", { count: "exact", head: true }).eq("society_id", sid),
        supabase.from("transactions").select("id, receipt_no, amount, type, date, members(name, flat_no, wing)").eq("society_id", sid).order("created_at", { ascending: false }).limit(5),
        supabase.from("expenses").select("id, category, amount, date, vendor").eq("society_id", sid).order("date", { ascending: false }).limit(5),
      ]);

      const monthCollection = (tx ?? []).filter((t: any) => t.status === "paid").reduce((a: number, t: any) => a + Number(t.amount), 0);
      const pendingCount = (tx ?? []).filter((t: any) => t.status === "pending").length;
      const monthExpense = (exp ?? []).reduce((a: number, e: any) => a + Number(e.amount), 0);

      setStats({ monthCollection, monthExpense, membersCount: members ?? 0, pendingCount, recentTx: recentTx ?? [], recentExp: recentExp ?? [] });
    })();
  }, [profile?.society_id]);

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" })} overview</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild><Link to="/transactions"><Plus className="h-4 w-4 mr-1" />Add Transaction</Link></Button>
          <Button asChild variant="outline"><Link to="/members"><Users className="h-4 w-4 mr-1" />Add Member</Link></Button>
          <Button asChild variant="outline"><Link to="/reports"><FileBarChart2 className="h-4 w-4 mr-1" />Reports</Link></Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <StatCard label="Collection (this month)" value={stats ? formatINR(stats.monthCollection) : "—"} icon={IndianRupee} tone="success" />
        <StatCard label="Expenses (this month)" value={stats ? formatINR(stats.monthExpense) : "—"} icon={ArrowUpRight} tone="destructive" />
        <StatCard label="Total members" value={stats ? String(stats.membersCount) : "—"} icon={Users} tone="primary" />
        <StatCard label="Pending dues" value={stats ? String(stats.pendingCount) : "—"} icon={AlertCircle} tone="warning" />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Recent transactions</CardTitle>
            <Link to="/transactions" className="text-xs text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm table-stripe">
              <thead className="text-left text-xs text-muted-foreground">
                <tr><th className="px-4 py-2">Receipt</th><th className="px-4 py-2">Member</th><th className="px-4 py-2 text-right">Amount</th></tr>
              </thead>
              <tbody>
                {(stats?.recentTx ?? []).map((t: any) => (
                  <tr key={t.id} className="border-t">
                    <td className="px-4 py-2 font-mono text-xs">{t.receipt_no}</td>
                    <td className="px-4 py-2">{t.members?.name} <span className="text-muted-foreground">· {t.members?.wing ? t.members.wing + "-" : ""}{t.members?.flat_no}</span></td>
                    <td className="px-4 py-2 text-right text-success font-semibold">{formatINRShort(Number(t.amount))}</td>
                  </tr>
                ))}
                {!stats?.recentTx?.length && <tr><td colSpan={3} className="px-4 py-6 text-center text-muted-foreground">No transactions yet</td></tr>}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Recent expenses</CardTitle>
            <Link to="/expenses" className="text-xs text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm table-stripe">
              <thead className="text-left text-xs text-muted-foreground">
                <tr><th className="px-4 py-2">Category</th><th className="px-4 py-2">Date</th><th className="px-4 py-2 text-right">Amount</th></tr>
              </thead>
              <tbody>
                {(stats?.recentExp ?? []).map((e: any) => (
                  <tr key={e.id} className="border-t">
                    <td className="px-4 py-2">{e.category}{e.vendor ? <span className="text-muted-foreground"> · {e.vendor}</span> : null}</td>
                    <td className="px-4 py-2 text-xs">{formatDate(e.date)}</td>
                    <td className="px-4 py-2 text-right text-destructive font-semibold">{formatINRShort(Number(e.amount))}</td>
                  </tr>
                ))}
                {!stats?.recentExp?.length && <tr><td colSpan={3} className="px-4 py-6 text-center text-muted-foreground">No expenses yet</td></tr>}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, tone }: { label: string; value: string; icon: any; tone: "success" | "destructive" | "primary" | "warning" }) {
  const toneCls = {
    success: "bg-success/10 text-success",
    destructive: "bg-destructive/10 text-destructive",
    primary: "bg-primary/10 text-primary",
    warning: "bg-warning/15 text-warning",
  }[tone];
  return (
    <Card>
      <CardContent className="p-4 md:p-5">
        <div className="flex items-center gap-3">
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${toneCls}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground truncate">{label}</div>
            <div className="text-lg md:text-xl font-bold truncate">{value}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
