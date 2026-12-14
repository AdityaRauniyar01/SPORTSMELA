import json
import secrets
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import require_roles
from app.models import AuctionSession, League, Player, Team, User, UserRole
from app.schemas import LeagueCreate, LeagueOut, LeagueUpdate


router = APIRouter(prefix="/leagues", tags=["Leagues"])


def _serialize_league(db: Session, league: League) -> LeagueOut:
    team_count = db.query(Team).filter(Team.league_id == league.id).count()
    player_count = db.query(Player).filter(Player.league_id == league.id).count()
    sold_count = (
        db.query(Player)
        .filter(Player.league_id == league.id, Player.auction_status.in_(["sold", "icon"]))
        .count()
    )
    return LeagueOut(
        id=league.id,
        name=league.name,
        short_code=league.short_code,
        season=league.season,
        logo_url=league.logo_url,
        location=league.location,
        description=league.description,
        status=league.status,
        num_teams=league.num_teams,
        num_players=league.num_players,
        auction_date=league.auction_date,
        auction_time=league.auction_time,
        team_purse=league.team_purse,
        base_price=league.base_price,
        max_squad_size=league.max_squad_size,
        min_squad_size=league.min_squad_size,
        icon_players_per_team=league.icon_players_per_team,
        min_icon_price=league.min_icon_price,
        reserve_icon_purse=league.reserve_icon_purse,
        icon_selection_mode=league.icon_selection_mode,
        bid_increments=league.bid_increments,
        countdown_seconds=league.countdown_seconds,
        accelerated_countdown_seconds=league.accelerated_countdown_seconds,
        auction_format=league.auction_format,
        organiser_id=league.organiser_id,
        auctioneer_id=league.auctioneer_id,
        team_count=team_count,
        player_count=player_count,
        sold_count=sold_count,
        created_at=league.created_at,
    )


def _check_league_manage_access(user: User, league: League) -> None:
    if user.role == UserRole.SUPER_ADMIN.value:
        return
    if user.role == UserRole.LEAGUE_ORGANISER.value and (league.organiser_id in (None, user.id)):
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to modify this league.")


@router.get("", response_model=list[LeagueOut])
def list_leagues(status_filter: str | None = None, db: Session = Depends(get_db)):
    stmt = select(League).order_by(desc(League.id))
    if status_filter:
        stmt = stmt.where(League.status == status_filter)
    leagues = db.scalars(stmt).all()
    return [_serialize_league(db, lg) for lg in leagues]


@router.get("/{league_id}", response_model=LeagueOut)
def get_league(league_id: int, db: Session = Depends(get_db)):
    league = db.get(League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    return _serialize_league(db, league)


@router.post("", response_model=LeagueOut, status_code=status.HTTP_201_CREATED)
def create_league(
    payload: LeagueCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    if payload.min_squad_size > payload.max_squad_size:
        raise HTTPException(status_code=400, detail="Minimum squad size cannot exceed maximum squad size.")
    if payload.reserve_icon_purse and (payload.icon_players_per_team * payload.min_icon_price > payload.team_purse):
        raise HTTPException(
            status_code=400,
            detail="Icon player minimum reserve exceeds total team purse.",
        )

    league = League(
        name=payload.name.strip(),
        short_code=payload.short_code.strip().upper(),
        season=payload.season.strip(),
        location=payload.location.strip(),
        description=payload.description.strip(),
        status=payload.status,
        num_teams=payload.num_teams,
        num_players=payload.num_players,
        auction_date=payload.auction_date,
        auction_time=payload.auction_time,
        team_purse=payload.team_purse,
        base_price=payload.base_price,
        max_squad_size=payload.max_squad_size,
        min_squad_size=payload.min_squad_size,
        icon_players_per_team=payload.icon_players_per_team,
        min_icon_price=payload.min_icon_price,
        reserve_icon_purse=payload.reserve_icon_purse,
        icon_selection_mode=payload.icon_selection_mode,
        bid_increments_json=json.dumps([r.model_dump() for r in payload.bid_increments]),
        countdown_seconds=payload.countdown_seconds,
        accelerated_countdown_seconds=payload.accelerated_countdown_seconds,
        auction_format=payload.auction_format,
        organiser_id=current_user.id,
        auctioneer_id=payload.auctioneer_id,
    )
    db.add(league)
    db.flush()
    db.add(
        AuctionSession(
            league_id=league.id,
            status="not_started",
            current_round=1,
            queue_json="[]",
            queue_index=0,
            current_bid=league.base_price,
            countdown_remaining=league.countdown_seconds,
        )
    )
    db.commit()
    db.refresh(league)
    return _serialize_league(db, league)


@router.patch("/{league_id}", response_model=LeagueOut)
def update_league(
    league_id: int,
    payload: LeagueUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    league = db.get(League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    _check_league_manage_access(current_user, league)

    data = payload.model_dump(exclude_unset=True)
    if "bid_increments" in data and data["bid_increments"] is not None:
        league.bid_increments_json = json.dumps(data.pop("bid_increments"))
    if "short_code" in data and data["short_code"]:
        data["short_code"] = data["short_code"].strip().upper()
    for key, val in data.items():
        setattr(league, key, val)

    db.commit()
    db.refresh(league)
    return _serialize_league(db, league)


@router.delete("/{league_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_league(
    league_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    league = db.get(League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    _check_league_manage_access(current_user, league)
    db.delete(league)
    db.commit()


@router.post("/{league_id}/logo", response_model=LeagueOut)
async def upload_league_logo(
    league_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    league = db.get(League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    _check_league_manage_access(current_user, league)
    ext = Path(file.filename or "logo.png").suffix.lower() or ".png"
    if ext not in {".png", ".jpg", ".jpeg", ".webp", ".svg"}:
        raise HTTPException(status_code=400, detail="Unsupported image format.")
    filename = f"league_{league_id}_{secrets.token_hex(6)}{ext}"
    dest = settings.UPLOAD_DIR / "leagues" / filename
    dest.write_bytes(await file.read())
    league.logo_url = f"/uploads/leagues/{filename}"
    db.commit()
    db.refresh(league)
    return _serialize_league(db, league)
