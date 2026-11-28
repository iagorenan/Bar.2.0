import { createFileRoute, Outlet } from "@tanstack/react-router";
import PlatformShell from "@/components/layout/PlatformShell";

export const Route = createFileRoute("/_authed/platform")({ ssr: false, component: PlatformLayout });

function PlatformLayout() {
  return (
    <PlatformShell>
      <Outlet />
    </PlatformShell>
  );
}