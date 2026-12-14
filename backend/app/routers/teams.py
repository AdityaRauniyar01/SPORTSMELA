import secrets
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import asc, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import require_roles
from app.models import League, Player, Team, User, UserRole
from app.schemas import TeamCreate, TeamOut, TeamUpdate
from app.services.auction_engine import AuctionEngine


router = APIRouter(prefix="/teams", tags=["Teams"])


def _serialize_team(db: Session, team: Team, league: League) -> TeamOut:
    squad_count = (
        db.query(Player)
        .filter(Player.team_id == team.id, Player.auction_status.in_(["sold", "icon"]))
        .count()
    )
    rsv = AuctionEngine.icon_reserve(league, team)
    mxb = AuctionEngine.max_bid_allowed(league, team)
    return TeamOut(
        id=team.id,
        league_id=team.league_id,
        name=team.name,
        short_code=team.short_code,
        color=team.color,
        logo_url=team.logo_url,
        owner_name=team.owner_name,
        owner_user_id=team.owner_user_id,
        paddle_number=team.paddle_number,
        initial_purse=team.initial_purse,
        remaining_purse=team.remaining_purse,
        max_squad_size=team.max_squad_size,
        icon_count=team.icon_count,
        squad_count=squad_count,
        total_spent=team.initial_purse - team.remaining_purse,
        icon_reserve_held=rsv,
        max_bid_allowed=mxb,
        created_at=team.created_at,
    )


@router.get("", response_model=list[TeamOut])
def list_teams(league_id: int | None = None, owner_user_id: int | None = None, db: Session = Depends(get_db)):
    stmt = select(Team).order_by(asc(Team.league_id), asc(Team.paddle_number), asc(Team.id))
    if league_id is not None:
        stmt = stmt.where(Team.league_id == league_id)
    if owner_user_id is not None:
        stmt = stmt.where(Team.owner_user_id == owner_user_id)
    teams = db.scalars(stmt).all()
    league_cache: dict[int, League] = {}
    out: list[TeamOut] = []
    for t in teams:
        if t.league_id not in league_cache:
            lg = db.get(League, t.league_id)
            if not lg:
                continue
            league_cache[t.league_id] = lg
        out.append(_serialize_team(db, t, league_cache[t.league_id]))
    return out


@router.get("/{team_id}")
def get_team_dashboard(team_id: int, db: Session = Depends(get_db)):
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found.")
    league = db.get(League, team.league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")

    squad_players = db.scalars(
        select(Player)
        .where(Player.team_id == team.id, Player.auction_status.in_(["sold", "icon"]))
        .order_by(asc(Player.player_number))
    ).all()

    role_breakdown: dict[str, int] = {}
    for p in squad_players:
        role_breakdown[p.playing_role] = role_breakdown.get(p.playing_role, 0) + 1

    return {
        "team": _serialize_team(db, team, league),
        "league": {
            "id": league.id,
            "name": league.name,
            "short_code": league.short_code,
            "season": league.season,
            "status": league.status,
            "icon_players_per_team": league.icon_players_per_team,
            "min_icon_price": league.min_icon_price,
        },
        "squad": [
            {
                "id": p.id,
                "player_number": p.player_number,
                "full_name": p.full_name,
                "photo_url": p.photo_url,
                "city": p.city,
                "playing_role": p.playing_role,
                "batting_style": p.batting_style,
                "bowling_style": p.bowling_style,
                "base_price": p.base_price,
                "sold_price": p.sold_price,
                "auction_status": p.auction_status,
                "auction_round": p.auction_round,
            }
            for p in squad_players
        ],
        "role_breakdown": role_breakdown,
    }


@router.post("", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
def create_team(
    payload: TeamCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    league = db.get(League, payload.league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    if current_user.role == UserRole.LEAGUE_ORGANISER.value and league.organiser_id not in (None, current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to add teams to this league.")

    existing_count = db.query(Team).filter(Team.league_id == league.id).count()
    purse = payload.initial_purse or league.team_purse
    squad_cap = payload.max_squad_size or league.max_squad_size

    team = Team(
        league_id=league.id,
        name=payload.name.strip(),
        short_code=payload.short_code.strip().upper(),
        color=payload.color,
        owner_name=payload.owner_name.strip(),
        owner_user_id=payload.owner_user_id,
        paddle_number=payload.paddle_number or (existing_count + 1),
        initial_purse=purse,
        remaining_purse=purse,
        max_squad_size=squad_cap,
    )
    db.add(team)
    db.commit()
    db.refresh(team)
    return _serialize_team(db, team, league)


@router.patch("/{team_id}", response_model=TeamOut)
def update_team(
    team_id: int,
    payload: TeamUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found.")
    league = db.get(League, team.league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    if current_user.role == UserRole.LEAGUE_ORGANISER.value and league.organiser_id not in (None, current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to modify this team.")

    data = payload.model_dump(exclude_unset=True)
    if "short_code" in data and data["short_code"]:
        data["short_code"] = data["short_code"].strip().upper()
    if "initial_purse" in data and data["initial_purse"] is not None:
        spent = team.initial_purse - team.remaining_purse
        team.initial_purse = data.pop("initial_purse")
        team.remaining_purse = max(0, team.initial_purse - spent)
    for key, val in data.items():
        setattr(team, key, val)

    db.commit()
    db.refresh(team)
    return _serialize_team(db, team, league)


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found.")
    league = db.get(League, team.league_id)
    if league and current_user.role == UserRole.LEAGUE_ORGANISER.value and league.organiser_id not in (None, current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to delete this team.")
    db.delete(team)
    db.commit()


@router.post("/{team_id}/logo", response_model=TeamOut)
async def upload_team_logo(
    team_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found.")
    league = db.get(League, team.league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    ext = Path(file.filename or "logo.png").suffix.lower() or ".png"
    if ext not in {".png", ".jpg", ".jpeg", ".webp", ".svg"}:
        raise HTTPException(status_code=400, detail="Unsupported image format.")
    filename = f"team_{team_id}_{secrets.token_hex(6)}{ext}"
    dest = settings.UPLOAD_DIR / "teams" / filename
    dest.write_bytes(await file.read())
    team.logo_url = f"/uploads/teams/{filename}"
    db.commit()
    db.refresh(team)
    return _serialize_team(db, team, league)
