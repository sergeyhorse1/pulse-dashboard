"use client";

import { useMemo } from "react";
import { Cell, Pie, PieChart } from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";
import type { ProviderSlice } from "@/lib/dashboard/charts";

export default function ProviderDonutChart({
  slices,
}: {
  slices: ProviderSlice[];
}) {
  const reduced = usePrefersReducedMotion();

  // Конфиг keyed по провайдеру → легенда/тултип берут человеко-читаемое имя.
  // Идентичность несёт подпись легенды, не только цвет (relief-правило: часть
  // категориальных оттенков <3:1 на белой карточке — validated).
  const config = useMemo<ChartConfig>(
    () =>
      Object.fromEntries(
        slices.map((s) => [s.provider, { label: s.label, color: s.fill }]),
      ),
    [slices],
  );

  return (
    <ChartContainer
      config={config}
      className="mx-auto aspect-square h-64 w-full"
    >
      <PieChart>
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent nameKey="provider" hideLabel />}
        />
        <Pie
          data={slices}
          dataKey="value"
          nameKey="provider"
          innerRadius={55}
          strokeWidth={2}
          stroke="var(--card)"
          isAnimationActive={!reduced}
          animationDuration={reduced ? 0 : 450}
          animationEasing="ease-out"
        >
          {slices.map((slice) => (
            <Cell key={slice.provider} fill={slice.fill} />
          ))}
        </Pie>
        <ChartLegend
          content={<ChartLegendContent nameKey="provider" />}
          verticalAlign="bottom"
        />
      </PieChart>
    </ChartContainer>
  );
}
