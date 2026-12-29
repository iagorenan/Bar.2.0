import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { mesaApi } from "@/lib/client";
import { useWorkspace } from "@/lib/workspace";
import { brl } from "@/lib/format";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AddonGroupDialog from "@/components/products/AddonGroupDialog";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";

export const Route = createFileRoute("/_authed/app/categories")({
  component: CategoriesPage,
  head: () => ({ meta: [{ title: "Categorias e adicionais · MesaOS" }] }),
});

function CategoriesPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const organizationId = establishment?.organization_id;
  const queryClient = useQueryClient();
  const [newCategory, setNewCategory] = useState("");
  const [addonOpen, setAddonOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["catalog", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: async () => {
      const [categories, groups] = await Promise.all([
        mesaApi.entities.Category.filter({ establishment_id: establishmentId }, { sort: "sort_order" }),
        mesaApi.entities.AddonGroup.filter({ establishment_id: establishmentId }, { sort: "name" }),
      ]);
      return { categories: categories.items, groups: groups.items };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["catalog"] });

  if (isError) return <div><PageHeader eyebrow="Catálogo" title="Categorias e adicionais" description="Organize os produtos e as opções disponíveis no cardápio." /><ErrorState title="Não foi possível carregar o catálogo." message={error?.message} onRetry={refetch} /></div>;
  if (isPending) return <div><PageHeader eyebrow="Catálogo" title="Categorias e adicionais" description="Organize os produtos e as opções disponíveis no cardápio." /><LoadingState label="Carregando categorias e adicionais…" /></div>;

  const addCategory = async () => {
    if (!newCategory.trim()) return;
    await mesaApi.entities.Category.create({
      organization_id: organizationId,
      establishment_id: establishmentId,
      name: newCategory.trim(),
      sort_order: (data?.categories || []).length,
      active: true,
    });
    setNewCategory("");
    refresh();
    toast.success("Categoria criada.");
  };

  const renameCategory = async (category, name) => {
    if (!name.trim() || name === category.name) return;
    await mesaApi.entities.Category.update(category.id, { name: name.trim() });
    refresh();
  };

  const removeCategory = async (category) => {
    if (!confirm(`Excluir a categoria ${category.name}?`)) return;
    await mesaApi.entities.Category.delete(category.id);
    refresh();
  };

  const removeGroup = async (group) => {
    if (!confirm(`Excluir o grupo ${group.name}?`)) return;
    await mesaApi.entities.AddonGroup.delete(group.id);
    refresh();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catálogo único"
        title="Categorias e adicionais"
        description="Organize o cardápio por seções e defina adicionais reutilizáveis. Os preços dos adicionais são sempre conferidos no servidor."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card">
          <header className="border-b border-border px-4 py-3">
            <h2 className="text-[13px] font-medium">Categorias</h2>
          </header>
          <div className="flex gap-2 border-b border-border px-4 py-3">
            <Input
              value={newCategory}
              onChange={(event) => setNewCategory(event.target.value)}
              placeholder="Bebidas, Sobremesas…"
              onKeyDown={(event) => event.key === "Enter" && addCategory()}
            />
            <Button className="rounded-full" onClick={addCategory}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {(data?.categories || []).length === 0 ? (
            <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Nenhuma categoria ainda.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {data.categories.map((category) => (
                <li key={category.id} className="flex items-center gap-2 px-4 py-2.5">
                  <Input
                    defaultValue={category.name}
                    onBlur={(event) => renameCategory(category, event.target.value)}
                    className="h-8 flex-1 border-transparent bg-transparent px-1 text-[13px] focus:border-border"
                  />
                  <button onClick={() => removeCategory(category)} className="text-[10.5px] text-muted-foreground hover:text-destructive">
                    excluir
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card">
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[13px] font-medium">Grupos de adicionais</h2>
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setEditingGroup(null);
                setAddonOpen(true);
              }}
            >
              <Plus className="mr-1 h-3.5 w-3.5" /> novo grupo
            </Button>
          </header>
          {(data?.groups || []).length === 0 ? (
            <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">
              Nenhum adicional cadastrado. Ex.: ponto da carne, extras, molhos.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">
              {data.groups.map((group) => (
                <li key={group.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-medium">{group.name}</p>
                      <p className="text-[10.5px] text-muted-foreground">
                        {group.min_select || 0}–{group.max_select || 1} escolhas · {(group.items || []).length} opções
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setEditingGroup(group);
                          setAddonOpen(true);
                        }}
                        className="text-[10.5px] text-primary"
                      >
                        editar
                      </button>
                      <button onClick={() => removeGroup(group)} className="text-[10.5px] text-muted-foreground hover:text-destructive">
                        excluir
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(group.items || []).map((item) => (
                      <span key={item.name} className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] text-foreground/70">
                        {item.name}
                        {item.price_cents > 0 ? ` · ${brl(item.price_cents)}` : ""}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <AddonGroupDialog
        open={addonOpen}
        group={editingGroup}
        organizationId={organizationId}
        establishmentId={establishmentId}
        onClose={() => setAddonOpen(false)}
        onSaved={refresh}
      />
    </div>
  );
}
