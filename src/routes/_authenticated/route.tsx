import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { Flame, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { GlobalSearch } from "@/components/global-search";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { fetchUserRoles } from "@/hooks/use-user-role";
import { canAccess, defaultRouteFor } from "@/lib/rbac";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/auth", search: { redirectTo: location.href } });
    }

    const roles = await fetchUserRoles();
    if (!canAccess(location.pathname, roles)) {
      const target = defaultRouteFor(roles);
      if (target === "/403" || target === location.pathname) {
        throw redirect({ to: "/403" });
      }
      // Partner zawsze trafia do swojego panelu — bez komunikatu o braku uprawnień.
      if (typeof window !== "undefined" && target !== "/partner") sessionStorage.setItem("rbac_denied", "1");
      throw redirect({ to: target as "/dashboard" });
    }

    return { user: data.user, roles };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    if (sessionStorage.getItem("rbac_denied")) {
      sessionStorage.removeItem("rbac_denied");
      toast.error("Brak uprawnień do wyświetlenia tej sekcji");
    }
  }, []);


  const { roles } = Route.useRouteContext();
  if (roles.length > 0 && roles.every((r) => r === "partner")) {
    return (
      <div className="flex min-h-screen w-full flex-col bg-background">
        <ImpersonationBanner />
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border/60 bg-background/80 px-4 backdrop-blur">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Flame className="h-4 w-4" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-sm font-semibold">Słoneczny Pellet</div>
            <div className="text-[11px] text-muted-foreground">Panel partnera</div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.href = "/auth";
            }}
          >
            <LogOut className="mr-1 h-4 w-4" /> Wyloguj
          </Button>
        </header>
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <ImpersonationBanner />
          <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-border/60 bg-background/80 px-3 backdrop-blur">
            <SidebarTrigger />
            <GlobalSearch className="ml-2 flex-1 max-w-lg" />
            <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden sm:inline">
                {new Date().toLocaleDateString("pl-PL", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </span>
              <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
              <span className="hidden sm:inline">System online</span>
            </div>
          </header>
          <main className="flex-1 min-w-0">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
