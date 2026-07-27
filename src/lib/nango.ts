import "server-only";

import { Nango } from "@nangohq/node";

import { env } from "@/lib/env";
import { providerConfigKey, type Provider } from "@/lib/providers";

function createNango(): Nango {
  // host держим тот же, что у frontend-SDK: иначе node и браузер целятся в разные инстансы Nango.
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

// allowed_integrations из одного элемента заставляет Connect UI пропустить экран выбора интеграции.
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

export async function deleteNangoConnection(
  provider: Provider,
  connectionId: string,
): Promise<void> {
  await nango.deleteConnection(providerConfigKey(provider), connectionId);
}
