import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link, useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import { LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Store } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/workspace";
import { staffRoleLabel } from "@/lib/format";
import { getVisibleAppNav } from "@/lib/navigation";
import { switchEstablishment } from "@/lib/server/workspace-switch";
import { Button } from "@/components/ui/button";
import ThemeMenu from "@/components/common/ThemeMenu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import SidebarNav from "./SidebarNav";
import Onboarding from "./Onboarding";
import { AccountMenu, Brand, NavigationSearch, ShellBreadcrumb, WorkspaceSwitcher } from "./ShellChrome";

const SIDEBAR_STORAGE_KEY = "mesaos:restaurant-sidebar-collapsed";

export default function AppShell({ children }) {
  const { user, logout, isLoadingAuth } = useAuth();
  const { establishment, establishments, organization, plan, permissions, loading, isPlatformAdmin, refresh } = useWorkspace();
  const switchWorkspace = useServerFn(switchEstablishment);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [collapseReady, setCollapseReady] = useState(false);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true");
    setCollapseReady(true);
  }, []);

  useEffect(() => {
    if (collapseReady) window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed, collapseReady]);

  const changeEstablishment = async (establishmentId) => {
    if (switching || establishmentId === establishment?.id) return;
    setSwitching(true);
    try {
      await switchWorkspace({ data: { establishmentId } });
      await refresh();
      window.location.reload();
    } catch (error) {
      toast.error(error?.message || "Não foi possível mudar de estabelecimento.");
      setSwitching(false);
    }
  };

  if (isLoadingAuth || loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground" role="status">
        <span className="inline-flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-primary" />Carregando sua operação…</span>
      </div>
    );
  }

  const hasRestaurantContext = Boolean(user?.organization_id && user?.staff_role);
  if (isPlatformAdmin && !hasRestaurantContext) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6">
        <div className="max-w-sm rounded-2xl border border-border bg-card p-8 text-center">
          <LayoutDashboard className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
          <h1 className="mt-4 font-display text-xl">Conta da equipe MesaOS</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">Use o Portal Central para administrar organizações, planos e assinaturas.</p>
          <Link to="/platform/dashboard" className="mt-6 inline-flex rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground">Abrir Portal Central</Link>
        </div>
      </div>
    );
  }

  if (!user?.organization_id) return <Onboarding />;

  const staffRole = user.staff_role || "CLIENT_OWNER";
  const navigationProps = { staffRole, plan, permissions };
  const visibleNav = getVisibleAppNav(navigationProps);

  return (
    <div
      className="min-h-screen bg-background lg:grid lg:grid-cols-[var(--shell-sidebar-width)_minmax(0,1fr)] lg:transition-[grid-template-columns] lg:duration-200"
      style={{ "--shell-sidebar-width": collapsed ? "5rem" : "17.5rem" }}
    >
      <a href="#main-content" className="sr-only z-[100] rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Pular para o conteúdo</a>

      <aside className="sticky top-0 z-20 hidden h-screen h-[100dvh] min-h-0 self-start flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex" aria-label="Navegação do restaurante">
        <div className={`flex min-h-16 items-center ${collapsed ? "justify-center" : "justify-between"}`}>
          <Brand collapsed={collapsed} subtitle={organization?.legal_name || establishment?.name || "Restaurante"} />
          {!collapsed && (
            <Button variant="ghost" size="icon" className="mr-2 h-9 w-9 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" aria-label="Recolher menu" title="Recolher menu" onClick={() => setCollapsed(true)}>
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          )}
          {collapsed && (
            <Button variant="ghost" size="icon" className="absolute right-1 top-3 h-8 w-8 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" aria-label="Expandir menu" title="Expandir menu" onClick={() => setCollapsed(false)}>
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          )}
        </div>
        <WorkspaceSwitcher establishments={establishments} establishment={establishment} onChange={switching ? undefined : changeEstablishment} collapsed={collapsed} />
        <SidebarNav {...navigationProps} collapsed={collapsed} />
        {!collapsed && (
          <div className="shrink-0 border-t border-sidebar-border px-4 py-3">
            <p className="truncate text-xs font-medium text-sidebar-foreground">{user?.full_name || user?.email}</p>
            <p className="mt-0.5 truncate text-[11px] text-sidebar-foreground/60">{staffRoleLabel[staffRole] || "Equipe"}</p>
          </div>
        )}
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-6 border-b border-border/70 bg-background/85 px-6 backdrop-blur-xl lg:flex xl:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <ShellBreadcrumb pathname={pathname} groups={visibleNav} />
            {establishment?.name && <span className="hidden max-w-48 items-center gap-1.5 truncate border-l border-border pl-4 text-xs text-muted-foreground xl:inline-flex"><Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{establishment.name}</span></span>}
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <NavigationSearch groups={visibleNav} />
            <ThemeMenu />
            <AccountMenu user={user} onLogout={logout} />
          </div>
        </header>

        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border/70 bg-background/90 px-3 backdrop-blur-xl lg:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Abrir navegação" className="shrink-0"><Menu className="h-5 w-5" /></Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-[min(20rem,86vw)] flex-col border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
              <SheetHeader className="border-b border-sidebar-border pr-12 text-left">
                <SheetTitle className="sr-only">Navegação do restaurante</SheetTitle>
                <Brand subtitle={organization?.legal_name || establishment?.name || "Restaurante"} />
              </SheetHeader>
              <div className="py-3"><WorkspaceSwitcher establishments={establishments} establishment={establishment} onChange={changeEstablishment} /></div>
              <SidebarNav {...navigationProps} onNavigate={() => setMobileOpen(false)} />
              <div className="border-t border-sidebar-border px-4 py-3">
                <p className="truncate text-xs font-medium">{user?.full_name || user?.email}</p>
                <p className="text-[11px] text-sidebar-foreground/60">{staffRoleLabel[staffRole] || "Equipe"}</p>
                <Button variant="ghost" className="mt-2 h-9 w-full justify-start px-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" onClick={() => logout()}>
                  <LogOut className="mr-2 h-4 w-4" />Sair da conta
                </Button>
              </div>
            </SheetContent>
          </Sheet>
          <span className="min-w-0 flex-1 truncate text-sm font-medium" title={establishment?.name}>{establishment?.name || "MesaOS"}</span>
          <NavigationSearch groups={visibleNav} compact />
          <ThemeMenu />
          <AccountMenu user={user} onLogout={logout} compact />
        </header>

        <main id="main-content" tabIndex="-1" className="min-w-0 flex-1 bg-background px-4 py-5 outline-none sm:px-6 lg:px-8 lg:py-8 xl:px-10">
          <div className="mx-auto w-full max-w-7xl min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
