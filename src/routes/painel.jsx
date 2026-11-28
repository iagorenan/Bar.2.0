import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/painel")({
  ssr: false,
  component: PainelRedirect,
});

function destino(user) {
  return user.role === "admin" ? "/platform/dashboard" : "/app/dashboard";
}

function PainelRedirect() {
  const { user, isLoadingAuth, navigateToLogin } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoadingAuth || !user) return;
    navigate({ to: destino(user), replace: true });
  }, [user, isLoadingAuth, navigate]);

  if (!isLoadingAuth && !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6">
        <div className="max-w-sm text-center">
          <h1 className="font-display text-2xl">Entre para continuar</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Use sua conta MesaOS para abrir o portal do seu restaurante.
          </p>
          <Button className="mt-6 w-full rounded-full" onClick={() => navigateToLogin()}>
            Fazer login
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
        Abrindo seu painel…
      </div>
    </div>
  );
}

export { destino };