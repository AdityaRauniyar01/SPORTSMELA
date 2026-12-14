from datetime import datetime
from pydantic import BaseModel, Field


class PlayerCreate(BaseModel):
    league_id: int
    player_number: int | None = None
    full_name: str = Field(min_length=2, max_length=140)
    age: int | None = Field(default=None, ge=12, le=70)
    city: str = Field(default="", max_length=100)
    batting_style: str = Field(default="Right-hand Bat", max_length=60)
    bowling_style: str = Field(default="Right-arm Medium", max_length=60)
    playing_role: str = Field(default="All-Rounder", max_length=60)
    specialties: list[str] = Field(default_factory=lambda: ["All-Rounder"])
    previous_teams: str = Field(default="")
    experience: str = Field(default="3 Seasons", max_length=80)
    category: str = Field(default="All-Rounder", max_length=40)
    base_price: int | None = Field(default=None, gt=0)
    registration_status: str = Field(default="approved")

    # Career credentials
    matches_played: int = Field(default=0, ge=0)
    total_runs: int = Field(default=0, ge=0)
    total_wickets: int = Field(default=0, ge=0)
    fielding_dismissals: int = Field(default=0, ge=0)
    highest_score: str = Field(default="", max_length=24)
    best_bowling: str = Field(default="", max_length=24)
    major_tournaments_won: str = Field(default="")
    career_achievements: str = Field(default="")
    career_bio: str = Field(default="")


class PlayerUpdate(BaseModel):
    player_number: int | None = None
    full_name: str | None = None
    age: int | None = Field(default=None, ge=12, le=70)
    city: str | None = None
    batting_style: str | None = None
    bowling_style: str | None = None
    playing_role: str | None = None
    specialties: list[str] | None = None
    previous_teams: str | None = None
    experience: str | None = None
    category: str | None = None
    base_price: int | None = Field(default=None, gt=0)
    registration_status: str | None = None

    matches_played: int | None = Field(default=None, ge=0)
    total_runs: int | None = Field(default=None, ge=0)
    total_wickets: int | None = Field(default=None, ge=0)
    fielding_dismissals: int | None = Field(default=None, ge=0)
    highest_score: str | None = Field(default=None, max_length=24)
    best_bowling: str | None = Field(default=None, max_length=24)
    major_tournaments_won: str | None = None
    career_achievements: str | None = None
    career_bio: str | None = None


class PlayerOut(BaseModel):
    id: int
    league_id: int
    player_number: int
    full_name: str
    photo_url: str | None
    age: int | None
    city: str
    batting_style: str
    bowling_style: str
    playing_role: str
    specialties: list[str]
    previous_teams: str
    experience: str
    category: str
    base_price: int
    registration_status: str

    matches_played: int
    total_runs: int
    total_wickets: int
    fielding_dismissals: int
    highest_score: str
    best_bowling: str
    major_tournaments_won: str
    career_achievements: str
    career_bio: str

    auction_status: str
    sold_price: int
    team_id: int | None
    team_name: str | None = None
    team_short_code: str | None = None
    team_color: str | None = None
    auction_round: int
    created_at: datetime

    model_config = {"from_attributes": True}
