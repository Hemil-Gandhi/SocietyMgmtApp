import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Building2, Eye, EyeOff, ShieldCheck, Receipt, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const nav = useNavigate();
  const { session, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!loading && session) nav({ to: "/" });
  }, [session, loading, nav]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Welcome back!"); nav({ to: "/" }); }
  };

  const signUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { data: { full_name: name }, emailRedirectTo: `${window.location.origin}/` },
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Account created!"); nav({ to: "/" }); }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-mesh-admin overflow-hidden p-4">
      {/* Decorative blobs */}
      <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-gradient-brand opacity-30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-primary/30 blur-3xl" />

      <div className="relative w-full max-w-md">
        {/* Brand */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className="h-11 w-11 rounded-2xl bg-gradient-brand text-primary-foreground flex items-center justify-center shadow-elevated">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="font-display text-xl font-bold tracking-tight">SocietyHub</div>
        </div>

        <div className="glass-card rounded-3xl shadow-elevated p-6 md:p-8">
          <div className="mb-5 text-center">
            <h1 className="font-display text-2xl font-bold tracking-tight">Welcome back</h1>
            <p className="text-sm text-muted-foreground mt-1">Sign in to manage your society or join as a resident.</p>
          </div>

          <Tabs defaultValue="signin">
            <TabsList className="grid w-full grid-cols-2 rounded-xl">
              <TabsTrigger value="signin" className="rounded-lg">Sign in</TabsTrigger>
              <TabsTrigger value="signup" className="rounded-lg">Sign up</TabsTrigger>
            </TabsList>

            <TabsContent value="signin">
              <form onSubmit={signIn} className="space-y-3 mt-5">
                <div>
                  <Label>Email</Label>
                  <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@society.com" />
                </div>
                <div>
                  <Label>Password</Label>
                  <PasswordField value={password} onChange={setPassword} show={showPassword} setShow={setShowPassword} />
                </div>
                <Button type="submit" className="w-full bg-gradient-brand shadow-elevated h-10 rounded-xl" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={signUp} className="space-y-3 mt-5">
                <div>
                  <Label>Full name</Label>
                  <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@society.com" />
                </div>
                <div>
                  <Label>Password</Label>
                  <PasswordField value={password} onChange={setPassword} show={showPassword} setShow={setShowPassword} minLength={6} />
                  <p className="text-[11px] text-muted-foreground mt-1">Residents: use the email your admin added to auto-link your flat.</p>
                </div>
                <Button type="submit" className="w-full bg-gradient-brand shadow-elevated h-10 rounded-xl" disabled={busy}>
                  {busy ? "Creating…" : "Create account"}
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <p className="text-center text-xs text-muted-foreground mt-5">
            <Link to="/" className="hover:text-foreground underline-offset-4 hover:underline">Back to home</Link>
          </p>
        </div>

        {/* Trust strip */}
        <div className="grid grid-cols-3 gap-2 mt-5 text-center">
          <Stat icon={Users} label="Members" value="Multi-flat" />
          <Stat icon={Receipt} label="Receipts" value="Auto PDF" />
          <Stat icon={ShieldCheck} label="Secure" value="RLS protected" />
        </div>
      </div>
    </div>
  );
}

function PasswordField({ value, onChange, show, setShow, minLength }: { value: string; onChange: (v: string) => void; show: boolean; setShow: (v: boolean) => void; minLength?: number }) {
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        required
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-10"
        placeholder="••••••••"
      />
      <button
        type="button"
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        onClick={() => setShow(!show)}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="glass-card rounded-2xl px-2 py-3">
      <Icon className="h-4 w-4 mx-auto text-primary" />
      <div className="text-[11px] font-semibold mt-1">{value}</div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}
