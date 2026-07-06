import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Геометрия совпадает с settings/page.tsx (две карточки-формы) — CLS≈0.
function FormCardSkeleton({ rows }: { rows: number }) {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-56 max-w-full" />
      </CardHeader>
      <CardContent className="space-y-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-8 w-full" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function SettingsLoading() {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <Skeleton className="h-8 w-28" />
      <Skeleton className="mt-2 mb-6 h-4 w-64 max-w-full" />

      <div className="space-y-6">
        <FormCardSkeleton rows={2} />
        <FormCardSkeleton rows={2} />
      </div>
    </div>
  );
}
