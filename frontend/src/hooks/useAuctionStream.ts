import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, getAuctionWsUrl } from "../api/client";
import type { AuctionSnapshot } from "../types";

export function useAuctionStream(leagueId: number) {
  const [snapshot, setSnapshot] = useState<AuctionSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const reload = useCallback(async () => {
    try {
      const data = await apiFetch<AuctionSnapshot>(`/auction/${leagueId}/state`);
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load auction state");
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useEffect(() => {
    let active = true;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    reload();

    const connect = () => {
      if (!active) return;
      const ws = new WebSocket(getAuctionWsUrl(leagueId));
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        setWsConnected(true);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 20000);
      };

      ws.onmessage = (evt) => {
        if (!active || evt.data === "pong") return;
        try {
          const msg = JSON.parse(evt.data);
          if (msg && msg.data) {
            setSnapshot(msg.data as AuctionSnapshot);
            setLoading(false);
            setError(null);
          }
        } catch {
          // Ignore non-JSON heartbeat frames
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        if (pingTimer) window.clearInterval(pingTimer);
        reconnectTimer = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      active = false;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [leagueId, reload]);

  return { snapshot, setSnapshot, loading, error, wsConnected, reload };
}
