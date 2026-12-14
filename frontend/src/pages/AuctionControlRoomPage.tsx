import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Eye, Radio, ShieldAlert } from "lucide-react";
import { apiFetch } from "../api/client";
import { AuctionControlPanel } from "../components/AuctionControlPanel";
import { BroadcastStage } from "../components/BroadcastStage";
import { useAuth } from "../context/AuthContext";
import { useAuctionStream } from "../hooks/useAuctionStream";
import type { AuctionSnapshot } from "../types";
import { playAuctionTone } from "../utils/sound";

export function AuctionControlRoomPage() {
  const { leagueId } = useParams();
  const id = Number(leagueId || 1);
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const stageRef = useRef<HTMLDivElement | null>(null);

  const { snapshot, setSnapshot, loading, error, wsConnected } = useAuctionStream(id, true);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const prevCountdownRef = useRef<number | null>(null);

  const isAuthorized =
    user && ["super_admin", "league_organiser", "auctioneer"].includes(user.role);

  const runAction = useCallback(
    async (path: string, method = "POST", body?: unknown, tone?: number) => {
      setBusy(true);
      setActionError(null);
      try {
        const updated = await apiFetch<AuctionSnapshot>(path, {
          method,
          body: body ? JSON.stringify(body) : undefined,
        });
        setSnapshot(updated);
        if (tone) playAuctionTone(soundEnabled, tone, 0.14);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Action failed");
      } finally {
        setBusy(false);
      }
    },
    [setSnapshot, soundEnabled]
  );

  // Subtle tick warning beep on final 3 seconds
  useEffect(() => {
    if (!snapshot || snapshot.session.status !== "live") return;
    const rem = snapshot.session.countdown_remaining;
    if (rem !== prevCountdownRef.current && rem > 0 && rem <= 3) {
      playAuctionTone(soundEnabled, 900, 0.08, 0.05);
    }
    prevCountdownRef.current = rem;
  }, [snapshot, soundEnabled]);

  const handleUploadPhoto = async (file: File) => {
    if (!snapshot?.current_player) return;
    setBusy(true);
    setActionError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      await apiFetch(`/players/${snapshot.current_player.id}/photo`, {
        method: "POST",
        body: form,
      });
      const updated = await apiFetch<AuctionSnapshot>(`/auction/${id}/state`);
      setSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setBusy(false);
    }
  };

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  // Keyboard shortcuts matching TBCCL reference: S, U, N, P, Z, 1-9
  useEffect(() => {
    if (!isAuthorized || !snapshot) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        runAction(`/auction/${id}/sold`, "POST", undefined, 180);
      } else if (k === "u") {
        e.preventDefault();
        runAction(`/auction/${id}/unsold`, "POST", undefined, 140);
      } else if (k === "n" && snapshot.session.status !== "not_started") {
        e.preventDefault();
        runAction(`/auction/${id}/next`, "POST");
      } else if (
        k === "p" &&
        (snapshot.session.status === "live" || snapshot.session.status === "paused")
      ) {
        e.preventDefault();
        runAction(`/auction/${id}/pause`, "POST");
      } else if (k === "z") {
        e.preventDefault();
        runAction(`/auction/${id}/undo`, "POST");
      } else if (/^[1-9]$/.test(k)) {
        const idx = Number(k) - 1;
        const team = snapshot.teams[idx];
        if (team && team.eligible) {
          e.preventDefault();
          runAction(`/auction/${id}/bid`, "POST", { team_id: team.id }, 660 + idx * 30);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [id, isAuthorized, runAction, snapshot]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-600">
        Loading Auctioneer Control Room...
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14">
        <div className="rounded-xl border border-[#D8DDE8] bg-white p-7 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#C93A40]" />
          <h1 className="font-display mt-3 text-3xl font-extrabold uppercase text-[#070F33]">
            Auctioneer Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            The Auctioneer Control Room is restricted to Super Admins, League Organisers, and
            assigned Auctioneers. Spectators can watch the public live stream instead.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              to={`/auctions/${id}/live`}
              className="border border-[#D8DDE8] px-4 py-2 text-xs font-bold text-slate-800"
            >
              Watch Public Broadcast
            </Link>
            <Link
              to="/login"
              className="bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
            >
              Sign In as Auctioneer
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-red-600">
        {error || "Could not load auction state."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] px-3 sm:px-6 py-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="bg-[#070F33] px-2.5 py-1 font-display text-xs font-bold uppercase tracking-[0.16em] text-[#F2B84B]">
            Auctioneer Control Room
          </span>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              wsConnected ? "text-emerald-700" : "text-amber-700"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {wsConnected ? "WebSocket Broadcast Live" : "Connecting..."}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={`/auctions/${id}/live`}
            target="_blank"
            className="inline-flex items-center gap-1.5 border border-[#D8DDE8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" />
            Open Spectator Screen
          </Link>
          <Link
            to={`/leagues/${id}/reports`}
            className="border border-[#D8DDE8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Auction Report
          </Link>
        </div>
      </div>

      {actionError && (
        <div className="flex items-center justify-between rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="ml-4 font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <BroadcastStage
        snapshot={snapshot}
        stageRef={stageRef}
        canPickIcons
        onAssignIcon={(teamId, playerId) =>
          runAction(`/auction/${id}/icon`, "POST", { team_id: teamId, player_id: playerId }, 520)
        }
        onReauction={() => runAction(`/auction/${id}/reauction`, "POST", undefined, 440)}
        onOpenReport={() => navigate(`/leagues/${id}/reports`)}
      />

      <AuctionControlPanel
        snapshot={snapshot}
        busy={busy}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          playAuctionTone(next, 520, 0.1);
        }}
        onFullscreen={toggleFullscreen}
        onStart={() => runAction(`/auction/${id}/start`, "POST", undefined, 440)}
        onPauseResume={() => runAction(`/auction/${id}/pause`, "POST")}
        onNext={() => runAction(`/auction/${id}/next`, "POST")}
        onPrevious={() => runAction(`/auction/${id}/previous`, "POST")}
        onSkip={() => runAction(`/auction/${id}/skip`, "POST")}
        onPlaceBid={(teamId) => {
          const idx = snapshot.teams.findIndex((t) => t.id === teamId);
          runAction(`/auction/${id}/bid`, "POST", { team_id: teamId }, 660 + Math.max(0, idx) * 30);
        }}
        onUndo={() => runAction(`/auction/${id}/undo`, "POST")}
        onSold={() => runAction(`/auction/${id}/sold`, "POST", undefined, 180)}
        onUnsold={() => runAction(`/auction/${id}/unsold`, "POST", undefined, 140)}
        onReauction={() => runAction(`/auction/${id}/reauction`, "POST", undefined, 440)}
        onAssignIcon={(teamId, playerId) =>
          runAction(`/auction/${id}/icon`, "POST", { team_id: teamId, player_id: playerId }, 520)
        }
        onToggleAccelerated={() =>
          runAction(`/auction/${id}/settings`, "PATCH", {
            accelerated_mode: !snapshot.session.accelerated_mode,
          })
        }
        onToggleAutoNext={() =>
          runAction(`/auction/${id}/settings`, "PATCH", {
            auto_next: !snapshot.session.auto_next,
          })
        }
        onSwitchIconMode={(mode) =>
          runAction(`/auction/${id}/settings`, "PATCH", { icon_selection_mode: mode })
        }
        onUploadCurrentPhoto={handleUploadPhoto}
        onResetDemo={() => runAction(`/auction/${id}/reset`, "POST")}
      />
    </div>
  );
}
