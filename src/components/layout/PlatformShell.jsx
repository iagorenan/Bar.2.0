import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { platformNav } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import ThemeMenu from "@/components/common/ThemeMenu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AccountMenu, Brand, NavigationSearch, ShellBreadcrumb } from "./ShellChrome";

const SIDEBAR_STORAGE_KEY = "mesaos:platform-sidebar-collapsed";

function PlatformNav({ collapsed = false, onNavigate }) {
  return (
    <nav aria-label="Navegação do Portal Central" className="sidebar-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4">
      {platformNav[0].items.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          activeOptions={{ exact: true }}
          activeProps={{ className: "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm" }}
          aria-label={collapsed ? item.label : undefined}
          title={collapsed ? item.label : undefined}
          className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring ${collapsed ? "justify-center px-0" : ""}`}
        >
          <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className={collapsed ? "sr-only" : "truncate"}>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export default function PlatformShell({ children }) {
  const { user, logout, isLoadingAuth } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [collapseReady, setCollapseReady] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true");
    setCollapseReady(true);
  }, []);

  useEffect(() => {
    if (collapseReady) window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed, collapseReady]);

  if (isLoadingAuth) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground" role="status">
        <span className="inline-flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-primary" />Carregando Portal Central…</span>
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6">
        <div className="max-w-sm rounded-2xl border border-border bg-card p-8 text-center">
          <LayoutDashboard className="mx-auto h-6 w-6 text-destructive" aria-hidden="true" />
          <h1 className="mt-4 font-display text-xl">Acesso restrito</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">O Portal Central é exclusivo da equipe MesaOS. O acesso operacional depende de uma conta de equipe do restaurante.</p>
          <Link to="/app/dashboard" className="mt-6 inline-flex rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background">Ir para o restaurante</Link>
        </div>
      </div>
    );
  }

  const hasRestaurantContext = Boolean(user.organization_id && user.staff_role);

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[var(--shell-sidebar-width)_minmax(0,1fr)] lg:transition-[grid-template-columns] lg:duration-200" style={{ "--shell-sidebar-width": collapsed ? "5rem" : "15.5rem" }}>
      <a href="#platform-main-content" className="sr-only z-[100] rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Pular para o conteúdo</a>

      <aside className="sticky top-0 z-20 hidden h-screen h-[100dvh] min-h-0 self-start flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex" aria-label="Portal Central MesaOS">
        <div className={`flex min-h-16 items-center ${collapsed ? "justify-center" : "justify-between"}`}>
          <Brand to="/platform/dashboard" collapsed={collapsed} subtitle="Portal Central" />
          {!collapsed && <Button variant="ghost" size="icon" className="mr-2 h-9 w-9 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" aria-label="Recolher menu" title="Recolher menu" onClick={() => setCollapsed(true)}><PanelLeftClose className="h-4 w-4" /></Button>}
          {collapsed && <Button variant="ghost" size="icon" className="absolute right-1 top-3 h-8 w-8 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" aria-label="Expandir menu" title="Expandir menu" onClick={() => setCollapsed(false)}><PanelLeftOpen className="h-4 w-4" /></Button>}
        </div>
        <PlatformNav collapsed={collapsed} />
        {!collapsed && (
          <div className="shrink-0 border-t border-sidebar-border px-4 py-3">
            <p className="truncate text-xs font-medium">{user.full_name || user.email}</p>
            <p className="mt-0.5 text-[11px] text-sidebar-foreground/60">Equipe MesaOS</p>
            {hasRestaurantContext && <Link to="/app/dashboard" className="mt-2 block text-[11px] text-sidebar-foreground/70 hover:text-sidebar-accent-foreground">Abrir área do restaurante</Link>}
          </div>
        )}
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-6 border-b border-border bg-background/90 px-6 backdrop-blur lg:flex xl:px-8">
          <ShellBreadcrumb pathname={pathname} groups={platformNav} />
          <div className="flex min-w-0 items-center gap-3">
            <NavigationSearch groups={platformNav} />
            <ThemeMenu />
            <AccountMenu user={user} onLogout={logout} />
          </div>
        </header>

        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-background/95 px-3 backdrop-blur lg:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild><Button variant="ghost" size="icon" aria-label="Abrir navegação do Portal Central"><Menu className="h-5 w-5" /></Button></SheetTrigger>
            <SheetContent side="left" className="flex w-[min(20rem,86vw)] flex-col border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
              <SheetHeader className="border-b border-sidebar-border pr-12 text-left">
                <SheetTitle className="sr-only">Navegação do Portal Central</SheetTitle>
                <Brand to="/platform/dashboard" subtitle="Portal Central" />
              </SheetHeader>
              <PlatformNav onNavigate={() => setMobileOpen(false)} />
              {hasRestaurantContext && <div className="border-t border-sidebar-border px-4 py-3"><Link to="/app/dashboard" onClick={() => setMobileOpen(false)} className="text-xs text-sidebar-foreground/75">Abrir área do restaurante</Link></div>}
            </SheetContent>
          </Sheet>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">Portal Central</span>
          <NavigationSearch groups={platformNav} compact />
          <ThemeMenu />
          <AccountMenu user={user} onLogout={logout} compact />
        </header>

        <main id="platform-main-content" tabIndex="-1" className="min-w-0 flex-1 bg-background px-4 py-5 outline-none sm:px-6 lg:px-8 lg:py-8 xl:px-10">
          <div className="mx-auto w-full max-w-7xl min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
