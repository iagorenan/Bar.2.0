import { useQuery } from "@tanstack/react-query";
import { mesaApi } from "@/lib/client";
import { useAuth } from "@/lib/AuthContext";
import { useServerFn } from "@tanstack/react-start";
import { getCurrentAuthorization } from "@/lib/server/authorization-fn";

export function useWorkspace() {
  const { user, isLoadingAuth } = useAuth();
  const organizationId = user?.organization_id || "";
  const fetchAuthorization = useServerFn(getCurrentAuthorization);
  const authorizationQuery = useQuery({
    queryKey: ["authorization", user?.id || "anon", organizationId],
    enabled: Boolean(user?.id && organizationId),
    queryFn: () => fetchAuthorization({ data: {} }),
  });

  const query = useQuery({
    queryKey: ["workspace", user?.id || "anon", organizationId],
    enabled: Boolean(organizationId),
    queryFn: async () => {
      const [organizations, establishments, subscriptions, integrations] = await Promise.all([
        mesaApi.entities.Organization.filter({ organization_id: organizationId }),
        mesaApi.entities.Establishment.filter({ organization_id: organizationId }),
        mesaApi.entities.Subscription.filter({ organization_id: organizationId }),
        mesaApi.entities.DeliveryIntegration.filter({ organization_id: organizationId }),
      ]);
      const subscription = subscriptions[0] || null;
      let plan = null;
      if (subscription) {
        const plans = await mesaApi.entities.Plan.list();
        plan = plans.find((p) => p.id === subscription.plan_id) || null;
      }
      return { organization: organizations[0] || null, establishments, subscription, plan, integrations };
    },
  });

  const establishments = query.data?.establishments || [];
  const establishment = establishments.find((item) => item.id === user?.establishment_id) || establishments[0] || null;

  return {
    user,
    isLoadingAuth,
    isPlatformAdmin: user?.role === "admin",
    organization: query.data?.organization || null,
    establishments,
    establishment,
    subscription: query.data?.subscription || null,
    plan: query.data?.plan || null,
    integrations: query.data?.integrations || [],
    permissions: authorizationQuery.data?.permissions || [],
    loading: isLoadingAuth || (Boolean(organizationId) && (query.isPending || authorizationQuery.isPending)),
    authorizationLoading: authorizationQuery.isPending,
    refresh: query.refetch,
  };
}

export const planHasFeature = (plan, feature) => Boolean(plan && Array.isArray(plan.features) && plan.features.includes(feature));