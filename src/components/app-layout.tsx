import { Link, useLocation, useNavigate, Outlet } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, type ReactNode } from "react";
import { LayoutDashboard, Users, Receipt, Wallet, FileBarChart2, Settings, LogOut, Building2 } from "lucide-react";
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
  { to: "/", label: "My Dues", icon: LayoutDashboard },
  { to: "/transactions", label: "My Receipts", icon: Receipt },
  { to: "/settings", label: "Profile", icon: Settings },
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

  const navItems = role === "member" ? MEMBER_NAV : ADMIN_NAV;
  const isMember = role === "member";

  return (
    <div className={cn("flex min-h-screen bg-background", isMember && "theme-member")}>

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 flex-col bg-sidebar text-sidebar-foreground">
        <div className="px-6 py-6 flex items-center gap-2 border-b border-sidebar-border">
          <div className="h-9 w-9 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground flex items-center justify-center font-bold">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold leading-tight">{isMember ? "Resident Portal" : "SocietyHub"}</div>
            <div className="text-[11px] opacity-75 capitalize">{role || "member"}</div>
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
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors",
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium"
                    : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-sidebar-border">
          <div className="px-3 py-2 text-xs opacity-80 truncate">{profile?.email}</div>
          <Button variant="ghost" className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent" onClick={() => signOut()}>
            <LogOut className="h-4 w-4 mr-2" />Sign out
          </Button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center justify-between px-4 py-3 border-b bg-card">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
            <div className="font-bold">SocietyHub</div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => signOut()}><LogOut className="h-4 w-4" /></Button>
        </header>

        <div className="flex-1 overflow-auto pb-20 md:pb-0">
          {children ?? <Outlet />}
        </div>

        {/* Mobile bottom tab */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t flex justify-around z-40">
          {navItems.slice(0, 5).map((item) => {
            const active = loc.pathname === item.to || (item.to !== "/" && loc.pathname.startsWith(item.to));
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className={cn(
                "flex-1 py-2 flex flex-col items-center gap-0.5 text-[10px]",
                active ? "text-primary" : "text-muted-foreground"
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
