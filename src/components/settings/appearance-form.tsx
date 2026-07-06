"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useMounted } from "@/hooks/use-mounted";
import { cn } from "@/lib/utils";
import { updateAccent } from "@/lib/actions/settings";
import {
  ACCENTS,
  ACCENT_META,
  THEMES,
  THEME_META,
  type Accent,
} from "@/lib/settings/appearance";

type Props = {
  activeAccent: Accent;
};

export function AppearanceForm({ activeAccent }: Props) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const selectAccent = (accent: Accent) => {
    if (accent === activeAccent) return;
    setError(null);
    startTransition(async () => {
      const res = await updateAccent(accent);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label>Theme</Label>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((choice) => {
            // До гидрации активную тему не знаем (next-themes читает клиент) —
            // не подсвечиваем, иначе hydration mismatch.
            const active = mounted && theme === choice;
            return (
              <Button
                key={choice}
                type="button"
                variant={active ? "default" : "outline"}
                size="sm"
                aria-pressed={active}
                onClick={() => setTheme(choice)}
              >
                {THEME_META[choice]}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Accent</Label>
        <div
          role="group"
          aria-label="Accent color"
          className="flex flex-wrap gap-2"
        >
          {ACCENTS.map((accent) => {
            const active = accent === activeAccent;
            return (
              <button
                key={accent}
                type="button"
                aria-pressed={active}
                aria-label={ACCENT_META[accent].label}
                disabled={pending}
                onClick={() => selectAccent(accent)}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors motion-reduce:transition-none",
                  "focus-visible:border-ring focus-visible:ring-ring/50 outline-none focus-visible:ring-3",
                  "disabled:opacity-50",
                  active
                    ? "border-foreground/30 bg-muted"
                    : "border-border hover:bg-muted/60",
                )}
              >
                <span
                  aria-hidden
                  className="size-4 shrink-0 rounded-full ring-1 ring-foreground/15"
                  style={{ backgroundColor: ACCENT_META[accent].swatch }}
                />
                {ACCENT_META[accent].label}
                {active ? <CheckIcon className="size-3.5" /> : null}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="text-destructive-emphasis border-destructive/30 bg-destructive/5 rounded-lg border px-3 py-2 text-sm"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
