import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

// true после гидрации, false на сервере/первом рендере — через
// useSyncExternalStore, а не setState в эффекте (react-hooks v6 запрещает
// синхронный setState в теле эффекта). Нужен там, где значение доступно только
// на клиенте (напр. текущая тема next-themes) — иначе hydration mismatch.
export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
