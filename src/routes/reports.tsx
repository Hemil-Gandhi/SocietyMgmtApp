import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/app-layout";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR, formatDate } from "@/lib/format";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { Download, FileSpreadsheet } from "lucide-react";

export const Route = createFileRoute("/reports")({ component: () => <AppLayout><Reports /></AppLayout> });

import { toast } from "sonner";

function Reports() {
  const { profile } = useAuth();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [year, setYear] = useState(new Date().getFullYear());
  const [tx, setTx] = useState<any[]>([]);
  const [exp, setExp] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [society, setSociety] = useState<any>(null);

  useEffect(() => {
    if (!profile?.society_id) return;
    (async () => {
      const sid = profile.society_id!;
      const yStart = `${year}-01-01`, yEnd = `${year}-12-31`;
      const [{ data: t }, { data: e }, { data: m }, { data: s }] = await Promise.all([
        supabase.from("transactions").select("*, members(name, flat_no, wing, flat_type)").eq("society_id", sid).gte("date", yStart).lte("date", yEnd),
        supabase.from("expenses").select("*").eq("society_id", sid).gte("date", yStart).lte("date", yEnd),
        supabase.from("members").select("*").eq("society_id", sid),
        supabase.from("societies").select("*").eq("id", sid).maybeSingle(),
      ]);
      setTx(t ?? []); setExp(e ?? []); setMembers(m ?? []); setSociety(s);
    })();
  }, [profile?.society_id, year]);

  const monthly = useMemo(() => {
    return tx.filter((t) => (t.period === month) || (t.date?.startsWith(month) && !t.period));
  }, [tx, month]);

  const paidByMember = useMemo(() => {
    return members.map((m) => {
      const entries = monthly.filter((t) => t.member_id === m.id);
      const hasPaid = entries.some((t) => t.status === "paid");
      const hasPending = entries.some((t) => t.status === "pending");
      const status: "paid" | "pending" | "none" = hasPaid ? "paid" : hasPending ? "pending" : "none";
      return { ...m, status, paid: hasPaid, entries };
    });
  }, [monthly, members]);

  const markPaid = async (memberId: string) => {
    const ids = monthly.filter((t) => t.member_id === memberId && t.status === "pending").map((t) => t.id);
    if (!ids.length) return;
    const { error } = await supabase.from("transactions").update({ status: "paid", date: new Date().toISOString().slice(0, 10) }).in("id", ids);
    if (error) toast.error(error.message);
    else {
      toast.success("Marked paid");
      const sid = profile!.society_id!;
      const yStart = `${year}-01-01`, yEnd = `${year}-12-31`;
      const { data: t } = await supabase.from("transactions").select("*, members(name, flat_no, wing, flat_type)").eq("society_id", sid).gte("date", yStart).lte("date", yEnd);
      setTx(t ?? []);
    }
  };

  const yearlyByMonth = useMemo(() => {
    const map: Record<string, { income: number; expense: number }> = {};
    for (let i = 1; i <= 12; i++) {
      const k = `${year}-${String(i).padStart(2, "0")}`;
      map[k] = { income: 0, expense: 0 };
    }
    tx.forEach((t) => {
      if (t.status !== "paid") return;
      const k = (t.date || "").slice(0, 7);
      if (map[k]) map[k].income += Number(t.amount);
    });
    exp.forEach((e) => {
      const k = (e.date || "").slice(0, 7);
      if (map[k]) map[k].expense += Number(e.amount);
    });
    return Object.entries(map).map(([k, v]) => ({ month: k, ...v, net: v.income - v.expense }));
  }, [tx, exp, year]);

  const defaulters = useMemo(() => {
    return paidByMember.filter((m) => !m.paid).map((m) => ({
      flat: `${m.wing ? m.wing + "-" : ""}${m.flat_no}`, name: m.name, type: m.flat_type, phone: m.phone || "-",
    }));
  }, [paidByMember]);

  const totalIncome = yearlyByMonth.reduce((a, m) => a + m.income, 0);
  const totalExpense = yearlyByMonth.reduce((a, m) => a + m.expense, 0);

  const exportXlsx = (rows: any[], name: string) => {
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 30));
    XLSX.writeFile(wb, `${name}.xlsx`);
  };

  const exportPdf = (title: string, head: string[][], body: any[][]) => {
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.text(society?.name || "Report", 14, 14);
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.text(title, 14, 22);
    autoTable(doc, { startY: 28, head, body, headStyles: { fillColor: [30, 58, 95] } });
    doc.save(`${title}.pdf`);
  };

  return (
    <div className="p-4 md:p-8 space-y-4">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Reports</h1>
        <p className="text-sm text-muted-foreground">Generate, view and export collection & expense reports.</p>
      </div>

      <Tabs defaultValue="monthly">
        <TabsList>
          <TabsTrigger value="monthly">Monthly Collection</TabsTrigger>
          <TabsTrigger value="yearly">Yearly Income vs Expense</TabsTrigger>
          <TabsTrigger value="defaulters">Defaulters</TabsTrigger>
        </TabsList>

        <TabsContent value="monthly" className="space-y-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-2"><Label>Month:</Label><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" /></div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => exportXlsx(paidByMember.map((m) => ({ Flat: `${m.wing ? m.wing+"-" : ""}${m.flat_no}`, Name: m.name, Type: m.flat_type, Status: m.paid ? "Paid" : "Pending", "Total Paid": m.entries.filter((e: any) => e.status === "paid").reduce((a: number, e: any) => a + Number(e.amount), 0) })), `Monthly-${month}`)}>
                  <FileSpreadsheet className="h-4 w-4 mr-1" />Excel
                </Button>
                <Button size="sm" variant="outline" onClick={() => exportPdf(`Monthly Collection — ${month}`, [["Flat", "Name", "Type", "Status", "Total Paid"]], paidByMember.map((m) => [`${m.wing ? m.wing+"-" : ""}${m.flat_no}`, m.name, m.flat_type, m.paid ? "Paid" : "Pending", "₹" + m.entries.filter((e: any) => e.status === "paid").reduce((a: number, e: any) => a + Number(e.amount), 0).toLocaleString("en-IN")]))}>
                  <Download className="h-4 w-4 mr-1" />PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm table-stripe">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr><th className="px-4 py-2">Flat</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Status</th><th className="px-4 py-2 text-right">Paid</th><th className="px-4 py-2"></th></tr>
                  </thead>
                  <tbody>
                    {paidByMember.map((m) => {
                      const paid = m.entries.filter((e: any) => e.status === "paid").reduce((a: number, e: any) => a + Number(e.amount), 0);
                      const cls = m.status === "paid" ? "bg-success/15 text-success" : m.status === "pending" ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground";
                      const label = m.status === "paid" ? "Success" : m.status === "pending" ? "Pending" : "No due";
                      return (
                        <tr key={m.id} className="border-t">
                          <td className="px-4 py-2 font-medium">{m.wing ? m.wing+"-" : ""}{m.flat_no}</td>
                          <td className="px-4 py-2">{m.name}</td>
                          <td className="px-4 py-2 text-xs">{m.flat_type}</td>
                          <td className="px-4 py-2"><span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${cls}`}>{label}</span></td>
                          <td className="px-4 py-2 text-right font-semibold">{formatINR(paid)}</td>
                          <td className="px-4 py-2 text-right">{m.status === "pending" && <Button size="sm" variant="outline" onClick={() => markPaid(m.id)}>Mark paid</Button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="yearly">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-2"><Label>Year:</Label><Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" /></div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => exportXlsx(yearlyByMonth, `Yearly-${year}`)}><FileSpreadsheet className="h-4 w-4 mr-1" />Excel</Button>
                <Button size="sm" variant="outline" onClick={() => exportPdf(`Yearly Summary — ${year}`, [["Month", "Income", "Expense", "Net"]], yearlyByMonth.map((m) => [m.month, "₹"+m.income.toLocaleString("en-IN"), "₹"+m.expense.toLocaleString("en-IN"), "₹"+m.net.toLocaleString("en-IN")]))}><Download className="h-4 w-4 mr-1" />PDF</Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="grid grid-cols-3 gap-3 p-4 bg-muted/40">
                <Stat label="Total income" value={formatINR(totalIncome)} tone="text-success" />
                <Stat label="Total expense" value={formatINR(totalExpense)} tone="text-destructive" />
                <Stat label="Net balance" value={formatINR(totalIncome - totalExpense)} tone={totalIncome - totalExpense >= 0 ? "text-success" : "text-destructive"} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm table-stripe">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr><th className="px-4 py-2">Month</th><th className="px-4 py-2 text-right">Income</th><th className="px-4 py-2 text-right">Expense</th><th className="px-4 py-2 text-right">Net</th></tr>
                  </thead>
                  <tbody>
                    {yearlyByMonth.map((m) => (
                      <tr key={m.month} className="border-t">
                        <td className="px-4 py-2">{m.month}</td>
                        <td className="px-4 py-2 text-right text-success">{formatINR(m.income)}</td>
                        <td className="px-4 py-2 text-right text-destructive">{formatINR(m.expense)}</td>
                        <td className={`px-4 py-2 text-right font-semibold ${m.net >= 0 ? "text-success" : "text-destructive"}`}>{formatINR(m.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="defaulters">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Defaulters — {month}</CardTitle>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => exportXlsx(defaulters, `Defaulters-${month}`)}><FileSpreadsheet className="h-4 w-4 mr-1" />Excel</Button>
                <Button size="sm" variant="outline" onClick={() => exportPdf(`Defaulters — ${month}`, [["Flat", "Name", "Type", "Phone"]], defaulters.map((d) => [d.flat, d.name, d.type, d.phone]))}><Download className="h-4 w-4 mr-1" />PDF</Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-sm table-stripe">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr><th className="px-4 py-2">Flat</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Phone</th></tr>
                </thead>
                <tbody>
                  {defaulters.map((d, i) => (
                    <tr key={i} className="border-t"><td className="px-4 py-2 font-medium">{d.flat}</td><td className="px-4 py-2">{d.name}</td><td className="px-4 py-2 text-xs">{d.type}</td><td className="px-4 py-2">{d.phone}</td></tr>
                  ))}
                  {!defaulters.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-success">🎉 No defaulters this month!</td></tr>}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="bg-card rounded-lg p-3 border">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-xl font-bold ${tone}`}>{value}</div>
    </div>
  );
}
