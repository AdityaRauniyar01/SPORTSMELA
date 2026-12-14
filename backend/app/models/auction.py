from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class AuctionSession(Base):
    """Persisted live auction state for a league (source of truth across devices)."""

    __tablename__ = "auction_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    league_id: Mapped[int] = mapped_column(
        ForeignKey("leagues.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="not_started")
    current_round: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    queue_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    queue_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    current_player_id: Mapped[int | None] = mapped_column(
        ForeignKey("players.id", ondelete="SET NULL"), nullable=True
    )
    current_bid: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    leading_team_id: Mapped[int | None] = mapped_column(
        ForeignKey("teams.id", ondelete="SET NULL"), nullable=True
    )
    countdown_remaining: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    accelerated_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    auto_next: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    highest_bid_amount: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    highest_bid_player_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_event_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    league = relationship("League", back_populates="auction_session")


class Bid(Base):
    """Persistent record of every bid placed during an auction."""

    __tablename__ = "bids"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id", ondelete="CASCADE"), index=True, nullable=False)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"), index=True, nullable=False)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), index=True, nullable=False)
    round_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    is_undone: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    placed_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )


class AuctionLog(Base):
    """Chronological audit and broadcast ticker log for a league auction."""

    __tablename__ = "auction_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id", ondelete="CASCADE"), index=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(24), nullable=False)
    message: Mapped[str] = mapped_column(String(400), nullable=False)
    payload_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
