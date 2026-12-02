import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { createCustomer, listCustomers } from "@/lib/server/crm";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authed/app/customers")({ component: CustomersPage, head: () => ({ meta: [{ title: "Clientes · MesaOS" }] }) });

function CustomersPage() {
  const queryClient = useQueryClient();
  const fetchCustomers = useServerFn(listCustomers);
  const addCustomer = useServerFn(createCustomer);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", email: "", notes: "" });
  const { data: customers = [], isLoading } = useQuery({ queryKey: ["customers", search], queryFn: () => fetchCustomers({ data: { search } }) });
  const mutation = useMutation({ mutationFn: () => addCustomer({ data: form }), onSuccess: () => { setForm({ name: "", phone: "", email: "", notes: "" }); queryClient.invalidateQueries({ queryKey: ["customers"] }); toast.success("Cliente cadastrado."); }, onError: (error) => toast.error(error?.message || "Não foi possível cadastrar o cliente.") });
  return <div className="space-y-6"><PageHeader eyebrow="Relacionamento" title="Clientes" description="Cadastre clientes e acompanhe o relacionamento com o estabelecimento." /><div className="grid gap-5 lg:grid-cols-[.8fr_1.2fr]"><section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm"><h2 className="font-display text-lg">Novo cliente</h2><form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><div><Label htmlFor="customer-name">Nome</Label><Input id="customer-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></div><div><Label htmlFor="customer-phone">Telefone</Label><Input id="customer-phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></div><div><Label htmlFor="customer-email">E-mail</Label><Input id="customer-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div><div><Label htmlFor="customer-notes">Observações</Label><Input id="customer-notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></div><Button className="w-full rounded-full" disabled={mutation.isPending}>{mutation.isPending ? "Salvando…" : "Cadastrar cliente"}</Button></form></section><section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-display text-lg">Base de clientes</h2><p className="text-sm text-muted-foreground">{customers.length} cadastro(s) neste estabelecimento.</p></div><Input className="w-full sm:w-56" placeholder="Buscar cliente" value={search} onChange={(event) => setSearch(event.target.value)} /></div>{isLoading ? <p className="mt-6 text-sm text-muted-foreground">Carregando clientes…</p> : <div className="mt-4 divide-y divide-border">{customers.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Nenhum cliente encontrado.</p> : customers.map((customer) => <div className="flex flex-wrap justify-between gap-3 py-3" key={customer.id}><div><p className="font-medium">{customer.name}</p><p className="text-xs text-muted-foreground">{customer.phone || customer.email || "Sem contato informado"}</p></div><p className="text-xs text-muted-foreground">{customer.total_orders || 0} pedido(s)</p></div>)}</div>}</section></div></div>;
}
