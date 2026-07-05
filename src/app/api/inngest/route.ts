import { serve } from "inngest/next";

import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/functions";

// Публичный endpoint регистрации/исполнения Inngest-функций. Аутентификация —
// Inngest signing key (проверяется SDK внутри serve по INNGEST_SIGNING_KEY), НЕ
// user-session. Своей auth()/мутаций мимо этого пути тут нет: единственная
// «запись» — синк через ту же idempotent-воронку, инициируемый только событиями.
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions,
});
