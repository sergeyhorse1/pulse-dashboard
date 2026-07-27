"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PAGE_SIZE_OPTIONS } from "@/lib/search-params";

export function MetricsPagination({
  page,
  pageSize,
  totalCount,
  onPage,
  onPageSize,
  disabled,
}: {
  page: number;
  pageSize: number;
  totalCount: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  disabled?: boolean;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(page, pageCount);
  const from = totalCount === 0 ? 0 : (clampedPage - 1) * pageSize + 1;
  const to = Math.min(clampedPage * pageSize, totalCount);

  return (
    <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-muted-foreground text-sm tabular-nums" aria-live="polite">
        {totalCount === 0
          ? "No results"
          : `${from}–${to} of ${totalCount.toLocaleString("en-US")}`}
      </p>

      <div className="flex items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" size="sm" className="gap-1.5">
                {pageSize} / page
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            {PAGE_SIZE_OPTIONS.map((size) => (
              <DropdownMenuItem key={size} onClick={() => onPageSize(size)}>
                {size} / page
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <span className="text-sm tabular-nums">
          Page {clampedPage} of {pageCount}
        </span>

        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Previous page"
          disabled={disabled || clampedPage <= 1}
          onClick={() => onPage(clampedPage - 1)}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next page"
          disabled={disabled || clampedPage >= pageCount}
          onClick={() => onPage(clampedPage + 1)}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
      </div>
    </div>
  );
}
