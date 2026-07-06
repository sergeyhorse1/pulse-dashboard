import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Metric } from "@/lib/sync/types";
import {
  formatKpiDelta,
  formatKpiValue,
  type Direction,
  type Kpi,
} from "@/lib/dashboard/kpi";

const METRIC_LABEL: Record<Metric, string> = {
  mrr: "MRR",
  revenue: "Revenue",
  net_revenue: "Net revenue",
  stars: "Stars",
  downloads: "Downloads",
  followers: "Followers",
};

// delta-цвет на card: emphasis-токены (контраст ≥4.5 обе темы, верифицирован
// вычислением — axe даёт incomplete на oklch). Направление несёт и цвет, и
// иконка, и знак — не только цвет (1.4.1).
const DIRECTION_CLASS: Record<Direction, string> = {
  up: "text-success-emphasis",
  down: "text-destructive-emphasis",
  flat: "text-muted-foreground",
};

const DIRECTION_ICON = {
  up: ArrowUpIcon,
  down: ArrowDownIcon,
  flat: MinusIcon,
} as const;

function KpiCard({ kpi }: { kpi: Kpi }) {
  const Icon = DIRECTION_ICON[kpi.direction];
  return (
    <Card>
      <CardHeader>
        <CardDescription className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {METRIC_LABEL[kpi.metric]}
        </CardDescription>
        <CardTitle className="text-3xl font-semibold tracking-tight tabular-nums md:text-4xl">
          {formatKpiValue(kpi)}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex items-center gap-1.5 text-sm">
        <span
          className={cn(
            "inline-flex items-center gap-0.5 font-medium tabular-nums",
            DIRECTION_CLASS[kpi.direction],
          )}
        >
          <Icon className="size-3.5" aria-hidden />
          {formatKpiDelta(kpi)}
        </span>
        <span className="text-muted-foreground">vs previous period</span>
      </CardContent>
    </Card>
  );
}

export function KpiCards({ kpis }: { kpis: Kpi[] }) {
  return (
    <section
      aria-label="Key metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {kpis.map((kpi) => (
        <KpiCard key={kpi.metric} kpi={kpi} />
      ))}
    </section>
  );
}
