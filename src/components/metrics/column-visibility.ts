"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { VisibilityState } from "@tanstack/react-table";

// ViewOptions (видимость колонок) живёт в localStorage, не в URL: это личная
// настройка представления, не шарящееся состояние выборки. Читаем через
// useSyncExternalStore (SSR-safe, без setState-in-effect — react-hooks v6).

const KEY = "pulse:metrics:column-visibility";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  // storage-событие ловит изменения из ДРУГИХ вкладок; свои — через listeners.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getServerSnapshot(): string {
  return "";
}

export function writeColumnVisibility(state: VisibilityState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // приватный режим / переполнение — молча игнорируем, дефолт «всё видно»
  }
  listeners.forEach((l) => l());
}

export function useColumnVisibility(): VisibilityState {
  const raw = useSyncExternalStore(subscribe, read, getServerSnapshot);
  return useMemo<VisibilityState>(() => {
    if (!raw) return {};
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as VisibilityState;
      }
    } catch {
      // битый localStorage → дефолт
    }
    return {};
  }, [raw]);
}
