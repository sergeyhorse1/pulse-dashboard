import type * as React from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

type EmptyStateAction = { label: string; href: string };

// Информативное пустое состояние: иконка + заголовок + пояснение + опц. CTA.
// Иконка декоративна (aria-hidden) — смысл несёт текст.
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  children,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className,
      )}
    >
      {Icon ? (
        <div
          aria-hidden
          className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-full"
        >
          <Icon className="size-5" />
        </div>
      ) : null}
      <div className="space-y-1">
        <p className="text-foreground text-sm font-medium">{title}</p>
        {description ? (
          <p className="text-muted-foreground mx-auto max-w-sm text-sm text-pretty">
            {description}
          </p>
        ) : null}
      </div>
      {action ? (
        <Link
          href={action.href}
          className={cn(buttonVariants({ size: "sm" }), "mt-1")}
        >
          {action.label}
        </Link>
      ) : null}
      {children ? <div className="mt-1">{children}</div> : null}
    </div>
  );
}
