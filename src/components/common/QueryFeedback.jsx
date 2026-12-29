import { AlertCircle, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LoadingState({ label = "Carregando…" }) {
  return (
    <div role="status" className="flex min-h-28 items-center justify-center gap-2 rounded-xl border border-border/70 bg-card/60 px-4 py-8 text-sm text-muted-foreground">
      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ title = "Não foi possível carregar os dados.", message, onRetry }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
        <div><p className="text-sm font-medium">{title}</p>{message && <p className="mt-1 max-w-2xl break-words text-xs text-muted-foreground">{message}</p>}</div>
      </div>
      {onRetry && <Button type="button" variant="outline" size="sm" onClick={() => onRetry()}>Tentar novamente</Button>}
    </div>
  );
}

export function EmptyState({ title = "Nenhum registro encontrado.", description, action }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
