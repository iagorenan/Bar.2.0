import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Printer, Plus, Trash2, Wifi, Monitor, Usb, CheckCircle2, AlertCircle } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { ErrorState, LoadingState } from "@/components/common/QueryFeedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useWorkspace } from "@/lib/workspace";
import { listPrinters, createPrinter, updatePrinter, deletePrinter, testPrinter } from "@/lib/server/printers";

const sectorLabels = { kitchen: "Cozinha", bar: "Bar", cashier: "Caixa", receipt: "Comprovantes", general: "Geral" };
const connectionLabels = { network: "Rede (IP)", usb: "USB", browser: "Navegador" };

export const Route = createFileRoute("/_authed/app/settings_/printers")({
  component: PrintersPage,
  head: () => ({ meta: [{ title: "Impressoras · MesaOS" }] }),
});

function PrintersPage() {
  const { establishment } = useWorkspace();
  const establishmentId = establishment?.id;
  const queryClient = useQueryClient();
  const list = useServerFn(listPrinters);
  const create = useServerFn(createPrinter);
  const update = useServerFn(updatePrinter);
  const remove = useServerFn(deletePrinter);
  const test = useServerFn(testPrinter);

  const printersQuery = useQuery({
    queryKey: ["printers", establishmentId],
    enabled: Boolean(establishmentId),
    queryFn: () => list({ data: {} }),
  });
  const printers = printersQuery.data || [];

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", sector: "general", connection_type: "browser", ip_address: "", port: 9100, paper_width: "80", active: true, auto_print: false, categories: [] });

  const save = useMutation({
    mutationFn: () => create({ data: { ...form, port: Number(form.port) || 9100 } }),
    onSuccess: () => {
      toast.success("Impressora cadastrada.");
      setCreating(false);
      setForm({ name: "", sector: "general", connection_type: "browser", ip_address: "", port: 9100, paper_width: "80", active: true, auto_print: false, categories: [] });
      queryClient.invalidateQueries({ queryKey: ["printers"] });
    },
    onError: (error) => toast.error(error?.message || "Não foi possível cadastrar a impressora."),
  });

  const runTest = useMutation({
    mutationFn: (printerId) => test({ data: { printerId } }),
    onSuccess: (result) => toast.success(result?.result || "Teste concluído."),
    onError: (error) => toast.error(error?.message || "Falha no teste de impressão."),
  });

  const togglePrinter = useMutation({
    mutationFn: ({ printerId, active }) => update({ data: { printerId, active } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["printers"] }),
    onError: (error) => toast.error(error?.message || "Não foi possível atualizar a impressora."),
  });

  const removePrinter = useMutation({
    mutationFn: (printerId) => remove({ data: { printerId } }),
    onSuccess: () => {
      toast.success("Impressora removida.");
      queryClient.invalidateQueries({ queryKey: ["printers"] });
    },
    onError: (error) => toast.error(error?.message || "Não foi possível remover a impressora."),
  });

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Configurações"
        title="Impressoras"
        description="Cadastre impressoras por setor, defina a largura do papel e prepare o ambiente para impressão térmica ou pelo navegador."
        action={
          <Button className="h-11 rounded-xl px-5 shadow-sm shadow-primary/20" onClick={() => setCreating((value) => !value)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Nova impressora
          </Button>
        }
      />

      {printersQuery.isError && <ErrorState title="Não foi possível carregar as impressoras." message={printersQuery.error?.message} onRetry={printersQuery.refetch} />}
      {printersQuery.isPending && <LoadingState label="Carregando impressoras…" />}

      {creating && (
        <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="printer-name">Nome</Label>
              <Input id="printer-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Cozinha principal" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="printer-sector">Setor</Label>
              <Select value={form.sector} onValueChange={(value) => setForm({ ...form, sector: value })}>
                <SelectTrigger id="printer-sector"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(sectorLabels).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="printer-connection">Conexão</Label>
              <Select value={form.connection_type} onValueChange={(value) => setForm({ ...form, connection_type: value })}>
                <SelectTrigger id="printer-connection"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(connectionLabels).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="printer-width">Largura do papel</Label>
              <Select value={form.paper_width} onValueChange={(value) => setForm({ ...form, paper_width: value })}>
                <SelectTrigger id="printer-width"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="58">58 mm</SelectItem>
                  <SelectItem value="80">80 mm</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.connection_type === "network" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="printer-ip">Endereço IP</Label>
                  <Input id="printer-ip" value={form.ip_address} onChange={(event) => setForm({ ...form, ip_address: event.target.value })} placeholder="192.168.1.100" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="printer-port">Porta</Label>
                  <Input id="printer-port" type="number" value={form.port} onChange={(event) => setForm({ ...form, port: event.target.value })} />
                </div>
              </>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-sm"><Switch checked={form.active} onCheckedChange={(value) => setForm({ ...form, active: value })} />Ativa</label>
            <label className="flex items-center gap-2 text-sm"><Switch checked={form.auto_print} onCheckedChange={(value) => setForm({ ...form, auto_print: value })} />Impressão automática</label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreating(false)}>Cancelar</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !form.name || (form.connection_type === "network" && !form.ip_address)}>Salvar impressora</Button>
          </div>
        </section>
      )}

      {!printersQuery.isPending && !printersQuery.isError && <section className="grid gap-3">
        {printers.map((printer) => (
          <article key={printer.id} className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Printer className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="font-display text-lg font-semibold">{printer.name}</h2>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${printer.active ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}`}>{printer.active ? "Ativa" : "Inativa"}</span>
                </div>
                <p className="text-sm text-muted-foreground">{sectorLabels[printer.sector] || printer.sector} · {connectionLabels[printer.connection_type] || printer.connection_type} · {printer.paper_width} mm</p>
                {printer.connection_type === "network" && <p className="text-xs text-muted-foreground">{printer.ip_address}:{printer.port}</p>}
                {printer.last_test_result && <p className="text-xs text-muted-foreground">{printer.last_test_result}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => runTest.mutate(printer.id)} disabled={runTest.isPending}>Testar</Button>
                <Button variant="outline" size="sm" onClick={() => togglePrinter.mutate({ printerId: printer.id, active: !printer.active })}> {printer.active ? "Desativar" : "Ativar"}</Button>
                <Button variant="ghost" size="sm" className="text-destructive" onClick={() => { if (confirm(`Excluir a impressora ${printer.name}?`)) removePrinter.mutate(printer.id); }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
              </div>
            </div>
          </article>
        ))}
        {printers.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center text-sm text-muted-foreground">Nenhuma impressora cadastrada. A impressão será feita pelo navegador até uma impressora ser configurada.</div>}
      </section>}
    </div>
  );
}
