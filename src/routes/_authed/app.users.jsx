import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Search, ShieldCheck, UsersRound } from "lucide-react";
import { createRole, createStaff, getUserPermissions, listRoles, listStaff, resetStaffPassword, setStaffStatus, setUserPermission, updateStaffRole } from "@/lib/server/team";
import { staffRoleLabel, formatDate } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import StatCard from "@/components/common/StatCard";

export const Route = createFileRoute("/_authed/app/users")({
  component: UsersPage,
  head: () => ({ meta: [{ title: "Equipe · MesaOS" }] }),
});

const standardRoles = ["CLIENT_ADMIN", "MANAGER", "CASHIER", "WAITER", "KITCHEN", "DELIVERY"];

function UsersPage() {
  const queryClient = useQueryClient();
  const fetchStaff = useServerFn(listStaff);
  const fetchRoles = useServerFn(listRoles);
  const registerStaff = useServerFn(createStaff);
  const registerRole = useServerFn(createRole);
  const changeRole = useServerFn(updateStaffRole);
  const changeStatus = useServerFn(setStaffStatus);
  const resetPassword = useServerFn(resetStaffPassword);
  const fetchPermissions = useServerFn(getUserPermissions);
  const savePermission = useServerFn(setUserPermission);
  const { data: users = [], isPending: usersPending, isError: usersError, error: usersQueryError, refetch: refetchUsers } = useQuery({ queryKey: ["staff"], queryFn: () => fetchStaff({ data: {} }) });
  const { data: roles = [], isPending: rolesPending, isError: rolesError, error: rolesQueryError, refetch: refetchRoles } = useQuery({ queryKey: ["staff-roles"], queryFn: () => fetchRoles({ data: {} }) });
  const [form, setForm] = useState({ fullName: "", username: "", email: "", password: "", staffRole: "WAITER", roleId: "" });
  const [newRole, setNewRole] = useState({ name: "", description: "" });
  const [saving, setSaving] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [permissionsLoading, setPermissionsLoading] = useState(false);
  const [permissionsError, setPermissionsError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [userSearch, setUserSearch] = useState("");

  const selectUser = async (user) => {
    setSelectedUser(user);
    setPermissions(null);
    setPermissionsLoading(true);
    setPermissionsError("");
    try { setPermissions(await fetchPermissions({ data: { userId: user.id } })); } catch (error) { setPermissionsError(error?.message || "Não foi possível carregar permissões."); }
    finally { setPermissionsLoading(false); }
  };

  const submitStaff = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await registerStaff({ data: form });
      setForm({ fullName: "", username: "", email: "", password: "", staffRole: "WAITER", roleId: "" });
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
      toast.success("Funcionário cadastrado.");
    } catch (error) { toast.error(error?.message || "Não foi possível cadastrar o funcionário."); }
    finally { setSaving(false); }
  };

  const submitRole = async (event) => {
    event.preventDefault();
    try {
      await registerRole({ data: { ...newRole, permissions: [] } });
      setNewRole({ name: "", description: "" });
      await queryClient.invalidateQueries({ queryKey: ["staff-roles"] });
      toast.success("Função personalizada criada.");
    } catch (error) { toast.error(error?.message || "Não foi possível criar a função."); }
  };

  const roleOptions = roles.filter((role) => role.is_system || role.type === "CUSTOM");
  const visibleUsers = users.filter((user) => `${user.full_name || ""} ${user.username || ""} ${user.email || ""}`.toLocaleLowerCase("pt-BR").includes(userSearch.trim().toLocaleLowerCase("pt-BR")));
  const activeUsers = users.filter((user) => user.status === "active").length;
  const permissionCatalog = [
    { key: "dashboard.view", label: "Visualizar painel" },
    { key: "orders.view", label: "Visualizar pedidos" },
    { key: "orders.create", label: "Criar pedidos" },
    { key: "orders.cancel", label: "Cancelar pedidos" },
    { key: "cash.view", label: "Visualizar caixa" },
    { key: "cash.open", label: "Abrir caixa" },
    { key: "cash.close", label: "Fechar caixa" },
    { key: "cash.refund", label: "Estornar pagamentos" },
    { key: "products.view", label: "Visualizar produtos" },
    { key: "products.create", label: "Cadastrar produtos" },
    { key: "products.update", label: "Editar produtos" },
    { key: "stock.view", label: "Visualizar estoque" },
    { key: "stock.entry", label: "Registrar entrada no estoque" },
    { key: "stock.exit", label: "Registrar saída do estoque" },
    { key: "delivery.view", label: "Visualizar entregas" },
    { key: "delivery.update", label: "Atualizar entregas" },
    { key: "reports.view", label: "Visualizar relatórios" },
    { key: "employees.view", label: "Visualizar equipe" },
    { key: "employees.create", label: "Cadastrar funcionários" },
    { key: "employees.update", label: "Editar funcionários" },
    { key: "employees.disable", label: "Bloquear funcionários" },
    { key: "employees.permissions.manage", label: "Gerenciar permissões da equipe" },
    { key: "settings.view", label: "Visualizar configurações" },
    { key: "settings.update", label: "Alterar configurações" },
  ];
  const updatePermission = async (permission, effect) => {
    if (!selectedUser) return;
    try { await savePermission({ data: { userId: selectedUser.id, permission, effect } }); setPermissions(await fetchPermissions({ data: { userId: selectedUser.id } })); toast.success("Permissão atualizada."); } catch (error) { toast.error(error?.message || "Não foi possível atualizar a permissão."); }
  };
  const updateStatus = async (status) => {
    if (!selectedUser) return;
    try { await changeStatus({ data: { userId: selectedUser.id, status } }); await queryClient.invalidateQueries({ queryKey: ["staff"] }); setSelectedUser({ ...selectedUser, status }); toast.success("Status atualizado."); } catch (error) { toast.error(error?.message || "Não foi possível atualizar o status."); }
  };
  const updatePassword = async () => {
    if (!selectedUser || newPassword.length < 8) return toast.error("A senha deve ter pelo menos 8 caracteres.");
    try { await resetPassword({ data: { userId: selectedUser.id, password: newPassword } }); setNewPassword(""); toast.success("Senha redefinida e sessões encerradas."); } catch (error) { toast.error(error?.message || "Não foi possível redefinir a senha."); }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Configurações" title="Equipe" description="Cadastre funcionários diretamente no estabelecimento e controle suas funções." />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard label="Pessoas na equipe" value={users.length} hint="Usuários deste estabelecimento" />
        <StatCard label="Acessos ativos" value={activeUsers} hint="Contas habilitadas para entrar" tone="primary" />
        <div className="col-span-2 xl:col-span-1"><StatCard label="Funções personalizadas" value={roles.filter((role) => !role.is_system).length} hint="Perfis criados pela sua equipe" /></div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><UsersRound className="h-5 w-5" aria-hidden="true" /></span><div><h2 className="font-display text-lg font-semibold">Adicionar à equipe</h2><p className="text-xs text-muted-foreground">Acesso individual para este estabelecimento</p></div></div>
          <form className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2" onSubmit={submitStaff}>
            <div><Label htmlFor="fullName">Nome completo</Label><Input id="fullName" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></div>
            <div><Label htmlFor="username">Usuário</Label><Input id="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></div>
            <div><Label htmlFor="email">E-mail (opcional)</Label><Input id="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label htmlFor="password">Senha inicial</Label><Input id="password" type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></div>
            <div><Label htmlFor="staffRole">Função</Label><select id="staffRole" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.staffRole} onChange={(e) => setForm({ ...form, staffRole: e.target.value, roleId: "" })}>{standardRoles.map((key) => <option key={key} value={key}>{staffRoleLabel[key] || key}</option>)}{roles.filter((role) => !role.is_system).map((role) => <option key={role.id} value="CUSTOM">{role.name}</option>)}</select></div>
            {form.staffRole === "CUSTOM" && <div><Label htmlFor="roleId">Função personalizada</Label><select id="roleId" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })} required><option value="">Selecione</option>{roles.filter((role) => !role.is_system).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></div>}
            <Button className="sm:col-span-2 rounded-full" disabled={saving}>{saving ? "Cadastrando…" : "Cadastrar funcionário"}</Button>
          </form>
        </section>
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-foreground"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></span><div><h2 className="font-display text-lg font-semibold">Funções e acessos</h2><p className="text-xs text-muted-foreground">Crie um perfil sob medida para a equipe</p></div></div>
          <form className="mt-5 space-y-3" onSubmit={submitRole}><div><Label htmlFor="roleName">Nome</Label><Input id="roleName" value={newRole.name} onChange={(e) => setNewRole({ ...newRole, name: e.target.value })} required /></div><div><Label htmlFor="roleDescription">Descrição</Label><Input id="roleDescription" value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} /></div><Button variant="outline" className="w-full rounded-full">Criar função</Button></form>
          {rolesError ? <div className="mt-4"><ErrorState title="Não foi possível carregar as funções." message={rolesQueryError?.message} onRetry={refetchRoles} /></div> : rolesPending ? <div className="mt-4"><LoadingState label="Carregando funções…" /></div> : <div className="mt-5 space-y-2">{roleOptions.filter((role) => !role.is_system).length === 0 ? <p className="rounded-lg bg-muted/50 px-3 py-4 text-center text-xs text-muted-foreground">Nenhuma função personalizada cadastrada.</p> : roleOptions.filter((role) => !role.is_system).map((role) => <div key={role.id} className="rounded-lg border border-border px-3 py-2 text-sm"><strong>{role.name}</strong><p className="text-xs text-muted-foreground">{role.description || "Sem descrição"}</p></div>)}</div>}
        </section>
      </div>
      <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="font-display text-lg font-semibold">Pessoas e permissões</h2><p className="mt-1 text-xs text-muted-foreground">{visibleUsers.length} de {users.length} pessoas vinculadas a este estabelecimento.</p></div><label className="relative min-w-0 sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input className="pl-9" aria-label="Buscar pessoa da equipe" placeholder="Buscar por nome ou e-mail" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} /></label></div>
        {usersError ? <div className="mt-4"><ErrorState title="Não foi possível carregar a equipe." message={usersQueryError?.message} onRetry={refetchUsers} /></div> : usersPending ? <div className="mt-4"><LoadingState label="Carregando equipe…" /></div> : users.length === 0 ? <EmptyState title="Sua equipe ainda está vazia." description="Cadastre funcionários no formulário acima para começar a organizar os acessos." /> : visibleUsers.length === 0 ? <EmptyState title="Nenhuma pessoa corresponde à busca." description="Tente outro nome de usuário ou e-mail." /> : <div className="mt-4 space-y-2">
          {visibleUsers.map((user) => <div key={user.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border/70 bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{(user.full_name || user.username || user.email || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}</span><button type="button" className="min-w-0 text-left" onClick={() => selectUser(user)}><p className="truncate font-medium">{user.full_name || user.username || user.email}</p><p className="break-all text-xs text-muted-foreground">{user.email || user.username} · desde {formatDate(user.created_date)}</p></button><span className={`hidden shrink-0 rounded-full px-2 py-1 text-[10px] font-medium sm:inline-flex ${user.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}`}>{user.status === "active" ? "Ativo" : "Bloqueado"}</span></div>
            <select aria-label={`Função de ${user.full_name || user.username || user.email}`} disabled={user.staff_role === "CLIENT_OWNER" || user.role === "admin"} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs disabled:cursor-not-allowed disabled:opacity-60 sm:w-56" value={user.staff_role === "CUSTOM" ? `CUSTOM:${user.custom_role_id}` : user.staff_role} onChange={async (event) => {
              const selected = event.target.value;
              const customRole = selected.startsWith("CUSTOM:");
              const data = { userId: user.id, staffRole: customRole ? "CUSTOM" : selected, roleId: customRole ? selected.slice("CUSTOM:".length) : "" };
              try { await changeRole({ data }); await queryClient.invalidateQueries({ queryKey: ["staff"] }); toast.success("Função atualizada."); }
              catch (error) { toast.error(error?.message || "Não foi possível alterar a função."); }
            }}>
              {standardRoles.map((key) => <option key={key} value={key}>{staffRoleLabel[key] || key}</option>)}
              {roles.filter((role) => !role.is_system).map((role) => <option key={role.id} value={`CUSTOM:${role.id}`}>{role.name}</option>)}
            </select>
          </div>)}
        </div>}
      </section>
      {selectedUser && <section className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h2 className="break-words font-display text-lg">Acessos de {selectedUser.full_name || selectedUser.email}</h2><p className="text-sm text-muted-foreground">Negativas individuais prevalecem sobre a função; permissões herdadas mostram o acesso padrão.</p></div><Button className="w-full sm:w-auto" variant="ghost" onClick={() => setSelectedUser(null)}>Fechar</Button></div>{selectedUser.staff_role === "CLIENT_OWNER" || selectedUser.role === "admin" ? <div className="mt-4 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">A conta responsável tem acesso definido pela função e não pode ser bloqueada, ter a senha redefinida ou receber exceções nesta tela.</div> : <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap"><Button size="sm" variant="outline" onClick={() => updateStatus(selectedUser.status === "active" ? "blocked" : "active")}>{selectedUser.status === "active" ? "Bloquear acesso" : "Reativar acesso"}</Button><Input className="w-full sm:max-w-xs" type="password" placeholder="Nova senha (8+ caracteres)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /><Button size="sm" onClick={updatePassword}>Redefinir senha</Button></div>}{permissionsError ? <div className="mt-4"><ErrorState title="Não foi possível carregar as permissões." message={permissionsError} /></div> : permissionsLoading ? <div className="mt-4"><LoadingState label="Carregando permissões…" /></div> : permissions && <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{permissionCatalog.map(({ key, label }) => { const exception = permissions.exceptions.find((item) => item.permission === key); const effect = exception?.effect || "INHERIT"; const isEffective = permissions.effective.includes(key); const statusLabel = effect === "DENY" ? "Negada" : effect === "ALLOW" ? "Exceção liberada" : isEffective ? "Acesso herdado" : "Sem acesso"; return <div key={key} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"><span className="min-w-0"><span className="block text-pretty">{label}</span><span className={`mt-1 inline-block text-[10px] ${effect === "DENY" ? "text-destructive" : isEffective ? "text-primary" : "text-muted-foreground"}`}>{statusLabel}</span></span><select aria-label={`Permissão: ${label}`} disabled={selectedUser.staff_role === "CLIENT_OWNER" || selectedUser.role === "admin"} className="h-8 shrink-0 rounded border border-input bg-background px-1 disabled:cursor-not-allowed disabled:opacity-60" value={effect} onChange={(e) => updatePermission(key, e.target.value)}><option value="INHERIT">Herdar</option><option value="ALLOW">Permitir</option><option value="DENY">Negar</option></select></div>; })}</div>}</section>}
    </div>
  );
}
