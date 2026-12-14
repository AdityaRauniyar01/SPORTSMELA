import json
from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Player(Base):
    """Registered tennis-ball cricket player in a league auction pool."""

    __tablename__ = "players"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id", ondelete="CASCADE"), index=True, nullable=False)
    player_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    full_name: Mapped[str] = mapped_column(String(140), nullable=False)
    photo_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    city: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    batting_style: Mapped[str] = mapped_column(String(60), nullable=False, default="Right-hand Bat")
    bowling_style: Mapped[str] = mapped_column(String(60), nullable=False, default="Right-arm Medium")
    playing_role: Mapped[str] = mapped_column(String(60), nullable=False, default="All-Rounder")
    specialties_json: Mapped[str] = mapped_column(Text, nullable=False, default='["All-Rounder"]')
    previous_teams: Mapped[str] = mapped_column(Text, nullable=False, default="")
    experience: Mapped[str] = mapped_column(String(80), nullable=False, default="3 Seasons")
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="All-Rounder")
    base_price: Mapped[int] = mapped_column(Integer, nullable=False, default=2000)
    registration_status: Mapped[str] = mapped_column(String(24), nullable=False, default="approved")

    # Career credentials & statistics
    matches_played: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_wickets: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fielding_dismissals: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    highest_score: Mapped[str] = mapped_column(String(24), nullable=False, default="")
    best_bowling: Mapped[str] = mapped_column(String(24), nullable=False, default="")
    major_tournaments_won: Mapped[str] = mapped_column(Text, nullable=False, default="")
    career_achievements: Mapped[str] = mapped_column(Text, nullable=False, default="")
    career_bio: Mapped[str] = mapped_column(Text, nullable=False, default="")

    # Auction state
    auction_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pool", index=True)
    sold_price: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    team_id: Mapped[int | None] = mapped_column(ForeignKey("teams.id", ondelete="SET NULL"), nullable=True, index=True)
    auction_round: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    league = relationship("League", back_populates="players")
    team = relationship("Team", back_populates="players")

    @property
    def specialties(self) -> list[str]:
        """Return list of player role specialties (e.g. Batsman, Bowler, Fielder, Wicketkeeper, All-Rounder)."""
        try:
            data = json.loads(self.specialties_json)
            if isinstance(data, list) and data:
                return [str(x) for x in data]
        except (TypeError, ValueError):
            pass
        return [self.playing_role] if self.playing_role else ["All-Rounder"]
