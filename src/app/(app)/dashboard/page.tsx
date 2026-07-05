import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { parseDashboardParams } from "@/lib/search-params";
import { getDashboardData } from "@/lib/dashboard/queries";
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
  const data = await getDashboardData({
    userId: session.user.id,
    params,
    now: new Date(),
  });

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground text-sm">
            {data.period.from} — {data.period.to}
          </p>
        </div>
        <DashboardControls
          from={data.period.from}
          to={data.period.to}
          providers={[...params.providers]}
        />
      </header>

      <KpiCards kpis={data.kpis} />

      <DashboardCharts
        revenueSeries={data.revenueSeries}
        providerBreakdown={data.providerBreakdown}
      />
    </main>
  );
}
