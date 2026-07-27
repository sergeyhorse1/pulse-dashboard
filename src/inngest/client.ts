import { Inngest, eventType } from "inngest";
import { z } from "zod";

import { PROVIDERS } from "@/lib/providers";

const providerSchema = z.enum(PROVIDERS);

const syncTargetSchema = z.object({
  userId: z.string().min(1),
  provider: providerSchema,
});

export const syncRequested = eventType("pulse/sync.requested", {
  schema: syncTargetSchema,
});

export const connectionCreated = eventType("pulse/connection.created", {
  schema: syncTargetSchema,
});

// Ключей тут нет намеренно: eventKey и signingKey SDK сам берёт из INNGEST_EVENT_KEY/INNGEST_SIGNING_KEY.
export const inngest = new Inngest({ id: "pulse" });
