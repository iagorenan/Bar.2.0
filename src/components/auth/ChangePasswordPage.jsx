import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mesaApi } from "@/lib/client";

export function ChangePasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (password.length < 12) return setError("A nova senha deve ter pelo menos 12 caracteres.");
    if (password !== confirmation) return setError("As senhas não conferem.");
    setBusy(true);
    try {
      await mesaApi.auth.changePassword(password);
      window.location.href = "/painel";
    } catch (err) {
      setError(err.message || "Não foi possível alterar a senha.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout icon={LockKeyhole} title="Redefina sua senha" subtitle="Por segurança, defina uma nova senha antes de continuar.">
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="new-password">Nova senha</Label><Input id="new-password" type="password" minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} autoFocus /></div>
        <div className="space-y-2"><Label htmlFor="confirm-password">Confirme a nova senha</Label><Input id="confirm-password" type="password" minLength={12} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
        <SubmitButton busy={busy} busyLabel="Salvando...">Salvar nova senha</SubmitButton>
      </form>
    </AuthLayout>
  );
}
