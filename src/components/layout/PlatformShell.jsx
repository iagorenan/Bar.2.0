import { Link } from "@tanstack/react-router";
import { LogOut, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { platformNav } from "@/lib/navigation";

export default function PlatformShell({ children }) {
  const { user, logout, isLoadingAuth } = useAuth();

  if (isLoadingAuth) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> Carregando portal central…
        </span>
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6">
        <div className="max-w-sm rounded-2xl border border-border bg-card p-8 text-center">
          <ShieldAlert className="mx-auto h-6 w-6 text-destructive" />
          <h1 className="mt-4 font-display text-xl">Acesso restrito</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            O portal central é exclusivo da equipe MesaOS. Seu acesso ao restaurante continua disponível.
          </p>
          <Link to="/app/dashboard" className="mt-6 inline-flex rounded-full bg-foreground px-5 py-2.5 text-sm text-background">
            Ir para o portal do restaurante
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden h-screen flex-col border-r border-border bg-sidebar lg:sticky lg:top-0 lg:flex">
        <div className="flex items-center gap-2.5 px-4 py-4">
          <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-foreground font-display text-base leading-none text-background">
            M
          </span>
          <div>
            <p className="font-display text-[15px] leading-none tracking-tight">MesaOS</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Portal central</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {platformNav[0].items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeProps={{ className: "bg-card text-foreground shadow-sm" }}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-muted-foreground transition-colors hover:bg-card/70 hover:text-foreground"
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-border px-4 py-3">
          <p className="truncate text-[12.5px] font-medium">{user.full_name || user.email}</p>
          <p className="text-[11px] text-muted-foreground">Equipe MesaOS</p>
          <div className="mt-2 flex flex-col gap-1">
            <Link to="/app/dashboard" className="text-[11px] text-muted-foreground hover:text-foreground">
              Portal do restaurante
            </Link>
            <button onClick={() => logout()} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground">
              <LogOut className="h-3 w-3" /> Sair
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 border-b border-border bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between">
            <p className="font-display text-[15px]">MesaOS · central</p>
            <Link to="/app/dashboard" className="text-[11px] text-muted-foreground">
              portal do restaurante
            </Link>
          </div>
          <div className="mt-2 flex gap-3 overflow-x-auto pb-1">
            {platformNav[0].items.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeProps={{ className: "text-foreground" }}
                className="whitespace-nowrap text-[12px] text-muted-foreground"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}