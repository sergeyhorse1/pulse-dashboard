"use client";

import * as React from "react";
import Nango, {
  type ConnectUI,
  type ConnectUIEvent,
} from "@nangohq/frontend";
import { formatDistanceToNow } from "date-fns";
import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { ConnectionStatusBadge } from "@/components/connections/connection-status-badge";
import {
  connectProvider,
  disconnectProvider,
  requestSync,
  startConnectSession,
} from "@/lib/actions/connections";
import { isConnected, type ConnectionView } from "@/lib/connections";

function lastSyncLabel(connected: boolean, lastSyncedAt: Date | null): string {
  if (!connected) return "";
  if (!lastSyncedAt) return "Waiting for first sync";
  return `Last synced ${formatDistanceToNow(lastSyncedAt, { addSuffix: true })}`;
}

type Props = {
  connectUrl: string;
  connections: ConnectionView[];
};

export function ProviderConnections({ connectUrl, connections }: Props) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [queued, setQueued] = React.useState<string | null>(null);

  const runConnect = React.useCallback(
    (view: ConnectionView) => {
      setError(null);
      setBusy(view.provider);

      // Connect UI — модалка-iframe, НЕ window.open. Открываем её СИНХРОННО в
      // обработчике клика (без await до открытия), иначе user-жест «протухает»
      // за время минта токена и попап-блокер режет окно на первом клике.
      const nango = new Nango();
      let ui: ConnectUI;

      const onEvent = (event: ConnectUIEvent) => {
        if (event.type === "connect") {
          // Nango присвоил реальный connectionId (session-token флоу) — сервер
          // сверит владельца перед записью.
          const { connectionId } = event.payload;
          void (async () => {
            let connected = false;
            try {
              const res = await connectProvider(view.provider, connectionId);
              if (!res.ok) {
                setError(res.error);
              } else {
                connected = true;
              }
            } catch {
              setError("Something went wrong connecting. Try again.");
            } finally {
              ui.close();
              setBusy(null);
            }
            // refresh ПОСЛЕ закрытия модалки: пока iframe-оверлей открыт, refetch
            // server-компонента не долетал до видимого дерева (список висел stale
            // до перезагрузки). Закрыли → refresh в transition → строка Connected
            // появляется сразу.
            if (connected) {
              React.startTransition(() => {
                router.refresh();
              });
            }
          })();
        } else if (event.type === "close") {
          setBusy(null);
        } else if (event.type === "error") {
          setError("Authorization was cancelled or failed. Try again.");
          setBusy(null);
        }
      };

      ui = nango.openConnectUI({
        // connectUrl = NEXT_PUBLIC_NANGO_CONNECT_URL = API-хост Nango → apiURL.
        // UI-iframe грузится с baseURL по умолчанию (connect.nango.dev).
        apiURL: connectUrl,
        detectClosedAuthWindow: true,
        onEvent,
      });

      // Токен минтим ПОСЛЕ открытия UI и скармливаем уже открытой модалке —
      // так между кликом и window.open нет await.
      void (async () => {
        const sess = await startConnectSession(view.provider);
        if (!sess.ok) {
          setError(sess.error);
          ui.close();
          setBusy(null);
          return;
        }
        ui.setSessionToken(sess.token);
      })();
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

  const runSync = React.useCallback(async (view: ConnectionView) => {
    setError(null);
    setQueued(null);
    setBusy(view.provider);
    try {
      // Кнопка эмитит sync.requested — та же воронка, что и cron (троттлинг/
      // concurrency/ретраи Inngest). Не отдельный force-путь.
      const res = await requestSync(view.provider);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setQueued(view.provider);
    } catch {
      setError("Something went wrong queueing the sync. Try again.");
    } finally {
      setBusy(null);
    }
  }, []);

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
                {connected ? (
                  <p className="text-muted-foreground mt-1 text-xs">
                    {queued === view.provider
                      ? "Sync queued — new data appears shortly."
                      : lastSyncLabel(connected, view.lastSyncedAt)}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                {connected ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      aria-busy={isBusy}
                      onClick={() => runSync(view)}
                    >
                      <RefreshCwIcon />
                      Sync now
                    </Button>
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
