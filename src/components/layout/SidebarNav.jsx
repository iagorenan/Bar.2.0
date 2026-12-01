import { Link } from "@tanstack/react-router";
import { appNav, canSeeItem } from "@/lib/navigation";

export default function SidebarNav({ staffRole, plan, permissions = [], isPlatformAdmin, onNavigate }) {
  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {appNav.map((group) => {
        const items = group.items.filter((item) =>
          canSeeItem({ item, staffRole, plan, permissions, isPlatformAdmin }),
        );
        if (items.length === 0) return null;
        return (
          <div key={group.group}>
            <p className="px-3 pb-2 text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
              {group.group}
            </p>
            <div className="space-y-0.5">
              {items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  activeProps={{ className: "bg-card text-foreground shadow-sm" }}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:text-foreground transition-colors hover:bg-card/70 hover:text-foreground"
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}