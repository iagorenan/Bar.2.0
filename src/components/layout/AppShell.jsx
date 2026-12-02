import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { LogOut, Menu, X, Store, LayoutDashboard } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/workspace";
import { staffRoleLabel } from "@/lib/format";
import { switchEstablishment } from "@/lib/server/workspace-switch";
import SidebarNav from "./SidebarNav";
import Onboarding from "./Onboarding";

function Brand({ subtitle }) {
  return (
    <div className="flex items-center gap-2.5 px-4 py-4">
      <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-primary font-display text-base leading-none text-primary-foreground">
        M
      </span>
      <div className="min-w-0">
        <p className="font-display text-[15px] leading-none tracking-tight">MesaOS</p>
        <p className="mt-1 truncate text-[11px] text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

export default function AppShell({ children }) {
  const { user, logout, isLoadingAuth } = useAuth();
  const { establishment, establishments, organization, plan, permissions, loading, isPlatformAdmin, refresh } = useWorkspace();
  const switchWorkspace = useServerFn(switchEstablishment);
  const [open, setOpen] = useState(false);

  const changeEstablishment = async (establishmentId) => {
    try {
      await switchWorkspace({ data: { establishmentId } });
      await refresh();
      window.location.reload();
    } catch (error) {
      toast.error(error?.message || "Não foi possível mudar de estabelecimento.");
    }
  };

  if (isLoadingAuth || loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> Carregando sua operação…
        </span>
      </div>
    );
  }

  if (!user?.organization_id) {
    if (isPlatformAdmin) {
      return (
        <div className="grid min-h-screen place-items-center bg-background px-6">
          <div className="max-w-sm rounded-2xl border border-border bg-card p-8 text-center">
            <LayoutDashboard className="mx-auto h-6 w-6 text-primary" />
            <h1 className="mt-4 font-display text-xl">Sua conta é da equipe MesaOS</h1>
            <p className="mt-2 text-[13px] text-muted-foreground">
              Use o portal central para administrar organizações, planos e assinaturas.
            </p>
            <Link
              to="/platform/dashboard"
              className="mt-6 inline-flex rounded-full bg-foreground px-5 py-2.5 text-sm text-background"
            >
              Abrir portal central
            </Link>
          </div>
        </div>
      );
    }
    return <Onboarding />;
  }

  const staffRole = user?.staff_role || "CLIENT_OWNER";
  const nav = <SidebarNav staffRole={staffRole} plan={plan} permissions={permissions} isPlatformAdmin={isPlatformAdmin} onNavigate={() => setOpen(false)} />;

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[280px_1fr]">
      <a href="#main-content" className="sr-only z-[100] rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Pular para o conteúdo</a>
      <aside className="hidden h-screen flex-col border-r border-sidebar-border bg-sidebar lg:sticky lg:top-0 lg:flex">
        <Brand subtitle={organization?.legal_name || establishment?.name || "Restaurante"} />
        <div className="mx-3 rounded-xl border border-border bg-card px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Estabelecimento</p>
          {establishments.length > 1 ? (
            <>
              <label htmlFor="establishment-switcher" className="sr-only">Selecionar estabelecimento</label>
              <select id="establishment-switcher" value={establishment?.id || ""} onChange={(event) => changeEstablishment(event.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-[12px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </>
          ) : <p className="mt-1 truncate text-[13px] font-medium">{establishment?.name}</p>}
          <Link
            to="/r/$slug"
            params={{ slug: establishment?.slug || "" }}
            target="_blank"
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
          >
            <Store className="h-3 w-3" /> ver site público
          </Link>
        </div>
        {nav}
        <div className="border-t border-border px-4 py-3">
          <p className="truncate text-[12.5px] font-medium">{user?.full_name || user?.email}</p>
          <p className="text-[11px] text-muted-foreground">{staffRoleLabel[staffRole] || "Equipe"}</p>
          <button
            onClick={() => logout()}
            className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-3 w-3" /> Sair
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-xs text-primary-foreground">M</span>
            <p className="truncate text-[13px] font-medium">{establishment?.name}</p>
          </div>
          <button onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-full border border-border">
            <Menu className="h-4 w-4" />
          </button>
        </header>

        {open && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="absolute inset-0 bg-foreground/30" onClick={() => setOpen(false)} />
            <div className="relative flex h-full w-[280px] flex-col bg-sidebar shadow-xl">
              <div className="flex items-center justify-between pr-3">
                <Brand subtitle={establishment?.name} />
                <button onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {nav}
              <div className="border-t border-border px-4 py-3">
                <button onClick={() => logout()} className="text-[12px] text-muted-foreground">
                  Sair da conta
                </button>
              </div>
            </div>
          </div>
        )}

        <main id="main-content" tabIndex="-1" className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-9">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}