import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { getVisibleAppNav } from "@/lib/navigation";

function NavLink({ item, collapsed, onNavigate, nested = false, navigable = true }) {
  const className = `group/nav-link relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] text-sidebar-foreground/75 transition-[background-color,color,transform] duration-150 ${navigable ? "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring" : "cursor-default"} ${collapsed ? "justify-center px-0" : ""} ${nested && !collapsed ? "ml-3 min-h-9 rounded-lg border-l border-sidebar-border pl-4" : ""}`;
  const contents = (
    <>
      <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{item.label}</span>
    </>
  );
  if (!navigable) return <div title={collapsed ? item.label : undefined} className={className} aria-label={collapsed ? item.label : undefined}>{contents}</div>;
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      activeOptions={{ exact: !item.children?.length }}
      activeProps={{ className: "bg-sidebar-primary text-sidebar-primary-foreground shadow-[0_8px_20px_hsl(var(--sidebar-primary)/0.18)]" }}
      aria-label={collapsed ? item.label : undefined}
      title={collapsed ? item.label : undefined}
      className={className}
    >
      {contents}
    </Link>
  );
}

export default function SidebarNav({ staffRole, plan, permissions = [], collapsed = false, onNavigate }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [openSections, setOpenSections] = useState({});
  const groups = getVisibleAppNav({ staffRole, plan, permissions });

  return (
    <nav aria-label="Navegação do restaurante" className="sidebar-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-4">
      {groups.map((group) => (
        <div key={group.group}>
          {!collapsed && <p className="px-3 pb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-sidebar-foreground/50">{group.group}</p>}
          <div className="space-y-1">
            {group.items.map((item) => {
              const children = item.children || [];
              const activeChild = children.some((child) => pathname === child.to || pathname.startsWith(`${child.to}/`));
              const expanded = openSections[item.to] ?? activeChild;
              return (
                <div key={item.to}>
                  <div className="flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <NavLink item={item} collapsed={collapsed} onNavigate={onNavigate} navigable={item.visible !== false} />
                    </div>
                    {children.length > 0 && !collapsed && (
                      <button
                        type="button"
                        aria-label={`${expanded ? "Recolher" : "Expandir"} ${item.label}`}
                        aria-expanded={expanded}
                        onClick={() => setOpenSections((current) => ({ ...current, [item.to]: !expanded }))}
                        className="grid h-9 w-8 shrink-0 place-items-center rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                      >
                        {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                  {children.length > 0 && (collapsed || expanded) && (
                    <div className={`mt-1 space-y-1 ${collapsed ? "" : "ml-3"}`}>
                      {children.map((child) => <NavLink key={child.to} item={child} collapsed={collapsed} onNavigate={onNavigate} nested />)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
