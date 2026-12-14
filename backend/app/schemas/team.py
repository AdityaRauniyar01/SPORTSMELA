from datetime import datetime
from pydantic import BaseModel, Field


class TeamCreate(BaseModel):
    league_id: int
    name: str = Field(min_length=2, max_length=120)
    short_code: str = Field(min_length=2, max_length=12)
    color: str = Field(default="#f2b84b", max_length=24)
    owner_name: str = Field(default="", max_length=120)
    owner_user_id: int | None = None
    paddle_number: int | None = None
    initial_purse: int | None = Field(default=None, gt=0)
    max_squad_size: int | None = Field(default=None, ge=1, le=30)


class TeamUpdate(BaseModel):
    name: str | None = None
    short_code: str | None = None
    color: str | None = None
    owner_name: str | None = None
    owner_user_id: int | None = None
    paddle_number: int | None = None
    initial_purse: int | None = Field(default=None, gt=0)
    max_squad_size: int | None = Field(default=None, ge=1, le=30)


class TeamOut(BaseModel):
    id: int
    league_id: int
    name: str
    short_code: str
    color: str
    logo_url: str | None
    owner_name: str
    owner_user_id: int | None
    paddle_number: int
    initial_purse: int
    remaining_purse: int
    max_squad_size: int
    icon_count: int
    squad_count: int = 0
    total_spent: int = 0
    icon_reserve_held: int = 0
    max_bid_allowed: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}
