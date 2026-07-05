import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { ConnectionStatus } from "@/lib/connections";

const STATUS_META: Record<ConnectionStatus, { label: string; dot: string }> = {
  connected: { label: "Connected", dot: "bg-success" },
  disconnected: { label: "Disconnected", dot: "bg-muted-foreground" },
  error: { label: "Needs attention", dot: "bg-destructive" },
  none: { label: "Not connected", dot: "bg-muted-foreground/50" },
};

// Смысл несёт ТЕКСТ (не только цвет) → WCAG 1.4.1. Дот — декоративный
// индикатор, aria-hidden; текст бейджа нейтральный (высокий контраст).
export function ConnectionStatusBadge({
  status,
}: {
  status: ConnectionStatus;
}) {
  const meta = STATUS_META[status];
  return (
    <Badge>
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", meta.dot)}
      />
      {meta.label}
    </Badge>
  );
}
