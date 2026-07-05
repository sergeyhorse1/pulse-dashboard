import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { getMetrics } from "@/lib/actions/metrics";
import { MetricsTable } from "@/components/metrics/metrics-table";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function MetricsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // Гейт на уровне страницы: middleware не покрывает server actions, но и сама
  // страница не полагается только на layout — сверяет сессию до рендера.
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  // Таблица server-driven: рендерим данные текущей страницы сразу на сервере
  // (LCP не ждёт клиентский fetch). Навигация по фильтрам/сортировке меняет URL →
  // этот Server Component перерисовывается с новой выборкой. Клиентский Tanstack
  // Query используется лениво только в drawer'е (детали sync_run по клику строки).
  const raw = await searchParams;
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string") flat[k] = v;
    else if (Array.isArray(v) && typeof v[0] === "string") flat[k] = v[0];
  }
  const initialData = await getMetrics(flat);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <header>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Metrics
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Every metric snapshot synced from your connected providers.
        </p>
      </header>

      <MetricsTable data={initialData} />
    </main>
  );
}
