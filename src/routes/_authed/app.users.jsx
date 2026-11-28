import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listStaff, updateStaffRole } from "@/lib/server/team";
import { inviteStaff } from "@/lib/server/workspace";
import { staffRoleLabel, formatDate } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authed/app/users")({
  component: UsersPage,
  head: () => ({ meta: [{ title: "Equipe · MesaOS" }] }),
});

const roles = ["CLIENT_ADMIN", "MANAGER", "CASHIER", "WAITER", "KITCHEN"];

function UsersPage() {
  const queryClient = useQueryClient();
  const fetchStaff = useServerFn(listStaff);
  const changeRole = useServerFn(updateStaffRole);
  const invite = useServerFn(inviteStaff);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("WAITER");
  const [sending, setSending] = useState(false);

  const { data: staff = [], isLoading } = useQuery({
    queryKey: ["staff"],
    queryFn: () => fetchStaff({ data: {} }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["staff"] });

  const sendInvite = async (event) => {
    event.preventDefault();
    setSending(true);
    try {
      const result = await invite({ data: { email: email.trim(), staffRole: role } });
      if (!result?.assigned) throw new Error("Convites por e-mail ainda não estão configurados.");
      toast.success("Acesso configurado para a conta existente.");
      setEmail("");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível convidar.");
    } finally {
      setSending(false);
    }
  };

  const applyRole = async (userId, staffRole) => {
    try {
      await changeRole({ data: { userId, staffRole } });
      toast.success("Função atualizada.");
      refresh();
    } catch (error) {
      toast.error(error?.message || "Não foi possível alterar a função.");
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Equipe"
        title="Quem usa o sistema"
        description="Cada função vê apenas as telas da sua rotina. O acesso ao portal central do MesaOS nunca é concedido por aqui."
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-xl border border-border bg-card">
          <header className="border-b border-border px-4 py-3">
            <h2 className="text-[13px] font-medium">Equipe do restaurante</h2>
          </header>
          {isLoading ? (
            <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Carregando…</p>
          ) : staff.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Nenhum usuário vinculado.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {staff.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <p className="text-[13px] font-medium">{member.full_name || member.email}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {member.email} · desde {formatDate(member.created_date)}
                    </p>
                  </div>
                  {member.staff_role === "CLIENT_OWNER" ? (
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-[10.5px]">Proprietário</span>
                  ) : (
                    <select
                      value={member.staff_role || "WAITER"}
                      onChange={(event) => applyRole(member.id, event.target.value)}
                      className="rounded-lg border border-border bg-background px-2 py-1 text-[11.5px]"
                    >
                      {roles.map((key) => (
                        <option key={key} value={key}>
                          {staffRoleLabel[key]}
                        </option>
                      ))}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="h-fit rounded-xl border border-border bg-card p-4">
          <h2 className="text-[13px] font-medium">Convidar funcionário</h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
            A pessoa precisa criar uma conta primeiro. O envio de convites por e-mail ainda não está configurado.
          </p>
          <form onSubmit={sendInvite} className="mt-3 space-y-3">
            <div className="space-y-1.5">
              <Label>E-mail</Label>
              <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="garcom@restaurante.com" required />
            </div>
            <div className="space-y-1.5">
              <Label>Função</Label>
              <select
                value={role}
                onChange={(event) => setRole(event.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px]"
              >
                {roles.map((key) => (
                  <option key={key} value={key}>
                    {staffRoleLabel[key]}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" className="w-full rounded-full" disabled={sending}>
              {sending ? "Enviando…" : "Enviar convite"}
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}