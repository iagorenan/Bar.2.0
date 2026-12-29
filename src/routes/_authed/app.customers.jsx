import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { createCustomer, listCustomers } from "@/lib/server/crm";
import PageHeader from "@/components/common/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/QueryFeedback";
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
  const { data: customers = [], isPending, isError, error, refetch } = useQuery({ queryKey: ["customers", search], queryFn: () => fetchCustomers({ data: { search } }) });
  const mutation = useMutation({
    mutationFn: () => addCustomer({ data: form }),
    onSuccess: () => { setForm({ name: "", phone: "", email: "", notes: "" }); queryClient.invalidateQueries({ queryKey: ["customers"] }); toast.success("Cliente cadastrado."); },
    onError: (error) => toast.error(error?.message || "Não foi possível cadastrar o cliente."),
  });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Relacionamento" title="Clientes" description="Cadastre clientes e acompanhe o relacionamento com este estabelecimento." />
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(16rem,.8fr)_minmax(0,1.2fr)]">
        <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <h2 className="font-display text-lg">Novo cliente</h2>
          <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
            <div><Label htmlFor="customer-name">Nome</Label><Input id="customer-name" autoComplete="name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></div>
            <div><Label htmlFor="customer-phone">Telefone</Label><Input id="customer-phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></div>
            <div><Label htmlFor="customer-email">E-mail</Label><Input id="customer-email" type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div>
            <div><Label htmlFor="customer-notes">Observações</Label><Input id="customer-notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></div>
            <Button type="submit" className="w-full" disabled={mutation.isPending || form.name.trim().length < 2}>{mutation.isPending ? "Salvando…" : "Cadastrar cliente"}</Button>
          </form>
        </section>

        <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div><h2 className="font-display text-lg">Base de clientes</h2><p className="text-sm text-muted-foreground">{customers.length} cadastro(s) encontrado(s).</p></div>
            <Input className="w-full sm:max-w-60" aria-label="Buscar cliente" placeholder="Buscar por nome ou contato" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <div className="mt-4">
            {isError ? <ErrorState title="Não foi possível carregar os clientes." message={error?.message} onRetry={refetch} /> : isPending ? <LoadingState label="Carregando clientes…" /> : customers.length === 0 ? <EmptyState title={search ? "Nenhum cliente corresponde à busca." : "Nenhum cliente cadastrado ainda."} description={search ? "Tente outro nome, telefone ou e-mail." : "Os clientes cadastrados aparecerão aqui."} /> : (
              <ul className="divide-y divide-border">
                {customers.map((customer) => <li className="flex min-w-0 flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4" key={customer.id}>
                  <div className="min-w-0"><p className="truncate font-medium">{customer.name}</p><p className="break-all text-xs text-muted-foreground">{customer.phone || customer.email || "Sem contato informado"}</p></div>
                  <p className="shrink-0 text-xs text-muted-foreground">{customer.total_orders || 0} pedido(s)</p>
                </li>)}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
