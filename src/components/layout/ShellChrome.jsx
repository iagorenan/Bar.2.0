import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, ChevronsUpDown, LogOut, Search, Store } from "lucide-react";
import { staffRoleLabel } from "@/lib/format";
import { flattenNavigation, getNavigationTrail } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export function Brand({ collapsed = false, to = "/app/dashboard", subtitle = "" }) {
  return (
    <Link to={to} aria-label="MesaOS — ir ao início" className="flex min-h-16 items-center gap-3 px-4 py-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sidebar-primary text-sm font-semibold text-sidebar-primary-foreground">
        M
      </span>
      {!collapsed && (
        <span className="min-w-0">
          <span className="block font-semibold leading-5 tracking-tight text-sidebar-foreground">MesaOS</span>
          {subtitle && <span className="mt-0.5 block truncate text-xs text-sidebar-foreground/60">{subtitle}</span>}
        </span>
      )}
    </Link>
  );
}

export function WorkspaceSwitcher({ establishments = [], establishment, onChange, collapsed = false }) {
  if (!establishment) return null;
  const canSwitch = establishments.length > 1 && onChange;
  const name = establishment.name || "Estabelecimento";

  if (!canSwitch) {
    return (
      <div title={collapsed ? name : undefined} className={`mx-3 flex min-h-11 items-center gap-3 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-3 text-sidebar-foreground ${collapsed ? "justify-center" : ""}`}>
        <Store className="h-4 w-4 shrink-0 text-sidebar-primary" aria-hidden="true" />
        {!collapsed && <span className="truncate text-sm font-medium">{name}</span>}
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label={`Estabelecimento atual: ${name}${collapsed ? ". Trocar estabelecimento" : ""}`}
          title={collapsed ? "Trocar estabelecimento" : undefined}
          className={`mx-3 h-auto min-h-11 w-[calc(100%-1.5rem)] justify-start gap-3 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${collapsed ? "w-11 justify-center px-0" : ""}`}
        >
          <Store className="h-4 w-4 shrink-0 text-sidebar-primary" aria-hidden="true" />
          {!collapsed && <span className="min-w-0 flex-1 truncate text-left text-sm font-medium">{name}</span>}
          {!collapsed && <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="right" className="w-64">
        <DropdownMenuLabel>Trocar estabelecimento</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {establishments.map((item) => (
          <DropdownMenuItem key={item.id} onSelect={() => item.id !== establishment.id && onChange(item.id)}>
            <Store className="h-4 w-4" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    {item.id === establishment.id && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NavigationSearch({ groups, compact = false }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const items = useMemo(() => flattenNavigation(groups), [groups]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <Button
        type="button"
        variant={compact ? "ghost" : "outline"}
        size={compact ? "icon" : "default"}
        aria-label="Buscar páginas"
        onClick={() => setOpen(true)}
        className={compact ? "shrink-0" : "h-10 w-full max-w-sm justify-between px-3 text-muted-foreground"}
      >
        <span className="inline-flex items-center gap-2">
          <Search className="h-4 w-4" aria-hidden="true" />
          {!compact && <span>Buscar páginas</span>}
        </span>
        {!compact && <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">Ctrl K</kbd>}
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Digite o nome de uma página…" aria-label="Buscar páginas" />
        <CommandList>
          <CommandEmpty>Nenhuma página disponível para esta conta.</CommandEmpty>
          {groups.map((group) => {
            const groupItems = items.filter((item) => item.group === group.group);
            if (!groupItems.length) return null;
            return (
              <CommandGroup key={group.group} heading={group.group}>
                {groupItems.map((item) => (
                  <CommandItem
                    key={item.to}
                    value={`${item.label} ${item.group} ${item.parent?.label || ""}`}
                    onSelect={() => {
                      setOpen(false);
                      navigate({ to: item.to });
                    }}
                  >
                    <item.icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.parent && <span className="ml-auto text-xs text-muted-foreground">{item.parent.label}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
        </CommandList>
      </CommandDialog>
    </>
  );
}

export function ShellBreadcrumb({ pathname, groups }) {
  const trail = getNavigationTrail(pathname, groups);
  if (!trail.length) return <div className="text-sm font-medium text-foreground">MesaOS</div>;

  return (
    <Breadcrumb>
      <BreadcrumbList className="text-xs sm:text-sm">
        {trail.map((item, index) => (
          <Fragment key={`${item.label}-${index}`}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {index === trail.length - 1 ? (
                <BreadcrumbPage className="font-medium">{item.label}</BreadcrumbPage>
              ) : item.to ? (
                <BreadcrumbLink asChild><Link to={item.to}>{item.label}</Link></BreadcrumbLink>
              ) : <span>{item.label}</span>}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function AccountMenu({ user, onLogout, compact = false }) {
  const name = user?.full_name || user?.email || "Minha conta";
  const role = user?.role === "admin" ? "Equipe MesaOS" : staffRoleLabel[user?.staff_role] || "Equipe";
  const initials = name.trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "M";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={`h-10 gap-2 px-2 ${compact ? "w-10 justify-center px-0" : "max-w-56"}`} aria-label={`Conta de ${name}`}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">{initials}</span>
          {!compact && <span className="min-w-0 text-left"><span className="block truncate text-xs font-medium">{name}</span><span className="block truncate text-[11px] text-muted-foreground">{role}</span></span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium text-foreground">{name}</span>
          <span className="block truncate text-xs text-muted-foreground">{role}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onLogout}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sair da conta
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
