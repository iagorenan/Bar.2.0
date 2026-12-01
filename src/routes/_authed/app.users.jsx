import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { createRole, createStaff, getUserPermissions, listRoles, listStaff, resetStaffPassword, setStaffStatus, setUserPermission, updateStaffRole } from "@/lib/server/team";
import { staffRoleLabel, formatDate } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  const { data: users = [], isLoading } = useQuery({ queryKey: ["staff"], queryFn: () => fetchStaff({ data: {} }) });
  const { data: roles = [] } = useQuery({ queryKey: ["staff-roles"], queryFn: () => fetchRoles({ data: {} }) });
  const [form, setForm] = useState({ fullName: "", username: "", email: "", password: "", staffRole: "WAITER", roleId: "" });
  const [newRole, setNewRole] = useState({ name: "", description: "" });
  const [saving, setSaving] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [newPassword, setNewPassword] = useState("");

  const selectUser = async (user) => {
    setSelectedUser(user);
    try { setPermissions(await fetchPermissions({ data: { userId: user.id } })); } catch (error) { toast.error(error?.message || "Não foi possível carregar permissões."); }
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
  const permissionCatalog = ["dashboard.view", "orders.view", "orders.create", "orders.cancel", "cash.view", "cash.open", "cash.close", "products.manage", "stock.manage", "delivery.view", "reports.view", "employees.manage", "settings.view"];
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
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="font-display text-lg">Cadastrar funcionário</h2>
          <p className="mt-1 text-sm text-muted-foreground">A conta é criada agora, sem convite por e-mail.</p>
          <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={submitStaff}>
            <div><Label htmlFor="fullName">Nome completo</Label><Input id="fullName" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></div>
            <div><Label htmlFor="username">Usuário</Label><Input id="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></div>
            <div><Label htmlFor="email">E-mail (opcional)</Label><Input id="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label htmlFor="password">Senha inicial</Label><Input id="password" type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></div>
            <div><Label htmlFor="staffRole">Função</Label><select id="staffRole" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.staffRole} onChange={(e) => setForm({ ...form, staffRole: e.target.value, roleId: "" })}>{standardRoles.map((key) => <option key={key} value={key}>{staffRoleLabel[key] || key}</option>)}{roles.filter((role) => !role.is_system).map((role) => <option key={role.id} value="CUSTOM">{role.name}</option>)}</select></div>
            {form.staffRole === "CUSTOM" && <div><Label htmlFor="roleId">Função personalizada</Label><select id="roleId" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })} required><option value="">Selecione</option>{roles.filter((role) => !role.is_system).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></div>}
            <Button className="sm:col-span-2 rounded-full" disabled={saving}>{saving ? "Cadastrando…" : "Cadastrar funcionário"}</Button>
          </form>
        </section>
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="font-display text-lg">Nova função personalizada</h2>
          <p className="mt-1 text-sm text-muted-foreground">Crie uma função para este estabelecimento.</p>
          <form className="mt-5 space-y-3" onSubmit={submitRole}><div><Label htmlFor="roleName">Nome</Label><Input id="roleName" value={newRole.name} onChange={(e) => setNewRole({ ...newRole, name: e.target.value })} required /></div><div><Label htmlFor="roleDescription">Descrição</Label><Input id="roleDescription" value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} /></div><Button variant="outline" className="w-full rounded-full">Criar função</Button></form>
          <div className="mt-5 space-y-2">{roleOptions.filter((role) => !role.is_system).map((role) => <div key={role.id} className="rounded-lg border border-border px-3 py-2 text-sm"><strong>{role.name}</strong><p className="text-xs text-muted-foreground">{role.description || "Sem descrição"}</p></div>)}</div>
        </section>
      </div>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm"><h2 className="font-display text-lg">Funcionários cadastrados</h2>{isLoading ? <p className="mt-4 text-sm text-muted-foreground">Carregando…</p> : <div className="mt-4 divide-y divide-border">{users.map((user) => <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><button type="button" className="text-left" onClick={() => selectUser(user)}><p className="font-medium">{user.full_name || user.email}</p><p className="text-xs text-muted-foreground">{user.email} · {formatDate(user.created_date)} · {user.status}</p></button><select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={user.staff_role} onChange={async (e) => { try { await changeRole({ data: { userId: user.id, staffRole: e.target.value } }); await queryClient.invalidateQueries({ queryKey: ["staff"] }); toast.success("Função atualizada."); } catch (error) { toast.error(error?.message || "Não foi possível alterar a função."); } }}>{standardRoles.map((key) => <option key={key} value={key}>{staffRoleLabel[key] || key}</option>)}{roles.filter((role) => !role.is_system).map((role) => <option key={role.id} value="CUSTOM">{role.name}</option>)}</select></div>)}</div>}</section>
      {selectedUser && <section className="rounded-2xl border border-border bg-card p-5 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="font-display text-lg">Acessos de {selectedUser.full_name || selectedUser.email}</h2><p className="text-sm text-muted-foreground">Permissões negadas prevalecem sobre as herdadas.</p></div><Button variant="ghost" onClick={() => setSelectedUser(null)}>Fechar</Button></div><div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => updateStatus(selectedUser.status === "active" ? "blocked" : "active")}>{selectedUser.status === "active" ? "Bloquear acesso" : "Reativar acesso"}</Button><Input className="max-w-xs" type="password" placeholder="Nova senha (8+ caracteres)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /><Button size="sm" onClick={updatePassword}>Redefinir senha</Button></div>{permissions && <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{permissionCatalog.map((permission) => { const exception = permissions.exceptions.find((item) => item.permission === permission); const effect = exception?.effect || "INHERIT"; return <div key={permission} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"><span>{permission}</span><select className="h-7 rounded border border-input bg-background px-1" value={effect} onChange={(e) => updatePermission(permission, e.target.value)}><option value="INHERIT">Herdar</option><option value="ALLOW">Permitir</option><option value="DENY">Negar</option></select></div>; })}</div>}</section>}
    </div>
  );
}
