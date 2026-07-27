import type { connectionStatusEnum } from "@/db/schema";
import type { Provider } from "@/lib/providers";

type DbStatus = (typeof connectionStatusEnum.enumValues)[number];

export type ConnectionStatus = "connected" | "disconnected" | "error" | "none";

export type ConnectionView = {
  provider: Provider;
  label: string;
  blurb: string;
  status: ConnectionStatus;
  lastSyncedAt: Date | null;
};

export function toConnectionStatus(
  dbStatus: DbStatus | undefined,
): ConnectionStatus {
  switch (dbStatus) {
    case "active":
      return "connected";
    case "disconnected":
      return "disconnected";
    case "error":
      return "error";
    default:
      return "none";
  }
}

export function isConnected(status: ConnectionStatus): boolean {
  return status === "connected";
}
