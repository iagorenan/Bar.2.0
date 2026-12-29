import { ArrowLeft, Mail } from "lucide-react";
import { useState } from "react";
import { mesaApi } from "@/lib/client";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthLink, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeReturnTo } from "@/lib/authReturnTo";

export function ForgotPasswordPage() {
  const returnTo = safeReturnTo();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await mesaApi.auth.resetPasswordRequest(email);
      setSent(true);
    } catch (err) {
      setError(err.message || "Não foi possível enviar o link de recuperação. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout icon={Mail} title="Recuperar senha" subtitle="Informe seu e-mail e enviaremos um link seguro se a conta existir.">
      <form onSubmit={submit} className="space-y-4">
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {sent && <p role="status" aria-live="polite" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Se existir uma conta para este e-mail, o link de recuperação foi enviado. Verifique a caixa de entrada e o spam.</p>}
          <div className="space-y-2">
            <Label htmlFor="forgot-email">E-mail</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="forgot-email" type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setSent(false); setError(""); }} className="h-12 pl-10" required />
            </div>
          </div>
          <SubmitButton busy={busy} busyLabel="Enviando...">
            Enviar link
          </SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        <AuthLink to="/login" returnTo={returnTo}>
          <ArrowLeft className="mr-1 inline h-3 w-3" aria-hidden="true" />
          Voltar ao login
        </AuthLink>
      </p>
    </AuthLayout>
  );
}
