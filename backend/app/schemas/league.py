from datetime import datetime
from pydantic import BaseModel, Field


class BidIncrementRule(BaseModel):
    up_to: int | None = None
    increment: int = Field(gt=0)


class LeagueCreate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    short_code: str = Field(min_length=2, max_length=16)
    season: str = Field(default="Season 1", max_length=40)
    location: str = Field(default="", max_length=160)
    description: str = Field(default="")
    status: str = Field(default="upcoming")
    num_teams: int = Field(default=5, ge=2, le=16)
    num_players: int = Field(default=15, ge=2, le=500)
    auction_date: str = Field(default="2026-12-20")
    auction_time: str = Field(default="19:00")
    team_purse: int = Field(default=50000, gt=0)
    base_price: int = Field(default=2000, gt=0)
    max_squad_size: int = Field(default=5, ge=1, le=30)
    min_squad_size: int = Field(default=4, ge=1, le=30)
    icon_players_per_team: int = Field(default=2, ge=0, le=10)
    min_icon_price: int = Field(default=10000, ge=0)
    reserve_icon_purse: bool = Field(default=True)
    icon_selection_mode: str = Field(default="A", pattern="^[AB]$")
    bid_increments: list[BidIncrementRule] = Field(
        default_factory=lambda: [
            BidIncrementRule(up_to=5000, increment=500),
            BidIncrementRule(up_to=10000, increment=1000),
            BidIncrementRule(up_to=None, increment=2000),
        ]
    )
    countdown_seconds: int = Field(default=20, ge=5, le=120)
    accelerated_countdown_seconds: int = Field(default=10, ge=4, le=60)
    auction_format: str = Field(default="Open Ascending Bid", max_length=64)
    auctioneer_id: int | None = None


class LeagueUpdate(BaseModel):
    name: str | None = None
    short_code: str | None = None
    season: str | None = None
    location: str | None = None
    description: str | None = None
    status: str | None = None
    num_teams: int | None = Field(default=None, ge=2, le=16)
    num_players: int | None = Field(default=None, ge=2, le=500)
    auction_date: str | None = None
    auction_time: str | None = None
    team_purse: int | None = Field(default=None, gt=0)
    base_price: int | None = Field(default=None, gt=0)
    max_squad_size: int | None = Field(default=None, ge=1, le=30)
    min_squad_size: int | None = Field(default=None, ge=1, le=30)
    icon_players_per_team: int | None = Field(default=None, ge=0, le=10)
    min_icon_price: int | None = Field(default=None, ge=0)
    reserve_icon_purse: bool | None = None
    icon_selection_mode: str | None = Field(default=None, pattern="^[AB]$")
    bid_increments: list[BidIncrementRule] | None = None
    countdown_seconds: int | None = Field(default=None, ge=5, le=120)
    accelerated_countdown_seconds: int | None = Field(default=None, ge=4, le=60)
    auction_format: str | None = None
    auctioneer_id: int | None = None


class LeagueOut(BaseModel):
    id: int
    name: str
    short_code: str
    season: str
    logo_url: str | None
    location: str
    description: str
    status: str
    num_teams: int
    num_players: int
    auction_date: str
    auction_time: str
    team_purse: int
    base_price: int
    max_squad_size: int
    min_squad_size: int
    icon_players_per_team: int
    min_icon_price: int
    reserve_icon_purse: bool
    icon_selection_mode: str
    bid_increments: list[dict]
    countdown_seconds: int
    accelerated_countdown_seconds: int
    auction_format: str
    organiser_id: int | None
    auctioneer_id: int | None
    team_count: int = 0
    player_count: int = 0
    sold_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}
