"use client";

import * as React from "react";
import Nango, { AuthError } from "@nangohq/frontend";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { ConnectionStatusBadge } from "@/components/connections/connection-status-badge";
import {
  connectProvider,
  disconnectProvider,
  startConnectSession,
} from "@/lib/actions/connections";
import { isConnected, type ConnectionView } from "@/lib/connections";

type Props = {
  connectUrl: string;
  connections: ConnectionView[];
};

export function ProviderConnections({ connectUrl, connections }: Props) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const runConnect = React.useCallback(
    async (view: ConnectionView) => {
      setError(null);
      setBusy(view.provider);
      try {
        // Session token минтит сервер (scope — session user); public key в этом
        // окружении Nango недоступен. Инстанс SDK на попытку — токен короткоживущий.
        const sess = await startConnectSession();
        if (!sess.ok) {
          setError(sess.error);
          return;
        }
        const nango = new Nango({
          connectSessionToken: sess.token,
          host: connectUrl,
        });
        // OAuth-попап Nango. connectionId задаёт САМ Nango (session-token флоу
        // запрещает клиентский id) и возвращает его в result. Передаём реальный id
        // в server action — тот сверит владельца перед записью.
        const result = await nango.auth(view.provider, {
          detectClosedAuthWindow: true,
        });
        const res = await connectProvider(view.provider, result.connectionId);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        router.refresh();
      } catch (err) {
        setError(
          err instanceof AuthError
            ? "Authorization was cancelled or failed. Try again."
            : "Something went wrong connecting. Try again.",
        );
      } finally {
        setBusy(null);
      }
    },
    [connectUrl, router],
  );

  const runDisconnect = React.useCallback(
    async (view: ConnectionView) => {
      setError(null);
      setBusy(view.provider);
      try {
        const res = await disconnectProvider(view.provider);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        router.refresh();
      } catch {
        setError("Something went wrong disconnecting. Try again.");
      } finally {
        setBusy(null);
      }
    },
    [router],
  );

  return (
    <div className="space-y-4">
      {error ? (
        <p
          role="alert"
          className="text-destructive-emphasis border-destructive/30 bg-destructive/5 rounded-lg border px-3 py-2 text-sm"
        >
          {error}
        </p>
      ) : null}

      <ul className="divide-border divide-y rounded-xl border">
        {connections.map((view) => {
          const connected = isConnected(view.status);
          const isBusy = busy === view.provider;
          return (
            <li
              key={view.provider}
              className="flex flex-wrap items-center gap-4 p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{view.label}</span>
                  <ConnectionStatusBadge status={view.status} />
                </div>
                <p className="text-muted-foreground mt-0.5 text-sm">
                  {view.blurb}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {connected ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      aria-busy={isBusy}
                      onClick={() => runConnect(view)}
                    >
                      Reconnect
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={isBusy}
                      aria-busy={isBusy}
                      onClick={() => runDisconnect(view)}
                    >
                      Disconnect
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    disabled={isBusy}
                    aria-busy={isBusy}
                    onClick={() => runConnect(view)}
                  >
                    {isBusy ? "Connecting…" : "Connect"}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
