from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Team(Base):
    """Franchise / city team participating in a specific league."""

    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    short_code: Mapped[str] = mapped_column(String(12), nullable=False)
    color: Mapped[str] = mapped_column(String(24), nullable=False, default="#f2b84b")
    logo_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    owner_name: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    owner_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    paddle_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    initial_purse: Mapped[int] = mapped_column(Integer, nullable=False, default=50000)
    remaining_purse: Mapped[int] = mapped_column(Integer, nullable=False, default=50000)
    max_squad_size: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    icon_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    league = relationship("League", back_populates="teams")
    players = relationship("Player", back_populates="team")
