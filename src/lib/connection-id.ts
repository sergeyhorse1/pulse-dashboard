import type { Provider } from "@/lib/providers";

// Детерминированный Nango connectionId на пару (пользователь, провайдер).
// Всегда выводится СЕРВЕРОМ из session user.id — клиент его не задаёт,
// поэтому подделать connection на чужого юзера нельзя. Один и тот же
// (userId, provider) всегда даёт один id → повторный connect идемпотентен.
export function deriveConnectionId(userId: string, provider: Provider): string {
  return `${userId}:${provider}`;
}
