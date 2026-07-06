import { count, eq } from "drizzle-orm";
import { PlugZapIcon } from "lucide-react";
import { redirect } from "next/navigation";

import { connections as connectionsTable } from "@/db/schema";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseDashboardParams } from "@/lib/search-params";
import { getDashboardData } from "@/lib/dashboard/queries";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { DashboardControls } from "@/components/dashboard/dashboard-controls";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // Гейт на уровне страницы: не полагаемся только на middleware/layout.
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const params = parseDashboardParams(await searchParams);
  // Считаем connection'ы параллельно с данными — не добавляем round-trip к TTFB.
  const [data, connRows] = await Promise.all([
    getDashboardData({ userId: session.user.id, params, now: new Date() }),
    db
      .select({ n: count() })
      .from(connectionsTable)
      .where(eq(connectionsTable.userId, session.user.id)),
  ]);
  const hasConnections = (connRows[0]?.n ?? 0) > 0;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Dashboard
          </h1>
          {hasConnections ? (
            <p className="text-muted-foreground text-sm">
              {data.period.from} — {data.period.to}
            </p>
          ) : null}
        </div>
        {hasConnections ? (
          <DashboardControls
            from={data.period.from}
            to={data.period.to}
            providers={[...params.providers]}
          />
        ) : null}
      </header>

      {hasConnections ? (
        <>
          <KpiCards kpis={data.kpis} />
          <DashboardCharts
            revenueSeries={data.revenueSeries}
            providerBreakdown={data.providerBreakdown}
          />
        </>
      ) : (
        <Card>
          <EmptyState
            icon={PlugZapIcon}
            title="No connected providers yet"
            description="Connect Stripe, GitHub or npm to start pulling your revenue, stars and downloads into Pulse."
            action={{ label: "Connect a provider", href: "/connections" }}
          />
        </Card>
      )}
    </main>
  );
}
