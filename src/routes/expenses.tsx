import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/app-layout";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatINR, formatDate } from "@/lib/format";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/expenses")({ component: () => <AppLayout><Expenses /></AppLayout> });

const DEFAULT_CATEGORIES = ["Cleaning", "Security", "Lift AMC", "Electricity", "Repair", "Gardening", "Water Tanker", "Other"];
const CUSTOM_KEY = "society_expense_categories";

function Expenses() {
  const { profile, role } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ category: "Cleaning", amount: "", vendor: "", date: today, description: "", paid_by: profile?.full_name || "" });
  const [customCats, setCustomCats] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]"); } catch { return []; }
  });
  const [newCat, setNewCat] = useState("");
  const isAdmin = role === "admin";

  const allCats = Array.from(new Set([...DEFAULT_CATEGORIES.filter(c => c !== "Other"), ...customCats, "Other"]));

  const addCategory = () => {
    const c = newCat.trim();
    if (!c) return;
    if (allCats.includes(c)) { toast.error("Already exists"); return; }
    const next = [...customCats, c];
    setCustomCats(next);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    setForm({ ...form, category: c });
    setNewCat("");
    toast.success("Category added");
  };

  const load = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("expenses").select("*").eq("society_id", profile.society_id).order("date", { ascending: false }).limit(200);
    setList(data ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.society_id) return;
    const { error } = await supabase.from("expenses").insert({
      society_id: profile.society_id!,
      category: form.category, amount: Number(form.amount),
      vendor: form.vendor || null, date: form.date,
      description: form.description || null, paid_by: form.paid_by || null,
    });
    if (error) toast.error(error.message);
    else { toast.success("Expense added"); setOpen(false); setForm({ ...form, amount: "", vendor: "", description: "" }); load(); }
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  const total = list.reduce((a, e) => a + Number(e.amount), 0);

  return (
    <div className="p-4 md:p-8 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Expenses</h1>
          <p className="text-sm text-muted-foreground">Total recorded: <span className="font-semibold text-foreground">{formatINR(total)}</span></p>
        </div>
        {isAdmin && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />Add Expense</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Record expense</DialogTitle></DialogHeader>
              <form onSubmit={submit} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Category</Label>
                    <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{allCats.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Amount (₹) *</Label><Input type="number" required min="1" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
                </div>
                <div className="flex gap-2 items-end">
                  <div className="flex-1"><Label className="text-xs text-muted-foreground">Add new category</Label><Input placeholder="e.g. Festival, CCTV…" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCategory(); } }} /></div>
                  <Button type="button" variant="outline" size="sm" onClick={addCategory}><Plus className="h-3.5 w-3.5 mr-1" />Add</Button>
                </div>
                <div><Label>Vendor</Label><Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
                  <div><Label>Paid by</Label><Input value={form.paid_by} onChange={(e) => setForm({ ...form, paid_by: e.target.value })} /></div>
                </div>
                <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <DialogFooter><Button type="submit">Save</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-stripe">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Category</th>
                  <th className="px-4 py-2">Vendor</th>
                  <th className="px-4 py-2">Description</th>
                  <th className="px-4 py-2">Paid by</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                  {isAdmin && <th className="px-4 py-2"></th>}
                </tr>
              </thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id} className="border-t">
                    <td className="px-4 py-2 text-xs">{formatDate(e.date)}</td>
                    <td className="px-4 py-2">{e.category}</td>
                    <td className="px-4 py-2 text-muted-foreground">{e.vendor || "-"}</td>
                    <td className="px-4 py-2 text-muted-foreground text-xs">{e.description || "-"}</td>
                    <td className="px-4 py-2 text-xs">{e.paid_by || "-"}</td>
                    <td className="px-4 py-2 text-right text-destructive font-semibold">{formatINR(Number(e.amount))}</td>
                    {isAdmin && (
                      <td className="px-4 py-2 text-right">
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader><AlertDialogTitle>Delete this expense?</AlertDialogTitle></AlertDialogHeader>
                            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => remove(e.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </td>
                    )}
                  </tr>
                ))}
                {!list.length && <tr><td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-muted-foreground">No expenses recorded</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
