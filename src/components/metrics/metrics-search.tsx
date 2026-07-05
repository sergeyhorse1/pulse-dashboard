"use client";

import { useEffect, useState } from "react";
import { SearchIcon } from "lucide-react";

import { Input } from "@/components/ui/input";

// Поиск с debounce 300мс: печатаем локально, в URL пишем спустя паузу (иначе
// каждый символ = навигация + запрос). Внешнее значение (clear-filters,
// назад/вперёд) подхватываем сравнением с предыдущим пропом в рендере —
// санкционированный React-паттерн «подстройка стейта под проп» на state (не ref),
// без setState-in-effect.
export function MetricsSearch({
  value,
  onCommit,
}: {
  value: string;
  onCommit: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setText(value);
  }

  useEffect(() => {
    if (text === value) return;
    const id = setTimeout(() => onCommit(text), 300);
    return () => clearTimeout(id);
  }, [text, value, onCommit]);

  return (
    <div className="relative w-full sm:w-64">
      <SearchIcon
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
        aria-hidden
      />
      <Input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search provider, metric, currency…"
        aria-label="Search metrics"
        className="pl-8"
      />
    </div>
  );
}
