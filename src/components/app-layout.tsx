import { Link, useLocation, useNavigate, Outlet } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, type ReactNode } from "react";
import { LayoutDashboard, Users, Receipt, Wallet, FileBarChart2, Settings, LogOut, Building2, Home, FileText, UserCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/members", label: "Members", icon: Users },
  { to: "/transactions", label: "Transactions", icon: Receipt },
  { to: "/expenses", label: "Expenses", icon: Wallet },
  { to: "/reports", label: "Reports", icon: FileBarChart2 },
  { to: "/settings", label: "Settings", icon: Settings },
];

const MEMBER_NAV = [
  { to: "/", label: "My Dues", icon: Home },
  { to: "/transactions", label: "My Receipts", icon: FileText },
  { to: "/settings", label: "Profile", icon: UserCircle2 },
];

export function AppLayout({ children }: { children?: ReactNode }) {
  const { session, profile, role, loading, signOut } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    if (loading) return;
    if (!session) nav({ to: "/login" });
    else if (!profile?.society_id) nav({ to: "/onboarding" });
  }, [loading, session, profile, nav]);

  if (loading || !session || !profile?.society_id) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-muted-foreground">Loading…</div>
      </div>
    );
  }

  const isMember = role === "member";
  const navItems = isMember ? MEMBER_NAV : ADMIN_NAV;

  return (
    <div className={cn("flex min-h-screen", isMember ? "theme-member bg-mesh-member" : "bg-mesh-admin")}>
      {/* Desktop sidebar — floating glass card */}
      <aside className="hidden md:flex w-64 p-4">
        <div className="flex flex-col w-full rounded-2xl bg-sidebar text-sidebar-foreground shadow-elevated overflow-hidden">
          <div className="px-5 py-5 flex items-center gap-3 border-b border-sidebar-border/60">
            <div className="h-10 w-10 rounded-xl bg-gradient-brand text-sidebar-primary-foreground flex items-center justify-center shadow-md">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-[15px] leading-tight truncate">
                {isMember ? "Resident Portal" : "SocietyHub"}
              </div>
              <div className="text-[10.5px] uppercase tracking-wider opacity-70">{role || "member"}</div>
            </div>
          </div>
          <nav className="flex-1 px-3 py-4 space-y-1">
            {navItems.map((item) => {
              const active = loc.pathname === item.to || (item.to !== "/" && loc.pathname.startsWith(item.to));
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all relative",
                    active
                      ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-sm"
                      : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  <Icon className={cn("h-4 w-4 transition-transform", active && "scale-110")} />
                  {item.label}
                  {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-primary-glow" />}
                </Link>
              );
            })}
          </nav>
          <div className="p-3 border-t border-sidebar-border/60">
            <div className="px-3 py-2 text-[11px] opacity-75 truncate">{profile?.email}</div>
            <Button variant="ghost" className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent rounded-xl" onClick={() => signOut()}>
              <LogOut className="h-4 w-4 mr-2" />Sign out
            </Button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center justify-between px-4 py-3 border-b bg-card/70 backdrop-blur-md sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-gradient-brand text-primary-foreground flex items-center justify-center shadow">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <div className="font-display font-bold leading-none">{isMember ? "Resident" : "SocietyHub"}</div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">{role}</div>
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => signOut()}><LogOut className="h-4 w-4" /></Button>
        </header>

        <div className="flex-1 overflow-auto pb-24 md:pb-0">
          {children ?? <Outlet />}
        </div>

        {/* Mobile bottom tab — pill */}
        <nav className="md:hidden fixed bottom-3 left-3 right-3 rounded-2xl bg-card/90 backdrop-blur-lg border shadow-elevated flex justify-around z-40 px-2 py-1.5">
          {navItems.slice(0, 5).map((item) => {
            const active = loc.pathname === item.to || (item.to !== "/" && loc.pathname.startsWith(item.to));
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className={cn(
                "flex-1 py-1.5 px-1 flex flex-col items-center gap-0.5 text-[10px] rounded-xl transition-colors",
                active ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground"
              )}>
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </main>
    </div>
  );
}
