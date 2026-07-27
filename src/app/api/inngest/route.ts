import { serve } from "inngest/next";

import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/functions";

// Здесь нет auth() намеренно: endpoint публичный, запросы аутентифицирует signing key внутри serve.
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions,
});
