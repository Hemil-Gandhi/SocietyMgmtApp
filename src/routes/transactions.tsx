import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/app-layout";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Receipt as ReceiptIcon, Layers, Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { formatINR, formatDate } from "@/lib/format";
import { downloadReceiptPDF, receiptShareText, type ReceiptData } from "@/lib/receipt-pdf";

export const Route = createFileRoute("/transactions")({ component: () => <AppLayout><Transactions /></AppLayout> });

const TX_TYPES = ["Maintenance", "Water Bill", "Parking", "Club House", "Special Levy", "Penalty", "Other"];
const PAY_MODES = ["Cash", "UPI", "Bank Transfer", "Cheque"];

function Transactions() {
  const { profile, role } = useAuth();
  const [txs, setTxs] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [society, setSociety] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ member_id: "", type: "Maintenance", amount: "", payment_mode: "UPI", date: today, period: "", notes: "" });
  const [bulk, setBulk] = useState({ period: new Date().toISOString().slice(0, 7), payment_mode: "UPI", date: today });

  const isAdmin = role === "admin";

  const load = async () => {
    if (!profile?.society_id) return;
    const sid = profile.society_id!;
    const [{ data: t }, { data: m }, { data: s }] = await Promise.all([
      supabase.from("transactions").select("*, members(name, flat_no, wing)").eq("society_id", sid).order("date", { ascending: false }).limit(200),
      supabase.from("members").select("id, name, flat_no, wing, flat_type").eq("society_id", sid).order("flat_no"),
      supabase.from("societies").select("*").eq("id", sid).maybeSingle(),
    ]);
    setTxs(t ?? []); setMembers(m ?? []); setSociety(s);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.society_id) return;
    setBusy(true);
    const { error } = await supabase.from("transactions").insert({
      society_id: profile.society_id!,
      member_id: form.member_id,
      type: form.type, amount: Number(form.amount),
      payment_mode: form.payment_mode, date: form.date,
      period: form.period || null, notes: form.notes || null,
      receipt_no: "", status: "paid",
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Transaction recorded"); setOpen(false); setForm({ ...form, member_id: "", amount: "", notes: "" }); load(); }
  };

  const runBulk = async () => {
    if (!profile?.society_id || !society) return;
    setBusy(true);
    const rows = members.map((m) => {
      const amount = m.flat_type === "1BHK" ? society.maintenance_1bhk : m.flat_type === "3BHK" ? society.maintenance_3bhk : m.flat_type === "4BHK" ? society.maintenance_3bhk : society.maintenance_2bhk;
      return {
        society_id: profile.society_id!,
        member_id: m.id,
        type: "Maintenance",
        amount: Number(amount),
        payment_mode: bulk.payment_mode,
        date: bulk.date,
        period: bulk.period,
        receipt_no: "",
        status: "pending",
      };
    });
    const { error } = await supabase.from("transactions").insert(rows);
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success(`Generated ${rows.length} maintenance dues`); setBulkOpen(false); load(); }
  };

  const buildReceipt = (t: any): ReceiptData => ({
    societyName: society?.name || "Society",
    societyAddress: society?.address,
    registrationNo: society?.registration_no,
    receiptNo: t.receipt_no, date: t.date,
    memberName: t.members?.name || "-", flatNo: t.members?.flat_no || "-", wing: t.members?.wing,
    paymentType: t.type, period: t.period, amount: Number(t.amount),
    paymentMode: t.payment_mode, notes: t.notes,
  });

  const share = (t: any) => {
    const url = `https://wa.me/?text=${receiptShareText(buildReceipt(t))}`;
    window.open(url, "_blank");
  };

  const markPaid = async (id: string) => {
    const { error } = await supabase.from("transactions").update({ status: "paid", date: new Date().toISOString().slice(0, 10) }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Marked paid"); load(); }
  };

  return (
    <div className="p-4 md:p-8 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Transactions</h1>
          <p className="text-sm text-muted-foreground">{txs.length} records</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
              <DialogTrigger asChild><Button variant="outline"><Layers className="h-4 w-4 mr-1" />Bulk Maintenance</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Generate monthly maintenance dues</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Period (Month)</Label><Input type="month" value={bulk.period} onChange={(e) => setBulk({ ...bulk, period: e.target.value })} /></div>
                  <div><Label>Date</Label><Input type="date" value={bulk.date} onChange={(e) => setBulk({ ...bulk, date: e.target.value })} /></div>
                  <p className="text-xs text-muted-foreground">Will create <b>{members.length}</b> pending entries using rates from Settings (1BHK ₹{society?.maintenance_1bhk}, 2BHK ₹{society?.maintenance_2bhk}, 3BHK ₹{society?.maintenance_3bhk}).</p>
                </div>
                <DialogFooter><Button onClick={runBulk} disabled={busy}>{busy ? "Generating…" : "Generate"}</Button></DialogFooter>
              </DialogContent>
            </Dialog>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />Add Transaction</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Record transaction</DialogTitle></DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                  <div><Label>Member *</Label>
                    <Select value={form.member_id} onValueChange={(v) => setForm({ ...form, member_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
                      <SelectContent>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.wing ? m.wing+"-" : ""}{m.flat_no} · {m.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Type</Label>
                      <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{TX_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Amount (₹) *</Label><Input required type="number" min="1" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Payment mode</Label>
                      <Select value={form.payment_mode} onValueChange={(v) => setForm({ ...form, payment_mode: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{PAY_MODES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
                  </div>
                  <div><Label>Period (e.g. Jan 2026)</Label><Input value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} /></div>
                  <div><Label>Notes</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
                  <DialogFooter><Button type="submit" disabled={busy || !form.member_id}>Save</Button></DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-stripe">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Receipt</th>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Member</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2">Mode</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {txs.map((t) => (
                  <tr key={t.id} className="border-t">
                    <td className="px-4 py-2 font-mono text-xs">{t.receipt_no}</td>
                    <td className="px-4 py-2 text-xs">{formatDate(t.date)}</td>
                    <td className="px-4 py-2">{t.members?.name} <span className="text-muted-foreground text-xs">· {t.members?.wing ? t.members.wing+"-" : ""}{t.members?.flat_no}</span></td>
                    <td className="px-4 py-2">{t.type}</td>
                    <td className="px-4 py-2 text-xs">{t.payment_mode}</td>
                    <td className="px-4 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${t.status === "paid" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>{t.status}</span>
                    </td>
                    <td className="px-4 py-2 text-right font-semibold">{formatINR(Number(t.amount))}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {t.status === "pending" && isAdmin && (
                        <Button size="sm" variant="outline" className="mr-1" onClick={() => markPaid(t.id)}>Mark paid</Button>
                      )}
                      <Button size="icon" variant="ghost" title="Download receipt" onClick={() => downloadReceiptPDF(buildReceipt(t))}><Download className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" title="WhatsApp share" onClick={() => share(t)}><Share2 className="h-4 w-4" /></Button>
                    </td>
                  </tr>
                ))}
                {!txs.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground"><ReceiptIcon className="h-8 w-8 mx-auto mb-2 opacity-40" />No transactions yet</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
