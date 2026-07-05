import { Inngest, eventType } from "inngest";
import { z } from "zod";

import { PROVIDERS } from "@/lib/providers";

// Провайдер как zod-энум из того же источника, что и БД-enum — событие не примет
// левый provider (валидация недоверенного payload на границе шины событий).
const providerSchema = z.enum(PROVIDERS);

const syncTargetSchema = z.object({
  userId: z.string().min(1),
  provider: providerSchema,
});

// Типизированные события (v4: eventType + StandardSchema; zod 4 реализует его).
// Одна функция = один event type. Имена в неймспейсе pulse/*.
export const syncRequested = eventType("pulse/sync.requested", {
  schema: syncTargetSchema,
});

export const connectionCreated = eventType("pulse/connection.created", {
  schema: syncTargetSchema,
});

// Клиент: id стабилен на весь срок жизни приложения. eventKey/signingKey
// подхватываются из INNGEST_EVENT_KEY/INNGEST_SIGNING_KEY самим SDK; dev-режим
// определяется inngest-cli автоматически — свои секреты в код не тащим.
export const inngest = new Inngest({ id: "pulse" });
