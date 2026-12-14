import json
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


DEFAULT_BID_INCREMENTS = [
    {"up_to": 5000, "increment": 500},
    {"up_to": 10000, "increment": 1000},
    {"up_to": None, "increment": 2000},
]


class League(Base):
    """Independent tennis-ball cricket league with configurable auction rules."""

    __tablename__ = "leagues"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    short_code: Mapped[str] = mapped_column(String(16), nullable=False)
    season: Mapped[str] = mapped_column(String(40), nullable=False, default="Season 1")
    logo_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    location: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="upcoming", index=True)

    # Scale & scheduling
    num_teams: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    num_players: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    auction_date: Mapped[str] = mapped_column(String(24), nullable=False, default="2026-12-20")
    auction_time: Mapped[str] = mapped_column(String(16), nullable=False, default="19:00")

    # Financial & squad rules
    team_purse: Mapped[int] = mapped_column(Integer, nullable=False, default=50000)
    base_price: Mapped[int] = mapped_column(Integer, nullable=False, default=2000)
    max_squad_size: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    min_squad_size: Mapped[int] = mapped_column(Integer, nullable=False, default=4)

    # Icon player rules
    icon_players_per_team: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    min_icon_price: Mapped[int] = mapped_column(Integer, nullable=False, default=10000)
    reserve_icon_purse: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    icon_selection_mode: Mapped[str] = mapped_column(String(2), nullable=False, default="A")

    # Bidding rules
    bid_increments_json: Mapped[str] = mapped_column(
        Text, nullable=False, default=lambda: json.dumps(DEFAULT_BID_INCREMENTS)
    )
    countdown_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    accelerated_countdown_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    auction_format: Mapped[str] = mapped_column(String(64), nullable=False, default="Open Ascending Bid")

    # Ownership & auctioneer assignment
    organiser_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    auctioneer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    teams = relationship("Team", back_populates="league", cascade="all, delete-orphan")
    players = relationship("Player", back_populates="league", cascade="all, delete-orphan")
    auction_session = relationship(
        "AuctionSession", back_populates="league", uselist=False, cascade="all, delete-orphan"
    )

    @property
    def bid_increments(self) -> list[dict]:
        """Parse configured bid increment tiers."""
        try:
            data = json.loads(self.bid_increments_json)
            if isinstance(data, list) and data:
                return data
        except (TypeError, ValueError):
            pass
        return DEFAULT_BID_INCREMENTS
