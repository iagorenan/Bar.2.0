import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { AuthLayout } from "@/components/auth/AuthLayout";

export function MfaPage() {
  return (
    <AuthLayout icon={ShieldCheck} title="Autenticação em duas etapas" subtitle="Este recurso será habilitado após a configuração do provedor de autenticação.">
      <Link to="/login" className="inline-flex h-12 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground">
        Voltar ao login
      </Link>
    </AuthLayout>
  );
}
