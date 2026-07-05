import "server-only";

import { Nango } from "@nangohq/node";

import { env } from "@/lib/env";
import { providerConfigKey, type Provider } from "@/lib/providers";

// Синглтон server-клиента Nango (паттерн как db.ts): hot-reload в dev не плодит
// инстансы. Секретный ключ — только на сервере (server-only), в клиент не уходит.
function createNango(): Nango {
  // host тот же, что у frontend-SDK — иначе node (proxy/deleteConnection) и
  // браузер целятся в разные инстансы Nango при self-host/регионе.
  return new Nango({
    secretKey: env.NANGO_SECRET_KEY,
    host: env.NEXT_PUBLIC_NANGO_CONNECT_URL,
  });
}

const globalForNango = globalThis as unknown as {
  nango: Nango | undefined;
};

export const nango = globalForNango.nango ?? createNango();

if (process.env.NODE_ENV !== "production") {
  globalForNango.nango = nango;
}

type ProxyRequest = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  endpoint: string;
  params?: Record<string, string | number>;
  data?: unknown;
};

// Единственный способ дотянуться до данных провайдера с сервера — Nango proxy.
// Raw access/refresh-токены НЕ достаём (никаких getConnection-за-кредами): Nango
// подставляет их сам на своей стороне. Возвращаем только тело ответа провайдера.
export async function nangoProxy<T = unknown>(
  provider: Provider,
  connectionId: string,
  request: ProxyRequest,
): Promise<T> {
  const res = await nango.proxy<T>({
    providerConfigKey: providerConfigKey(provider),
    connectionId,
    method: request.method ?? "GET",
    endpoint: request.endpoint,
    params: request.params,
    data: request.data,
  });
  return res.data;
}

// Connect session token для frontend-SDK. В этом окружении Nango legacy
// public-key флоу недоступен — connect идёт через короткоживущий session-токен,
// минтится сервером по end_user.id = userId (клиент секретный ключ не видит).
// allowed_integrations скоупит сессию на ОДНУ интеграцию → Connect UI пропускает
// экран «Select Integration» и открывает нужный провайдер сразу (иначе всплывают
// лишние дефолтные интеграции окружения).
export async function createNangoSession(
  userId: string,
  provider: Provider,
): Promise<string> {
  const res = await nango.createConnectSession({
    end_user: { id: userId },
    allowed_integrations: [providerConfigKey(provider)],
  });
  return res.data.token;
}

// Ownership-verify для connect. В session-token флоу Nango присваивает
// connectionId сам и возвращает его КЛИЕНТУ, поэтому в server action id приходит
// от недоверенной стороны. Перед записью сверяем, что connection принадлежит
// текущему юзеру: end_user.id мы задали = userId при минте session, он обязан
// вернуться тем же. Ответ getConnection несёт и credentials — их НЕ читаем и НЕ
// логируем, берём только end_user.id (raw-токены Nango не покидают).
export async function getNangoConnectionOwner(
  provider: Provider,
  connectionId: string,
): Promise<string | null> {
  const conn = await nango.getConnection(
    providerConfigKey(provider),
    connectionId,
  );
  return conn.end_user?.id ?? null;
}

// Удаление connection на стороне Nango (best-effort при disconnect).
export async function deleteNangoConnection(
  provider: Provider,
  connectionId: string,
): Promise<void> {
  await nango.deleteConnection(providerConfigKey(provider), connectionId);
}
