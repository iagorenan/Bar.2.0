import { Lock, LogIn, Mail } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, AuthLink, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginWithMfa } from "@/lib/authMfa";
import { safeReturnTo } from "@/lib/authReturnTo";

// The /login page. A safe ?returnTo= destination receives the visitor after sign-in.
export function LoginPage() {
  const safeDestination = safeReturnTo();
  const returnTo = safeDestination === "/" ? "/painel" : safeDestination;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

async function submit(e) {
  e.preventDefault();
  setError("");
  setBusy(true);
  try {
    const result = await loginWithMfa(email, password);
    if (result?.mfa_required) {
      window.location.href = "/mfa";
    } else if (result?.must_change_password || result?.user?.must_change_password) {
      window.location.href = `/change-password?returnTo=${encodeURIComponent(returnTo)}`;
    } else {
      window.location.href = returnTo;
    }
  } catch (err) {
    setError(err.message || "E-mail ou senha inválidos.");
    setBusy(false);
  }
}

  return (
    <AuthLayout icon={LogIn} title="Bem-vindo de volta" subtitle="Entre na sua conta">
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="login-email">E-mail</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="login-email" type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 pl-10" required />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Senha</Label>
            <AuthLink to="/forgot-password" returnTo={returnTo} className="text-xs text-primary hover:underline">
              Esqueceu a senha?
            </AuthLink>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="login-password" type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-10" required />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel="Entrando...">
          Entrar
        </SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <AuthLink to="/register" returnTo={returnTo}>
          Criar conta
        </AuthLink>
      </p>
    </AuthLayout>
  );
}
