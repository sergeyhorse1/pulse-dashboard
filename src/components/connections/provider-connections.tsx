"use client";

import * as React from "react";
import Nango, { AuthError } from "@nangohq/frontend";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { ConnectionStatusBadge } from "@/components/connections/connection-status-badge";
import { connectProvider, disconnectProvider } from "@/lib/actions/connections";
import { isConnected, type ConnectionView } from "@/lib/connections";

type Props = {
  publicKey: string;
  connectUrl: string;
  connections: ConnectionView[];
};

export function ProviderConnections({
  publicKey,
  connectUrl,
  connections,
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Одна инстанция frontend-SDK. publicKey/host приходят пропсами из серверного
  // env (валидированного zod) — клиент не читает process.env напрямую.
  const nango = React.useMemo(
    () => new Nango({ publicKey, host: connectUrl }),
    [publicKey, connectUrl],
  );

  const runConnect = React.useCallback(
    async (view: ConnectionView) => {
      setError(null);
      setBusy(view.provider);
      try {
        // OAuth-попап Nango. connectionId детерминирован сервером — клиент не
        // может подставить чужой. По успеху фиксируем строку server action'ом.
        await nango.auth(view.provider, view.connectionId, {
          detectClosedAuthWindow: true,
        });
        const res = await connectProvider(view.provider);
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
    [nango, router],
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
