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
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Search, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/members")({ component: () => <AppLayout><Members /></AppLayout> });

interface Member {
  id: string; flat_no: string; wing: string | null; name: string; phone: string | null;
  email: string | null; flat_type: string; move_in_date: string | null;
}

const empty: Partial<Member> = { flat_no: "", wing: "A", name: "", phone: "", email: "", flat_type: "2BHK", move_in_date: "" };

function Members() {
  const { profile, role } = useAuth();
  const [list, setList] = useState<Member[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Member> | null>(null);

  const wingsKey = `society_wings_${profile?.society_id ?? ""}`;
  const [wings, setWings] = useState<string[]>([]);
  const [wingsOpen, setWingsOpen] = useState(false);
  useEffect(() => {
    if (!profile?.society_id) return;
    const stored = JSON.parse(localStorage.getItem(wingsKey) || "null");
    setWings(stored ?? ["A", "B", "C"]);
  }, [profile?.society_id]);
  const saveWings = (next: string[]) => {
    setWings(next);
    localStorage.setItem(wingsKey, JSON.stringify(next));
  };
  const addWing = () => {
    const name = window.prompt("New wing name (e.g. D, North, Tower-1)")?.trim();
    if (!name) return;
    if (wings.includes(name)) { toast.error("Wing already exists"); return; }
    const next = [...wings, name];
    saveWings(next);
    setEditing((cur) => cur ? { ...cur, wing: name } : cur);
  };
  const renameWing = async (oldName: string) => {
    const name = window.prompt(`Rename wing "${oldName}" to:`, oldName)?.trim();
    if (!name || name === oldName) return;
    if (wings.includes(name)) { toast.error("A wing with that name exists"); return; }
    const next = wings.map(w => w === oldName ? name : w);
    saveWings(next);
    if (profile?.society_id) {
      const { error } = await supabase.from("members").update({ wing: name }).eq("society_id", profile.society_id).eq("wing", oldName);
      if (error) toast.error(error.message); else { toast.success("Wing renamed"); load(); }
    }
  };
  const deleteWing = async (name: string) => {
    const inUse = list.some(m => m.wing === name);
    if (inUse && !window.confirm(`Wing "${name}" is used by some flats. Deleting it will clear the wing on those flats. Continue?`)) return;
    saveWings(wings.filter(w => w !== name));
    if (inUse && profile?.society_id) {
      const { error } = await supabase.from("members").update({ wing: null }).eq("society_id", profile.society_id).eq("wing", name);
      if (error) toast.error(error.message); else { toast.success("Wing deleted"); load(); }
    } else {
      toast.success("Wing deleted");
    }
  };

  const load = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("members").select("*").eq("society_id", profile.society_id).order("wing").order("flat_no");
    setList((data as Member[]) ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !profile?.society_id) return;
    const payload = {
      society_id: profile.society_id,
      flat_no: editing.flat_no!, wing: editing.wing || null, name: editing.name!,
      phone: editing.phone || null, email: editing.email || null,
      flat_type: editing.flat_type || "2BHK",
      move_in_date: editing.move_in_date || null,
    };
    const { error } = editing.id
      ? await supabase.from("members").update(payload).eq("id", editing.id)
      : await supabase.from("members").insert(payload);
    if (error) toast.error(error.message);
    else { toast.success(editing.id ? "Member updated" : "Member added"); setOpen(false); setEditing(null); load(); }
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("members").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  const filtered = list.filter((m) =>
    !search || m.name.toLowerCase().includes(search.toLowerCase()) ||
    m.flat_no.toLowerCase().includes(search.toLowerCase()) ||
    (m.phone || "").includes(search)
  );

  const isAdmin = role === "admin";

  return (
    <div className="p-4 md:p-8 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Members</h1>
          <p className="text-sm text-muted-foreground">{list.length} flats registered · {wings.length} wings</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Dialog open={wingsOpen} onOpenChange={setWingsOpen}>
              <DialogTrigger asChild>
                <Button variant="outline"><Settings2 className="h-4 w-4 mr-1" />Manage Wings</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Manage wings</DialogTitle></DialogHeader>
                <div className="space-y-2">
                  {wings.length === 0 && <p className="text-sm text-muted-foreground">No wings yet.</p>}
                  {wings.map(w => (
                    <div key={w} className="flex items-center justify-between rounded-lg border px-3 py-2">
                      <div className="font-medium">{w}<span className="ml-2 text-xs text-muted-foreground">{list.filter(m => m.wing === w).length} flats</span></div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => renameWing(w)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => deleteWing(w)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </div>
                  ))}
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={addWing}><Plus className="h-4 w-4 mr-1" />Add wing</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(empty)} className="bg-gradient-brand"><Plus className="h-4 w-4 mr-1" />Add Member</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing?.id ? "Edit member" : "Add member"}</DialogTitle></DialogHeader>
              {editing && (
                <form onSubmit={save} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Wing</Label>
                      <Select value={editing.wing ?? wings[0] ?? ""} onValueChange={(v) => v === "__add__" ? addWing() : setEditing({ ...editing, wing: v })}>
                        <SelectTrigger><SelectValue placeholder="Select wing" /></SelectTrigger>
                        <SelectContent>
                          {wings.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}
                          <SelectItem value="__add__" className="text-primary font-medium">+ Add new wing…</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Flat No *</Label><Input required value={editing.flat_no ?? ""} onChange={(e) => setEditing({ ...editing, flat_no: e.target.value })} /></div>
                  </div>
                  <div><Label>Name *</Label><Input required value={editing.name ?? ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Phone</Label><Input value={editing.phone ?? ""} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
                    <div><Label>Email</Label><Input type="email" value={editing.email ?? ""} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Flat Type</Label>
                      <Select value={editing.flat_type ?? "2BHK"} onValueChange={(v) => setEditing({ ...editing, flat_type: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{["1BHK","2BHK","3BHK","4BHK"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Move-in date</Label><Input type="date" value={editing.move_in_date ?? ""} onChange={(e) => setEditing({ ...editing, move_in_date: e.target.value })} /></div>
                  </div>
                  <DialogFooter><Button type="submit">Save</Button></DialogFooter>
                </form>
              )}
            </DialogContent>
          </Dialog>
          </div>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="p-3 border-b flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name, flat or phone…" value={search} onChange={(e) => setSearch(e.target.value)} className="border-0 focus-visible:ring-0 h-8" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-stripe">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Flat</th>
                  <th className="px-4 py-2">Name</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2">Phone</th>
                  <th className="px-4 py-2">Move-in</th>
                  {isAdmin && <th className="px-4 py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="px-4 py-2 font-medium">{m.wing ? `${m.wing}-` : ""}{m.flat_no}</td>
                    <td className="px-4 py-2">{m.name}</td>
                    <td className="px-4 py-2"><span className="px-2 py-0.5 rounded-full text-xs bg-secondary">{m.flat_type}</span></td>
                    <td className="px-4 py-2 text-muted-foreground">{m.phone || "-"}</td>
                    <td className="px-4 py-2 text-xs text-muted-foreground">{formatDate(m.move_in_date)}</td>
                    {isAdmin && (
                      <td className="px-4 py-2 text-right">
                        <Button size="sm" variant="outline" className="mr-1" onClick={() => { setEditing(m); setOpen(true); }}><Pencil className="h-3.5 w-3.5 mr-1" />Edit</Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete {m.name}?</AlertDialogTitle>
                              <AlertDialogDescription>This will also delete all transactions for this member.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => remove(m.id)}>Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </td>
                    )}
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan={isAdmin ? 6 : 5} className="px-4 py-8 text-center text-muted-foreground">No members found</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
