import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { connections as connectionsTable } from "@/db/schema";
import { auth } from "@/lib/auth";
import { deriveConnectionId } from "@/lib/connection-id";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { toConnectionStatus, type ConnectionView } from "@/lib/connections";
import { PROVIDERS, PROVIDER_META } from "@/lib/providers";
import { ProviderConnections } from "@/components/connections/provider-connections";

export default async function ConnectionsPage() {
  // middleware не покрывает server actions — страница сама зовёт auth().
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    redirect("/login");
  }

  const rows = await db
    .select({
      provider: connectionsTable.provider,
      status: connectionsTable.status,
      lastSyncedAt: connectionsTable.lastSyncedAt,
    })
    .from(connectionsTable)
    .where(eq(connectionsTable.userId, userId));

  const byProvider = new Map(rows.map((r) => [r.provider, r]));

  const views: ConnectionView[] = PROVIDERS.map((provider) => {
    const row = byProvider.get(provider);
    return {
      provider,
      label: PROVIDER_META[provider].label,
      blurb: PROVIDER_META[provider].blurb,
      connectionId: deriveConnectionId(userId, provider),
      status: toConnectionStatus(row?.status),
      lastSyncedAt: row?.lastSyncedAt ?? null,
    };
  });

  return (
    <div className="p-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        Connections
      </h1>
      <p className="text-muted-foreground mt-2 mb-6 text-sm">
        Connect your data providers to pull revenue, stars and downloads into
        Pulse.
      </p>
      <ProviderConnections
        publicKey={env.NEXT_PUBLIC_NANGO_PUBLIC_KEY}
        connectUrl={env.NEXT_PUBLIC_NANGO_CONNECT_URL}
        connections={views}
      />
    </div>
  );
}
