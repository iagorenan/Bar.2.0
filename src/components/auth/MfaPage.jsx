import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mesaApi } from "@/lib/client";
import { safeReturnTo } from "@/lib/authReturnTo";

export function MfaPage() {
  const navigate = useNavigate();
  const safeDestination = safeReturnTo();
  const returnTo = safeDestination === "/" ? "/painel" : safeDestination;
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await mesaApi.auth.verifyMfa(code);
      window.location.href = result?.must_change_password || result?.user?.must_change_password
        ? `/change-password?returnTo=${encodeURIComponent(returnTo)}`
        : returnTo;
    } catch (err) {
      setError(err.message || "Código inválido.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout icon={ShieldCheck} title="Autenticação em duas etapas" subtitle="Digite o código de 6 dígitos do seu aplicativo autenticador.">
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="mfa-code">Código de verificação</Label>
          <Input
            id="mfa-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-12 text-center text-2xl tracking-[0.4em]"
          />
        </div>
        <SubmitButton busy={busy} busyLabel="Verificando..." disabled={code.length !== 6}>
          Entrar
        </SubmitButton>
        <button type="button" onClick={() => navigate({ to: "/login" })} className="flex w-full items-center justify-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar ao login
        </button>
      </form>
    </AuthLayout>
  );
}
