import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import asc, desc, select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models import AuctionLog, AuctionSession, Bid, League, Player, Team
from app.services.ws_manager import ws_manager


class AuctionEngine:
    """Concurrency-safe rule engine and state broadcaster for live league auctions."""

    def __init__(self) -> None:
        self._locks: dict[int, asyncio.Lock] = defaultdict(asyncio.Lock)
        self._ticker_task: asyncio.Task | None = None
        self._auto_next_tasks: dict[int, asyncio.Task] = {}

    def get_lock(self, league_id: int) -> asyncio.Lock:
        return self._locks[league_id]

    @staticmethod
    def _ensure_session(db: Session, league: League) -> AuctionSession:
        session = db.scalar(select(AuctionSession).where(AuctionSession.league_id == league.id))
        if session:
            return session
        pool_ids = [
            p.id
            for p in db.scalars(
                select(Player)
                .where(
                    Player.league_id == league.id,
                    Player.registration_status == "approved",
                    Player.auction_status == "pool",
                )
                .order_by(asc(Player.player_number), asc(Player.id))
            ).all()
        ]
        session = AuctionSession(
            league_id=league.id,
            status="not_started" if league.status != "completed" else "completed",
            current_round=1,
            queue_json=json.dumps(pool_ids),
            queue_index=0,
            current_player_id=pool_ids[0] if pool_ids else None,
            current_bid=league.base_price,
            leading_team_id=None,
            countdown_remaining=league.countdown_seconds,
            accelerated_mode=False,
            auto_next=True,
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        return session

    @staticmethod
    def get_increment(league: League, current_bid: int) -> int:
        for tier in league.bid_increments:
            up_to = tier.get("up_to")
            if up_to is None or current_bid < int(up_to):
                return int(tier.get("increment", 500))
        return 2000

    @staticmethod
    def icon_reserve(league: League, team: Team) -> int:
        if not league.reserve_icon_purse:
            return 0
        remaining_slots = max(0, league.icon_players_per_team - team.icon_count)
        return remaining_slots * league.min_icon_price

    @classmethod
    def max_bid_allowed(cls, league: League, team: Team) -> int:
        return max(0, team.remaining_purse - cls.icon_reserve(league, team))

    @classmethod
    def get_next_bid(cls, league: League, session: AuctionSession, player: Player | None) -> int:
        base = player.base_price if player else league.base_price
        if session.leading_team_id is None:
            return base
        return session.current_bid + cls.get_increment(league, session.current_bid)

    @staticmethod
    def _team_squad_counts(db: Session, league_id: int) -> dict[int, int]:
        players = db.scalars(
            select(Player).where(
                Player.league_id == league_id,
                Player.auction_status.in_(["sold", "icon"]),
                Player.team_id.is_not(None),
            )
        ).all()
        counts: dict[int, int] = defaultdict(int)
        for p in players:
            if p.team_id is not None:
                counts[p.team_id] += 1
        return counts

    @classmethod
    def build_snapshot(cls, db: Session, league_id: int) -> dict:
        league = db.get(League, league_id)
        if not league:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="League not found.")
        session = cls._ensure_session(db, league)

        teams = db.scalars(
            select(Team).where(Team.league_id == league_id).order_by(asc(Team.paddle_number), asc(Team.id))
        ).all()
        players = db.scalars(
            select(Player)
            .where(Player.league_id == league_id)
            .order_by(asc(Player.player_number), asc(Player.id))
        ).all()
        player_map = {p.id: p for p in players}
        team_map = {t.id: t for t in teams}

        queue_ids: list[int] = []
        try:
            queue_ids = json.loads(session.queue_json)
        except (TypeError, ValueError):
            queue_ids = []

        current_player = player_map.get(session.current_player_id) if session.current_player_id else None
        next_bid = cls.get_next_bid(league, session, current_player)
        squad_counts = cls._team_squad_counts(db, league_id)

        team_rows = []
        highest_cap = 0
        for team in teams:
            sq_count = squad_counts.get(team.id, 0)
            rsv = cls.icon_reserve(league, team)
            mxb = cls.max_bid_allowed(league, team)
            highest_cap = max(highest_cap, mxb)
            eligible = (
                session.status == "live"
                and current_player is not None
                and team.id != session.leading_team_id
                and sq_count < team.max_squad_size
                and next_bid <= mxb
            )
            squad_players = [
                {
                    "id": p.id,
                    "player_number": p.player_number,
                    "full_name": p.full_name,
                    "photo_url": p.photo_url,
                    "playing_role": p.playing_role,
                    "auction_status": p.auction_status,
                    "sold_price": p.sold_price,
                }
                for p in players
                if p.team_id == team.id and p.auction_status in ("sold", "icon")
            ]
            team_rows.append(
                {
                    "id": team.id,
                    "name": team.name,
                    "short_code": team.short_code,
                    "color": team.color,
                    "logo_url": team.logo_url,
                    "owner_name": team.owner_name,
                    "paddle_number": team.paddle_number,
                    "initial_purse": team.initial_purse,
                    "remaining_purse": team.remaining_purse,
                    "max_squad_size": team.max_squad_size,
                    "squad_count": sq_count,
                    "icon_count": team.icon_count,
                    "icon_reserve_held": rsv,
                    "max_bid_allowed": mxb,
                    "eligible": eligible,
                    "is_leading": team.id == session.leading_team_id and session.status == "live",
                    "squad": squad_players,
                }
            )

        # Bid ladder for current player & current round
        bid_ladder = []
        if current_player:
            bids = db.scalars(
                select(Bid)
                .where(
                    Bid.league_id == league_id,
                    Bid.player_id == current_player.id,
                    Bid.round_number == session.current_round,
                    Bid.is_undone.is_(False),
                )
                .order_by(desc(Bid.id))
                .limit(6)
            ).all()
            for b in bids:
                tm = team_map.get(b.team_id)
                if tm:
                    bid_ladder.append(
                        {
                            "id": b.id,
                            "team_id": tm.id,
                            "team_name": tm.name,
                            "team_short_code": tm.short_code,
                            "team_color": tm.color,
                            "amount": b.amount,
                            "created_at": b.created_at.isoformat(),
                        }
                    )

        logs = db.scalars(
            select(AuctionLog)
            .where(AuctionLog.league_id == league_id)
            .order_by(desc(AuctionLog.id))
            .limit(25)
        ).all()

        last_event = None
        if session.last_event_json:
            try:
                last_event = json.loads(session.last_event_json)
            except (TypeError, ValueError):
                last_event = None

        pool_remaining = sum(1 for p in players if p.auction_status == "pool" and p.registration_status == "approved")
        unsold_count = sum(1 for p in players if p.auction_status == "unsold")
        sold_players = [p for p in players if p.auction_status in ("sold", "icon")]
        total_spent = sum(p.sold_price for p in sold_players)

        leading_team = team_map.get(session.leading_team_id) if session.leading_team_id else None

        return {
            "league": {
                "id": league.id,
                "name": league.name,
                "short_code": league.short_code,
                "season": league.season,
                "logo_url": league.logo_url,
                "location": league.location,
                "status": league.status,
                "team_purse": league.team_purse,
                "base_price": league.base_price,
                "max_squad_size": league.max_squad_size,
                "min_squad_size": league.min_squad_size,
                "icon_players_per_team": league.icon_players_per_team,
                "min_icon_price": league.min_icon_price,
                "reserve_icon_purse": league.reserve_icon_purse,
                "icon_selection_mode": league.icon_selection_mode,
                "countdown_seconds": league.countdown_seconds,
                "accelerated_countdown_seconds": league.accelerated_countdown_seconds,
                "bid_increments": league.bid_increments,
            },
            "session": {
                "status": session.status,
                "current_round": session.current_round,
                "queue": queue_ids,
                "queue_index": session.queue_index,
                "queue_length": len(queue_ids),
                "current_player_id": session.current_player_id,
                "current_bid": session.current_bid,
                "next_bid": next_bid,
                "leading_team": (
                    {
                        "id": leading_team.id,
                        "name": leading_team.name,
                        "short_code": leading_team.short_code,
                        "color": leading_team.color,
                        "paddle_number": leading_team.paddle_number,
                        "remaining_purse": leading_team.remaining_purse,
                    }
                    if leading_team
                    else None
                ),
                "countdown_remaining": session.countdown_remaining,
                "countdown_total": (
                    league.accelerated_countdown_seconds
                    if session.accelerated_mode
                    else league.countdown_seconds
                ),
                "accelerated_mode": session.accelerated_mode,
                "auto_next": session.auto_next,
                "highest_bid_amount": session.highest_bid_amount,
                "highest_cap": highest_cap,
                "pool_remaining": pool_remaining,
                "unsold_count": unsold_count,
                "sold_count": len(sold_players),
                "total_spent": total_spent,
                "last_event": last_event,
            },
            "current_player": (
                {
                    "id": current_player.id,
                    "player_number": current_player.player_number,
                    "full_name": current_player.full_name,
                    "photo_url": current_player.photo_url,
                    "age": current_player.age,
                    "city": current_player.city,
                    "batting_style": current_player.batting_style,
                    "bowling_style": current_player.bowling_style,
                    "playing_role": current_player.playing_role,
                    "specialties": current_player.specialties,
                    "previous_teams": current_player.previous_teams,
                    "experience": current_player.experience,
                    "category": current_player.category,
                    "base_price": current_player.base_price,
                    "matches_played": current_player.matches_played,
                    "total_runs": current_player.total_runs,
                    "total_wickets": current_player.total_wickets,
                    "fielding_dismissals": current_player.fielding_dismissals,
                    "highest_score": current_player.highest_score,
                    "best_bowling": current_player.best_bowling,
                    "major_tournaments_won": current_player.major_tournaments_won,
                    "auction_status": current_player.auction_status,
                }
                if current_player
                else None
            ),
            "teams": team_rows,
            "bid_ladder": bid_ladder,
            "order_of_play": [
                {
                    "id": p.id,
                    "player_number": p.player_number,
                    "full_name": p.full_name,
                    "playing_role": p.playing_role,
                    "specialties": p.specialties,
                    "matches_played": p.matches_played,
                    "total_runs": p.total_runs,
                    "total_wickets": p.total_wickets,
                    "base_price": p.base_price,
                    "auction_status": p.auction_status,
                    "sold_price": p.sold_price,
                    "team_short_code": team_map[p.team_id].short_code if p.team_id in team_map else None,
                    "team_color": team_map[p.team_id].color if p.team_id in team_map else None,
                    "is_current": p.id == session.current_player_id and session.status in ("live", "paused"),
                }
                for p in players
                if p.registration_status == "approved"
            ],
            "logs": [
                {
                    "id": l.id,
                    "event_type": l.event_type,
                    "message": l.message,
                    "created_at": l.created_at.isoformat(),
                }
                for l in logs
            ],
            "top_buys": [
                {
                    "id": p.id,
                    "full_name": p.full_name,
                    "sold_price": p.sold_price,
                    "auction_status": p.auction_status,
                    "team_name": team_map[p.team_id].name if p.team_id in team_map else "",
                    "team_short_code": team_map[p.team_id].short_code if p.team_id in team_map else "",
                    "team_color": team_map[p.team_id].color if p.team_id in team_map else "#f2b84b",
                }
                for p in sorted(sold_players, key=lambda x: x.sold_price, reverse=True)[:5]
            ],
        }

    @staticmethod
    def _log(db: Session, league_id: int, event_type: str, message: str, payload: dict | None = None) -> None:
        db.add(
            AuctionLog(
                league_id=league_id,
                event_type=event_type,
                message=message,
                payload_json=json.dumps(payload) if payload else None,
            )
        )

    @classmethod
    def _load_player(cls, db: Session, league: League, session: AuctionSession, player_id: int) -> None:
        player = db.get(Player, player_id)
        if not player:
            raise HTTPException(status_code=404, detail="Player in queue not found.")
        session.current_player_id = player.id
        session.current_bid = player.base_price or league.base_price
        session.leading_team_id = None
        session.countdown_remaining = (
            league.accelerated_countdown_seconds if session.accelerated_mode else league.countdown_seconds
        )
        session.status = "live"
        session.last_event_json = None

    async def _broadcast_state(self, db: Session, league_id: int, event_name: str = "state") -> dict:
        snapshot = self.build_snapshot(db, league_id)
        await ws_manager.broadcast(league_id, {"type": event_name, "data": snapshot})
        return snapshot

    def _cancel_auto_next(self, league_id: int) -> None:
        task = self._auto_next_tasks.pop(league_id, None)
        if task and not task.done():
            task.cancel()

    def _schedule_auto_next(self, league_id: int, round_num: int, queue_idx: int) -> None:
        self._cancel_auto_next(league_id)

        async def _delayed():
            try:
                await asyncio.sleep(3.4)
                async with self.get_lock(league_id):
                    with SessionLocal() as db:
                        league = db.get(League, league_id)
                        session = db.scalar(select(AuctionSession).where(AuctionSession.league_id == league_id))
                        if (
                            not league
                            or not session
                            or not session.auto_next
                            or session.status != "between_players"
                            or session.current_round != round_num
                            or session.queue_index != queue_idx
                        ):
                            return
                        await self._advance_locked(db, league, session)
                        await self._broadcast_state(db, league_id, "next_player")
            except asyncio.CancelledError:
                return

        self._auto_next_tasks[league_id] = asyncio.create_task(_delayed())

    async def start_auction(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            teams = db.scalars(select(Team).where(Team.league_id == league_id)).all()
            if len(teams) < 2:
                raise HTTPException(status_code=400, detail="Register at least 2 teams before starting the auction.")
            pool_players = db.scalars(
                select(Player)
                .where(
                    Player.league_id == league_id,
                    Player.registration_status == "approved",
                    Player.auction_status == "pool",
                )
                .order_by(asc(Player.player_number), asc(Player.id))
            ).all()
            if not pool_players:
                raise HTTPException(status_code=400, detail="No approved players available in the pool.")

            session = self._ensure_session(db, league)
            queue_ids = [p.id for p in pool_players]
            session.queue_json = json.dumps(queue_ids)
            session.queue_index = 0
            session.current_round = max(1, session.current_round)
            league.status = "live"
            self._load_player(db, league, session, queue_ids[0])
            self._log(db, league_id, "START", f"{league.name} {league.season} auction started (Round {session.current_round}).")
            db.commit()
            return await self._broadcast_state(db, league_id, "start")

    async def pause_or_resume(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if session.status == "live":
                session.status = "paused"
                self._log(db, league_id, "PAUSE", "Auction paused by auctioneer.")
            elif session.status == "paused":
                session.status = "live"
                self._log(db, league_id, "RESUME", "Auction resumed by auctioneer.")
            else:
                raise HTTPException(status_code=400, detail="Auction is not currently active.")
            db.commit()
            return await self._broadcast_state(db, league_id, "pause_resume")

    async def place_bid(self, db: Session, league_id: int, team_id: int, user_id: int | None) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if session.status != "live" or not session.current_player_id:
                raise HTTPException(status_code=400, detail="Bidding is not currently open.")

            team = db.get(Team, team_id)
            if not team or team.league_id != league_id:
                raise HTTPException(status_code=404, detail="Team not found in this league.")
            player = db.get(Player, session.current_player_id)
            if not player:
                raise HTTPException(status_code=404, detail="Current player not found.")

            if team.id == session.leading_team_id:
                raise HTTPException(status_code=400, detail=f"{team.name} already holds the leading bid.")

            squad_counts = self._team_squad_counts(db, league_id)
            if squad_counts.get(team.id, 0) >= team.max_squad_size:
                raise HTTPException(status_code=400, detail=f"{team.name} squad is already full.")

            next_bid = self.get_next_bid(league, session, player)
            mxb = self.max_bid_allowed(league, team)
            if next_bid > mxb:
                raise HTTPException(
                    status_code=400,
                    detail=f"Bid exceeds {team.name} max allowed cap (Rs {mxb:,}).",
                )

            session.current_bid = next_bid
            session.leading_team_id = team.id
            reset_to = 6 if session.accelerated_mode else 10
            if session.countdown_remaining < reset_to - 2:
                session.countdown_remaining = reset_to

            db.add(
                Bid(
                    league_id=league_id,
                    player_id=player.id,
                    team_id=team.id,
                    round_number=session.current_round,
                    amount=next_bid,
                    placed_by_user_id=user_id,
                )
            )
            self._log(
                db,
                league_id,
                "BID",
                f"{team.name} bid Rs {next_bid:,} for {player.full_name}",
                {"team_id": team.id, "player_id": player.id, "amount": next_bid},
            )
            db.commit()
            return await self._broadcast_state(db, league_id, "bid_placed")

    async def undo_bid(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if session.status not in ("live", "paused") or not session.current_player_id:
                raise HTTPException(status_code=400, detail="Can only undo bids while a player is live.")
            player = db.get(Player, session.current_player_id)
            latest = db.scalar(
                select(Bid)
                .where(
                    Bid.league_id == league_id,
                    Bid.player_id == session.current_player_id,
                    Bid.round_number == session.current_round,
                    Bid.is_undone.is_(False),
                )
                .order_by(desc(Bid.id))
            )
            if not latest:
                raise HTTPException(status_code=400, detail="No active bids to undo for this player.")

            latest.is_undone = True
            db.flush()

            prev_bid = db.scalar(
                select(Bid)
                .where(
                    Bid.league_id == league_id,
                    Bid.player_id == session.current_player_id,
                    Bid.round_number == session.current_round,
                    Bid.is_undone.is_(False),
                )
                .order_by(desc(Bid.id))
            )
            if prev_bid:
                session.current_bid = prev_bid.amount
                session.leading_team_id = prev_bid.team_id
            else:
                session.current_bid = player.base_price if player else league.base_price
                session.leading_team_id = None

            self._log(
                db,
                league_id,
                "UNDO",
                f"Bid Rs {latest.amount:,} undone for {player.full_name if player else 'player'}.",
            )
            db.commit()
            return await self._broadcast_state(db, league_id, "bid_undone")

    def _settle_sold_locked(self, db: Session, league: League, session: AuctionSession) -> dict:
        if not session.current_player_id or not session.leading_team_id:
            raise HTTPException(status_code=400, detail="Cannot mark SOLD without a leading bidder.")
        player = db.get(Player, session.current_player_id)
        team = db.get(Team, session.leading_team_id)
        if not player or not team:
            raise HTTPException(status_code=404, detail="Player or leading team missing.")

        squad_counts = self._team_squad_counts(db, league.id)
        if squad_counts.get(team.id, 0) >= team.max_squad_size:
            raise HTTPException(status_code=400, detail=f"{team.name} squad is already full.")
        if session.current_bid > self.max_bid_allowed(league, team):
            raise HTTPException(status_code=400, detail=f"{team.name} cannot afford this bid due to purse/icon reserve.")

        is_record = session.current_bid > session.highest_bid_amount
        if is_record:
            session.highest_bid_amount = session.current_bid
            session.highest_bid_player_id = player.id

        player.auction_status = "sold"
        player.team_id = team.id
        player.sold_price = session.current_bid
        player.auction_round = session.current_round
        team.remaining_purse -= session.current_bid

        base = player.base_price or league.base_price
        event_payload = {
            "kind": "SOLD",
            "player_id": player.id,
            "player_name": player.full_name,
            "player_photo": player.photo_url,
            "player_number": player.player_number,
            "team_id": team.id,
            "team_name": team.name,
            "team_short_code": team.short_code,
            "team_color": team.color,
            "price": session.current_bid,
            "base_multiple": round(session.current_bid / base, 1) if base else 1.0,
            "is_record": is_record,
        }
        session.status = "between_players"
        session.last_event_json = json.dumps(event_payload)
        self._log(
            db,
            league.id,
            "SOLD",
            f"SOLD {player.full_name} to {team.name} for Rs {session.current_bid:,}",
            event_payload,
        )
        return event_payload

    def _settle_unsold_locked(self, db: Session, league: League, session: AuctionSession, skipped: bool = False) -> dict:
        if not session.current_player_id:
            raise HTTPException(status_code=400, detail="No active player on stage.")
        player = db.get(Player, session.current_player_id)
        if not player:
            raise HTTPException(status_code=404, detail="Current player not found.")

        player.auction_status = "unsold"
        player.team_id = None
        player.sold_price = 0
        player.auction_round = session.current_round

        event_payload = {
            "kind": "UNSOLD",
            "player_id": player.id,
            "player_name": player.full_name,
            "player_photo": player.photo_url,
            "player_number": player.player_number,
        }
        session.status = "between_players"
        session.leading_team_id = None
        session.last_event_json = json.dumps(event_payload)
        self._log(
            db,
            league.id,
            "SKIP" if skipped else "UNSOLD",
            f"{'SKIPPED' if skipped else 'UNSOLD'} {player.full_name}",
            event_payload,
        )
        return event_payload

    async def mark_sold(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if session.status not in ("live", "paused"):
                raise HTTPException(status_code=400, detail="No active player bidding to mark SOLD.")
            self._settle_sold_locked(db, league, session)
            db.commit()
            snap = await self._broadcast_state(db, league_id, "sold")
            if session.auto_next:
                self._schedule_auto_next(league_id, session.current_round, session.queue_index)
            return snap

    async def mark_unsold(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if session.status not in ("live", "paused"):
                raise HTTPException(status_code=400, detail="No active player bidding to mark UNSOLD.")
            self._settle_unsold_locked(db, league, session, skipped=False)
            db.commit()
            snap = await self._broadcast_state(db, league_id, "unsold")
            if session.auto_next:
                self._schedule_auto_next(league_id, session.current_round, session.queue_index)
            return snap

    async def _advance_locked(self, db: Session, league: League, session: AuctionSession) -> str:
        queue_ids: list[int] = json.loads(session.queue_json or "[]")
        if session.queue_index >= len(queue_ids) - 1:
            session.status = "completed"
            session.leading_team_id = None
            league.status = "completed"
            session.last_event_json = json.dumps({"kind": "COMPLETE"})
            self._log(db, league.id, "COMPLETE", f"Auction Round {session.current_round} completed.")
            db.commit()
            return "complete"

        session.queue_index += 1
        next_pid = queue_ids[session.queue_index]
        self._load_player(db, league, session, next_pid)
        db.commit()
        return "next_player"

    async def next_player(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            self._cancel_auto_next(league_id)
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if session.status == "completed":
                raise HTTPException(status_code=400, detail="Auction is already completed.")
            if session.status == "not_started":
                raise HTTPException(status_code=400, detail="Start the auction first.")
            if session.status in ("live", "paused") and session.current_player_id:
                if session.leading_team_id is not None:
                    self._settle_sold_locked(db, league, session)
                else:
                    self._settle_unsold_locked(db, league, session, skipped=False)
            ev = await self._advance_locked(db, league, session)
            return await self._broadcast_state(db, league_id, ev)

    async def skip_player(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            self._cancel_auto_next(league_id)
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if session.status in ("live", "paused") and session.current_player_id:
                self._settle_unsold_locked(db, league, session, skipped=True)
            ev = await self._advance_locked(db, league, session)
            return await self._broadcast_state(db, league_id, ev)

    async def previous_player_safe(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            self._cancel_auto_next(league_id)
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            queue_ids: list[int] = json.loads(session.queue_json or "[]")
            if session.queue_index <= 0 or not queue_ids:
                raise HTTPException(status_code=400, detail="Already at the first player in this round.")

            prev_pid = queue_ids[session.queue_index - 1]
            prev_player = db.get(Player, prev_pid)
            if not prev_player or prev_player.auction_status in ("sold", "icon"):
                raise HTTPException(
                    status_code=400,
                    detail="Cannot go back to a player who is already SOLD or ICON (purse integrity protection).",
                )

            # Reset current player back to pool if not sold
            if session.current_player_id:
                cur_p = db.get(Player, session.current_player_id)
                if cur_p and cur_p.auction_status == "unsold":
                    cur_p.auction_status = "pool"

            prev_player.auction_status = "pool"
            session.queue_index -= 1
            session.status = "live"
            league.status = "live"
            self._load_player(db, league, session, prev_player.id)
            self._log(db, league_id, "PREVIOUS", f"Returned safely to {prev_player.full_name}.")
            db.commit()
            return await self._broadcast_state(db, league_id, "next_player")

    async def reauction_unsold(self, db: Session, league_id: int) -> dict:
        async with self.get_lock(league_id):
            self._cancel_auto_next(league_id)
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            unsold_players = db.scalars(
                select(Player)
                .where(
                    Player.league_id == league_id,
                    Player.registration_status == "approved",
                    Player.auction_status == "unsold",
                )
                .order_by(asc(Player.player_number), asc(Player.id))
            ).all()
            if not unsold_players:
                raise HTTPException(status_code=400, detail="No unsold players available for re-auction.")

            for p in unsold_players:
                p.auction_status = "pool"
            queue_ids = [p.id for p in unsold_players]
            session.current_round += 1
            session.queue_json = json.dumps(queue_ids)
            session.queue_index = 0
            league.status = "live"
            self._load_player(db, league, session, queue_ids[0])
            self._log(
                db,
                league_id,
                "REAUCTION",
                f"Round {session.current_round} re-auction started with {len(queue_ids)} unsold players.",
            )
            db.commit()
            return await self._broadcast_state(db, league_id, "reauction")

    async def assign_icon(self, db: Session, league_id: int, team_id: int, player_id: int) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            team = db.get(Team, team_id)
            player = db.get(Player, player_id)
            if not team or team.league_id != league_id or not player or player.league_id != league_id:
                raise HTTPException(status_code=404, detail="Team or player not found in this league.")
            if team.icon_count >= league.icon_players_per_team:
                raise HTTPException(status_code=400, detail=f"{team.name} already has maximum icon players.")

            if league.icon_selection_mode == "B":
                if session.status != "not_started":
                    raise HTTPException(status_code=400, detail="Pre-auction icons can only be picked before starting.")
                if player.auction_status != "pool":
                    raise HTTPException(status_code=400, detail="Selected player is not in the pool.")
                squad_counts = self._team_squad_counts(db, league_id)
                if squad_counts.get(team.id, 0) >= team.max_squad_size:
                    raise HTTPException(status_code=400, detail=f"{team.name} squad is full.")
                if team.remaining_purse < league.min_icon_price:
                    raise HTTPException(status_code=400, detail="Insufficient remaining purse for icon price.")

                player.auction_status = "icon"
                player.team_id = team.id
                player.sold_price = league.min_icon_price
                team.remaining_purse -= league.min_icon_price
                team.icon_count += 1

                # Remove from initial queue
                queue_ids = [pid for pid in json.loads(session.queue_json or "[]") if pid != player.id]
                session.queue_json = json.dumps(queue_ids)
                session.current_player_id = queue_ids[0] if queue_ids else None
            else:
                if session.status != "completed":
                    raise HTTPException(status_code=400, detail="Post-auction icons can only be picked once the round finishes.")
                if player.auction_status != "sold" or player.team_id != team.id:
                    raise HTTPException(status_code=400, detail="Player must belong to this team as a sold player.")
                extra_cost = max(0, league.min_icon_price - player.sold_price)
                if team.remaining_purse < extra_cost:
                    raise HTTPException(status_code=400, detail="Insufficient purse to cover minimum icon price top-up.")
                player.sold_price = max(player.sold_price, league.min_icon_price)
                player.auction_status = "icon"
                team.remaining_purse -= extra_cost
                team.icon_count += 1

            self._log(
                db,
                league_id,
                "ICON",
                f"ICON {player.full_name} assigned to {team.name} at Rs {player.sold_price:,}",
            )
            db.commit()
            return await self._broadcast_state(db, league_id, "icon_picked")

    async def update_settings(
        self,
        db: Session,
        league_id: int,
        accelerated_mode: bool | None = None,
        auto_next: bool | None = None,
        icon_selection_mode: str | None = None,
    ) -> dict:
        async with self.get_lock(league_id):
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            session = self._ensure_session(db, league)
            if accelerated_mode is not None:
                session.accelerated_mode = accelerated_mode
                if session.status == "live":
                    cap = league.accelerated_countdown_seconds if accelerated_mode else league.countdown_seconds
                    session.countdown_remaining = min(session.countdown_remaining, cap)
            if auto_next is not None:
                session.auto_next = auto_next
            if icon_selection_mode is not None:
                if session.status != "not_started":
                    raise HTTPException(status_code=400, detail="Cannot switch icon mode once auction has started.")
                league.icon_selection_mode = icon_selection_mode
            db.commit()
            return await self._broadcast_state(db, league_id, "settings_updated")

    async def reset_demo_auction(self, db: Session, league_id: int) -> dict:
        """Reset a league's auction cleanly back to initial state for re-testing."""
        async with self.get_lock(league_id):
            self._cancel_auto_next(league_id)
            league = db.get(League, league_id)
            if not league:
                raise HTTPException(status_code=404, detail="League not found.")
            teams = db.scalars(select(Team).where(Team.league_id == league_id)).all()
            for t in teams:
                t.remaining_purse = t.initial_purse
                t.icon_count = 0
            players = db.scalars(
                select(Player)
                .where(Player.league_id == league_id)
                .order_by(asc(Player.player_number), asc(Player.id))
            ).all()
            for p in players:
                p.auction_status = "pool"
                p.sold_price = 0
                p.team_id = None
                p.auction_round = 1
            db.query(Bid).filter(Bid.league_id == league_id).delete()
            db.query(AuctionLog).filter(AuctionLog.league_id == league_id).delete()
            session = self._ensure_session(db, league)
            queue_ids = [p.id for p in players if p.registration_status == "approved"]
            session.status = "not_started"
            session.current_round = 1
            session.queue_json = json.dumps(queue_ids)
            session.queue_index = 0
            session.current_player_id = queue_ids[0] if queue_ids else None
            session.current_bid = league.base_price
            session.leading_team_id = None
            session.countdown_remaining = league.countdown_seconds
            session.highest_bid_amount = 0
            session.highest_bid_player_id = None
            session.last_event_json = None
            league.status = "upcoming"
            self._log(db, league_id, "RESET", f"{league.name} auction reset to initial pool.")
            db.commit()
            return await self._broadcast_state(db, league_id, "reset")

    def start_ticker(self) -> None:
        if self._ticker_task and not self._ticker_task.done():
            return
        self._ticker_task = asyncio.create_task(self._ticker_loop())

    async def stop_ticker(self) -> None:
        if self._ticker_task and not self._ticker_task.done():
            self._ticker_task.cancel()
            try:
                await self._ticker_task
            except asyncio.CancelledError:
                pass

    async def _ticker_loop(self) -> None:
        while True:
            await asyncio.sleep(1.0)
            try:
                with SessionLocal() as db:
                    live_sessions = db.scalars(
                        select(AuctionSession).where(AuctionSession.status == "live")
                    ).all()
                    live_league_ids = [s.league_id for s in live_sessions]

                for lid in live_league_ids:
                    async with self.get_lock(lid):
                        with SessionLocal() as db:
                            league = db.get(League, lid)
                            session = db.scalar(
                                select(AuctionSession).where(AuctionSession.league_id == lid)
                            )
                            if not league or not session or session.status != "live":
                                continue
                            session.countdown_remaining -= 1
                            if session.countdown_remaining <= 0:
                                session.countdown_remaining = 0
                                if session.leading_team_id is not None:
                                    self._settle_sold_locked(db, league, session)
                                    ev = "sold"
                                else:
                                    self._settle_unsold_locked(db, league, session, skipped=False)
                                    ev = "unsold"
                                db.commit()
                                await self._broadcast_state(db, lid, ev)
                                if session.auto_next:
                                    self._schedule_auto_next(lid, session.current_round, session.queue_index)
                            else:
                                db.commit()
                                await self._broadcast_state(db, lid, "tick")
            except asyncio.CancelledError:
                raise
            except Exception:
                continue


auction_engine = AuctionEngine()
