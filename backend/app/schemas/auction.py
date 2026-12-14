from pydantic import BaseModel


class PlaceBidRequest(BaseModel):
    team_id: int


class IconAssignRequest(BaseModel):
    team_id: int
    player_id: int


class AuctionSettingsUpdate(BaseModel):
    accelerated_mode: bool | None = None
    auto_next: bool | None = None
    icon_selection_mode: str | None = None
