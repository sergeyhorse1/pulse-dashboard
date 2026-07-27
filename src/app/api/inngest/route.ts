import { serve } from "inngest/next";

import { inngest } from "@/lib/inngest";
import { functions } from "@/features/sync/functions";

// Здесь нет auth() намеренно: endpoint публичный, запросы аутентифицирует signing key внутри serve.
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions,
});
