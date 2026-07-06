"use client";

import dynamic from "next/dynamic";

// Тостер не нужен для первого paint (тосты — реакция на действия юзера), грузим
// его ленивым чанком, чтобы sonner не сидел в initial-бандле каждой app-страницы.
const Toaster = dynamic(
  () => import("@/components/ui/sonner").then((m) => m.Toaster),
  { ssr: false },
);

export function ToasterMount() {
  return <Toaster />;
}
