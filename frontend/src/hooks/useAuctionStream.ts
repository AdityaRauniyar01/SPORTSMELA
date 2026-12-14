import { useCallback, useEffect, useRef, useState } from "react";
import { collection, doc, onSnapshot, query, updateDoc, where } from "firebase/firestore";
import { firestoreDb } from "../firebase";
import {
  buildSnapshotFromDocs,
  getAuctionSnapshotFs,
  markSoldFs,
  markUnsoldFs,
  type FsBidDoc,
  type FsLogDoc,
  type FsSessionDoc,
} from "../services/firebaseAuctionEngine";
import type { AuctionSnapshot, League, Player, Team } from "../types";

export function useAuctionStream(leagueId: number, enableClock = false) {
  const [snapshot, setSnapshot] = useState<AuctionSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const cacheRef = useRef<{
    league: League | null;
    session: FsSessionDoc | null;
    teams: Team[];
    players: Player[];
    bids: FsBidDoc[];
    logs: FsLogDoc[];
  }>({
    league: null,
    session: null,
    teams: [],
    players: [],
    bids: [],
    logs: [],
  });

  const emitSnapshot = useCallback(() => {
    const c = cacheRef.current;
    if (!c.league || !c.session) return;
    setSnapshot(buildSnapshotFromDocs(c.league, c.session, c.teams, c.players, c.bids, c.logs));
    setLoading(false);
    setError(null);
    setWsConnected(true);
  }, []);

  const reload = useCallback(async () => {
    try {
      const snap = await getAuctionSnapshotFs(leagueId);
      setSnapshot(snap);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load auction state");
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useEffect(() => {
    reload();

    const unsubs = [
      onSnapshot(
        doc(firestoreDb, "leagues", String(leagueId)),
        (docSnap) => {
          if (docSnap.exists()) {
            cacheRef.current.league = docSnap.data() as League;
            emitSnapshot();
          }
        },
        (err) => setError(err.message)
      ),
      onSnapshot(
        doc(firestoreDb, "auction_sessions", String(leagueId)),
        (docSnap) => {
          if (docSnap.exists()) {
            cacheRef.current.session = docSnap.data() as FsSessionDoc;
            emitSnapshot();
          }
        },
        (err) => setError(err.message)
      ),
      onSnapshot(
        query(collection(firestoreDb, "teams"), where("league_id", "==", leagueId)),
        (snap) => {
          cacheRef.current.teams = snap.docs.map((d) => d.data() as Team);
          emitSnapshot();
        }
      ),
      onSnapshot(
        query(collection(firestoreDb, "players"), where("league_id", "==", leagueId)),
        (snap) => {
          cacheRef.current.players = snap.docs.map((d) => d.data() as Player);
          emitSnapshot();
        }
      ),
      onSnapshot(
        query(collection(firestoreDb, "bids"), where("league_id", "==", leagueId)),
        (snap) => {
          cacheRef.current.bids = snap.docs.map((d) => d.data() as FsBidDoc);
          emitSnapshot();
        }
      ),
      onSnapshot(
        query(collection(firestoreDb, "auction_logs"), where("league_id", "==", leagueId)),
        (snap) => {
          cacheRef.current.logs = snap.docs.map((d) => d.data() as FsLogDoc);
          emitSnapshot();
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [leagueId, emitSnapshot, reload]);

  // Live countdown clock driven by the active Control Room
  useEffect(() => {
    if (!enableClock) return;
    const timer = window.setInterval(async () => {
      const ses = cacheRef.current.session;
      if (!ses || ses.status !== "live") return;
      const next = ses.countdown_remaining - 1;
      if (next <= 0) {
        try {
          if (ses.leading_team_id !== null) {
            await markSoldFs(leagueId);
          } else {
            await markUnsoldFs(leagueId, false);
          }
        } catch {
          // Handled safely via Firestore transactions
        }
      } else {
        updateDoc(doc(firestoreDb, "auction_sessions", String(leagueId)), {
          countdown_remaining: next,
        }).catch(() => {});
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enableClock, leagueId]);

  return { snapshot, setSnapshot, loading, error, wsConnected, reload };
}
