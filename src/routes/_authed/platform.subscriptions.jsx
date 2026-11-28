import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useState } from "react";
import { mesaApi } from "@/lib/client";
import { setSubscriptionStatus } from "@/lib/server/platform";
import { brl, formatDate, subscriptionLabel } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import StatusPill from "@/components/common/StatusPill";

export const Route = createFileRoute("/_authed/platform/subscriptions")({
  component: SubscriptionsPage,
  head: () => ({ meta: [{ title: "Assinaturas · MesaOS central" }] }),
});

const statuses = ["TRIALING", "ACTIVE", "PENDING", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"];

function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const changeStatus = useServerFn(setSubscriptionStatus);
  const [busy, setBusy] = useState(false);

  const { data: subscriptions = [] } = useQuery({
    queryKey: ["platform-subscriptions"],
    queryFn: () => mesaApi.entities.Subscription.list({ sort: "-created_date" }),
  });

  const apply = async (subscriptionId, status) => {
    setBusy(true);
    try {
      await changeStatus({ data: { subscriptionId, status } });
      toast.success("Assinatura atualizada.");
      queryClient.invalidateQueries({ queryKey: ["platform-subscriptions"] });
      queryClient.invalidateQueries({ queryKey: ["platform-dashboard"] });
    } catch (error) {
      toast.error(error?.message || "Não foi possível atualizar.");
    } finally {
      setBusy(false);
    }
  };

  const total = subscriptions
    .filter((s) => s.status === "ACTIVE")
    .reduce((sum, s) => sum + (s.billing_cycle === "annual" ? Number(s.amount_cents || 0) / 12 : Number(s.amount_cents || 0)), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Comercial"
        title="Assinaturas"
        description={`${subscriptions.length} assinaturas · ${brl(total)} de MRR ativo. Cada mudança de situação fica registrada na auditoria.`}
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <th className="px-4 py-2.5 font-normal">Organização</th>
                <th className="px-4 py-2.5 font-normal">Plano</th>
                <th className="px-4 py-2.5 font-normal">Ciclo</th>
                <th className="px-4 py-2.5 font-normal">Valor</th>
                <th className="px-4 py-2.5 font-normal">Próxima cobrança</th>
                <th className="px-4 py-2.5 font-normal">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {subscriptions.map((subscription) => (
                <tr key={subscription.id} className="text-[12.5px]">
                  <td className="px-4 py-3">
                    <p className="font-medium">{subscription.organization_name || subscription.organization_id.slice(0, 8)}</p>
                    <p className="text-[10.5px] text-muted-foreground">início {formatDate(subscription.started_at)}</p>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{subscription.plan_name || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{subscription.billing_cycle === "annual" ? "anual" : "mensal"}</td>
                  <td className="num px-4 py-3">{brl(subscription.amount_cents)}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {formatDate(subscription.next_billing_at || subscription.trial_ends_at)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <StatusPill map={subscriptionLabel} value={subscription.status} />
                      <select
                        value={subscription.status}
                        disabled={busy}
                        onChange={(event) => apply(subscription.id, event.target.value)}
                        className="rounded-lg border border-border bg-background px-2 py-1 text-[10.5px]"
                      >
                        {statuses.map((status) => (
                          <option key={status} value={status}>
                            {subscriptionLabel[status].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {subscriptions.length === 0 && (
          <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">Nenhuma assinatura ainda.</p>
        )}
      </div>
    </div>
  );
}