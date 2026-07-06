import { PROVIDERS } from "@/lib/providers";
import { Skeleton } from "@/components/ui/skeleton";

// Геометрия повторяет connections/page.tsx + ProviderConnections (список из
// одной строки на провайдера) — без layout shift на подмене.
export default function ConnectionsLoading() {
  return (
    <div className="p-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-2 mb-6 h-4 w-96 max-w-full" />

      <ul className="divide-border divide-y rounded-xl border">
        {PROVIDERS.map((provider) => (
          <li
            key={provider}
            className="flex flex-wrap items-center gap-4 p-4"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
            <Skeleton className="h-7 w-24" />
          </li>
        ))}
      </ul>
    </div>
  );
}
