from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import hash_password, require_roles
from app.models import AuctionLog, Bid, League, Player, Team, User, UserRole
from app.routers.players import _sync_session_queue_if_idle
from app.schemas import UserOut


router = APIRouter(prefix="/admin", tags=["Admin"])


class AdminUserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: str = Field(default="spectator")
    is_active: bool = True


class AdminUserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    role: str | None = None
    is_active: bool | None = None
    new_password: str | None = Field(default=None, min_length=6, max_length=128)


class LeagueGovernanceUpdate(BaseModel):
    status: str | None = None
    organiser_id: int | None = None
    auctioneer_id: int | None = None


class TeamOwnerAssign(BaseModel):
    owner_user_id: int | None = None


class PlayerModerationRequest(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")


@router.get("/overview")
def platform_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    total_volume = (
        db.scalar(
            select(func.coalesce(func.sum(Player.sold_price), 0)).where(
                Player.auction_status.in_(["sold", "icon"])
            )
        )
        or 0
    )
    return {
        "total_users": db.query(User).count(),
        "active_users": db.query(User).filter(User.is_active.is_(True)).count(),
        "total_leagues": db.query(League).count(),
        "live_leagues": db.query(League).filter(League.status == "live").count(),
        "total_teams": db.query(Team).count(),
        "total_players": db.query(Player).count(),
        "pending_players": db.query(Player).filter(Player.registration_status == "pending").count(),
        "sold_players": db.query(Player).filter(Player.auction_status.in_(["sold", "icon"])).count(),
        "total_bids": db.query(Bid).filter(Bid.is_undone.is_(False)).count(),
        "total_auction_volume": int(total_volume),
    }


@router.get("/users", response_model=list[UserOut])
def list_users(
    role: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    stmt = select(User).order_by(asc(User.id))
    if role:
        stmt = stmt.where(User.role == role)
    users = db.scalars(stmt).all()
    if current_user.role != UserRole.SUPER_ADMIN.value:
        users = [u for u in users if u.role in (UserRole.AUCTIONEER.value, UserRole.TEAM_OWNER.value)]
    if search:
        q = search.strip().lower()
        users = [u for u in users if q in u.full_name.lower() or q in u.email.lower()]
    return [UserOut.model_validate(u) for u in users]


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: AdminUserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
):
    valid_roles = {r.value for r in UserRole}
    if payload.role not in valid_roles:
        raise HTTPException(status_code=400, detail="Invalid role.")
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered.")
    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: AdminUserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    valid_roles = {r.value for r in UserRole}
    if payload.role is not None:
        if payload.role not in valid_roles:
            raise HTTPException(status_code=400, detail="Invalid role.")
        user.role = payload.role
    if payload.is_active is not None:
        if user.id == current_user.id and not payload.is_active:
            raise HTTPException(status_code=400, detail="You cannot deactivate your own active admin account.")
        user.is_active = payload.is_active
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.new_password:
        user.password_hash = hash_password(payload.new_password)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account.")
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    db.delete(user)
    db.commit()


@router.patch("/leagues/{league_id}/governance")
def update_league_governance(
    league_id: int,
    payload: LeagueGovernanceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
):
    league = db.get(League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    data = payload.model_dump(exclude_unset=True)
    if "status" in data and data["status"] not in {"draft", "upcoming", "live", "completed"}:
        raise HTTPException(status_code=400, detail="Invalid league status.")
    for k, v in data.items():
        setattr(league, k, v)
    db.commit()
    db.refresh(league)
    return {
        "id": league.id,
        "name": league.name,
        "status": league.status,
        "organiser_id": league.organiser_id,
        "auctioneer_id": league.auctioneer_id,
    }


@router.get("/players/pending")
def list_pending_players(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    players = db.scalars(
        select(Player)
        .where(Player.registration_status == "pending")
        .order_by(desc(Player.id))
    ).all()
    leagues = {l.id: l for l in db.scalars(select(League)).all()}
    return [
        {
            "id": p.id,
            "league_id": p.league_id,
            "league_name": leagues[p.league_id].name if p.league_id in leagues else "",
            "league_short_code": leagues[p.league_id].short_code if p.league_id in leagues else "",
            "player_number": p.player_number,
            "full_name": p.full_name,
            "city": p.city,
            "playing_role": p.playing_role,
            "specialties": p.specialties,
            "matches_played": p.matches_played,
            "total_runs": p.total_runs,
            "total_wickets": p.total_wickets,
            "major_tournaments_won": p.major_tournaments_won,
            "base_price": p.base_price,
            "registration_status": p.registration_status,
            "created_at": p.created_at.isoformat(),
        }
        for p in players
    ]


@router.post("/players/{player_id}/moderate")
def moderate_player(
    player_id: int,
    payload: PlayerModerationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found.")
    player.registration_status = payload.decision
    _sync_session_queue_if_idle(db, player.league_id)
    db.commit()
    return {"id": player.id, "registration_status": player.registration_status}


@router.patch("/teams/{team_id}/assign-owner")
def assign_team_owner(
    team_id: int,
    payload: TeamOwnerAssign,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found.")
    if payload.owner_user_id is not None:
        owner = db.get(User, payload.owner_user_id)
        if not owner:
            raise HTTPException(status_code=404, detail="Owner user not found.")
        team.owner_user_id = owner.id
        team.owner_name = owner.full_name
    else:
        team.owner_user_id = None
    db.commit()
    return {"id": team.id, "owner_user_id": team.owner_user_id, "owner_name": team.owner_name}


@router.get("/logs")
def platform_logs(
    limit: int = 80,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    logs = db.scalars(select(AuctionLog).order_by(desc(AuctionLog.id)).limit(min(limit, 200))).all()
    leagues = {l.id: l for l in db.scalars(select(League)).all()}
    return [
        {
            "id": l.id,
            "league_id": l.league_id,
            "league_short_code": leagues[l.league_id].short_code if l.league_id in leagues else "",
            "event_type": l.event_type,
            "message": l.message,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]
