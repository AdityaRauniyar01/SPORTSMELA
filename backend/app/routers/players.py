import csv
import io
import json
import secrets
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from openpyxl import load_workbook
from sqlalchemy import asc, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import require_roles
from app.models import AuctionSession, League, Player, Team, User, UserRole
from app.schemas import PlayerCreate, PlayerOut, PlayerUpdate
from app.services.player_resume import generate_player_resume_pdf


router = APIRouter(prefix="/players", tags=["Players"])


def _serialize_player(db: Session, player: Player, team_map: dict[int, Team] | None = None) -> PlayerOut:
    tm = None
    if player.team_id:
        tm = team_map.get(player.team_id) if team_map else db.get(Team, player.team_id)
    return PlayerOut(
        id=player.id,
        league_id=player.league_id,
        player_number=player.player_number,
        full_name=player.full_name,
        photo_url=player.photo_url,
        age=player.age,
        city=player.city,
        batting_style=player.batting_style,
        bowling_style=player.bowling_style,
        playing_role=player.playing_role,
        specialties=player.specialties,
        previous_teams=player.previous_teams,
        experience=player.experience,
        category=player.category,
        base_price=player.base_price,
        registration_status=player.registration_status,
        matches_played=player.matches_played,
        total_runs=player.total_runs,
        total_wickets=player.total_wickets,
        fielding_dismissals=player.fielding_dismissals,
        highest_score=player.highest_score,
        best_bowling=player.best_bowling,
        major_tournaments_won=player.major_tournaments_won,
        career_achievements=player.career_achievements,
        career_bio=player.career_bio,
        auction_status=player.auction_status,
        sold_price=player.sold_price,
        team_id=player.team_id,
        team_name=tm.name if tm else None,
        team_short_code=tm.short_code if tm else None,
        team_color=tm.color if tm else None,
        auction_round=player.auction_round,
        created_at=player.created_at,
    )


def _sync_session_queue_if_idle(db: Session, league_id: int) -> None:
    session = db.scalar(select(AuctionSession).where(AuctionSession.league_id == league_id))
    if not session or session.status != "not_started":
        return
    pool_ids = [
        p.id
        for p in db.scalars(
            select(Player)
            .where(
                Player.league_id == league_id,
                Player.registration_status == "approved",
                Player.auction_status == "pool",
            )
            .order_by(asc(Player.player_number), asc(Player.id))
        ).all()
    ]
    session.queue_json = json.dumps(pool_ids)
    session.queue_index = 0
    session.current_player_id = pool_ids[0] if pool_ids else None


def _build_player_model(league: League, payload: PlayerCreate, player_number: int, reg_status: str) -> Player:
    specs = [s.strip() for s in payload.specialties if s.strip()] or [payload.playing_role.strip() or "All-Rounder"]
    return Player(
        league_id=league.id,
        player_number=player_number,
        full_name=payload.full_name.strip(),
        age=payload.age,
        city=payload.city.strip(),
        batting_style=payload.batting_style.strip(),
        bowling_style=payload.bowling_style.strip(),
        playing_role=payload.playing_role.strip() or specs[0],
        specialties_json=json.dumps(specs),
        previous_teams=payload.previous_teams.strip(),
        experience=payload.experience.strip(),
        category=payload.category.strip() or specs[0],
        base_price=payload.base_price or league.base_price,
        registration_status=reg_status,
        matches_played=payload.matches_played,
        total_runs=payload.total_runs,
        total_wickets=payload.total_wickets,
        fielding_dismissals=payload.fielding_dismissals,
        highest_score=payload.highest_score.strip(),
        best_bowling=payload.best_bowling.strip(),
        major_tournaments_won=payload.major_tournaments_won.strip(),
        career_achievements=payload.career_achievements.strip(),
        career_bio=payload.career_bio.strip(),
        auction_status="pool",
    )


@router.get("", response_model=list[PlayerOut])
def list_players(
    league_id: int | None = None,
    auction_status: str | None = None,
    registration_status: str | None = None,
    playing_role: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(Player).order_by(asc(Player.league_id), asc(Player.player_number), asc(Player.id))
    if league_id is not None:
        stmt = stmt.where(Player.league_id == league_id)
    if auction_status:
        stmt = stmt.where(Player.auction_status == auction_status)
    if registration_status:
        stmt = stmt.where(Player.registration_status == registration_status)
    if playing_role:
        stmt = stmt.where(Player.playing_role == playing_role)
    players = db.scalars(stmt).all()
    if search:
        q = search.strip().lower()
        players = [
            p
            for p in players
            if q in p.full_name.lower()
            or q in p.city.lower()
            or q in p.playing_role.lower()
            or q in " ".join(p.specialties).lower()
            or q in p.major_tournaments_won.lower()
        ]
    teams = db.scalars(select(Team)).all()
    team_map = {t.id: t for t in teams}
    return [_serialize_player(db, p, team_map) for p in players]


@router.get("/{player_id}", response_model=PlayerOut)
def get_player(player_id: int, db: Session = Depends(get_db)):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found.")
    return _serialize_player(db, player)


@router.get("/{player_id}/resume.pdf")
def download_player_resume(player_id: int, db: Session = Depends(get_db)):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found.")
    league = db.get(League, player.league_id)
    team = db.get(Team, player.team_id) if player.team_id else None
    pdf_bytes = generate_player_resume_pdf(player, league, team)
    slug = "".join(ch.lower() if ch.isalnum() else "_" for ch in player.full_name).strip("_") or "player"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{slug}_career_resume.pdf"'},
    )


@router.post("/apply", response_model=PlayerOut, status_code=status.HTTP_201_CREATED)
def apply_player_registration(payload: PlayerCreate, db: Session = Depends(get_db)):
    """Public/player self-registration endpoint capturing full cricket credentials."""
    league = db.get(League, payload.league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    if league.status == "completed":
        raise HTTPException(status_code=400, detail="This league auction has already completed.")

    existing_count = db.query(Player).filter(Player.league_id == league.id).count()
    player = _build_player_model(
        league,
        payload,
        player_number=payload.player_number or (existing_count + 1),
        reg_status="pending",
    )
    db.add(player)
    db.commit()
    db.refresh(player)
    return _serialize_player(db, player)


@router.post("", response_model=PlayerOut, status_code=status.HTTP_201_CREATED)
def create_player(
    payload: PlayerCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    league = db.get(League, payload.league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    if current_user.role == UserRole.LEAGUE_ORGANISER.value and league.organiser_id not in (None, current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to add players to this league.")

    existing_count = db.query(Player).filter(Player.league_id == league.id).count()
    player = _build_player_model(
        league,
        payload,
        player_number=payload.player_number or (existing_count + 1),
        reg_status=payload.registration_status or "approved",
    )
    db.add(player)
    db.flush()
    _sync_session_queue_if_idle(db, league.id)
    db.commit()
    db.refresh(player)
    return _serialize_player(db, player)


@router.patch("/{player_id}", response_model=PlayerOut)
def update_player(
    player_id: int,
    payload: PlayerUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found.")
    data = payload.model_dump(exclude_unset=True)
    if "specialties" in data and data["specialties"] is not None:
        specs = [s.strip() for s in data.pop("specialties") if s.strip()]
        player.specialties_json = json.dumps(specs or [player.playing_role])
    for k, v in data.items():
        setattr(player, k, v)
    _sync_session_queue_if_idle(db, player.league_id)
    db.commit()
    db.refresh(player)
    return _serialize_player(db, player)


@router.post("/{player_id}/approve", response_model=PlayerOut)
def approve_player_registration(
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found.")
    player.registration_status = "approved"
    _sync_session_queue_if_idle(db, player.league_id)
    db.commit()
    db.refresh(player)
    return _serialize_player(db, player)


@router.delete("/{player_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_player(
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found.")
    if player.auction_status in ("sold", "icon"):
        raise HTTPException(status_code=400, detail="Cannot delete a player already sold or assigned as icon.")
    lid = player.league_id
    db.delete(player)
    db.flush()
    _sync_session_queue_if_idle(db, lid)
    db.commit()


@router.post("/{player_id}/photo", response_model=PlayerOut)
async def upload_player_photo(
    player_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Upload player headshot (open for self-registered pending profiles or authorised staff)."""
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found.")
    ext = Path(file.filename or "photo.jpg").suffix.lower() or ".jpg"
    if ext not in {".png", ".jpg", ".jpeg", ".webp"}:
        raise HTTPException(status_code=400, detail="Unsupported image format.")
    filename = f"player_{player_id}_{secrets.token_hex(6)}{ext}"
    dest = settings.UPLOAD_DIR / "players" / filename
    dest.write_bytes(await file.read())
    player.photo_url = f"/uploads/players/{filename}"
    db.commit()
    db.refresh(player)
    return _serialize_player(db, player)


@router.post("/import/{league_id}")
async def import_players(
    league_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER)),
):
    league = db.get(League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")

    raw = await file.read()
    filename = (file.filename or "").lower()
    rows: list[dict] = []

    if filename.endswith(".csv"):
        text = raw.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        rows = [dict(r) for r in reader]
    elif filename.endswith(".xlsx"):
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
        ws = wb.active
        data = list(ws.iter_rows(values_only=True))
        if data:
            headers = [str(h or "").strip() for h in data[0]]
            for row_vals in data[1:]:
                if any(row_vals):
                    rows.append({headers[i]: row_vals[i] for i in range(min(len(headers), len(row_vals)))})
    else:
        raise HTTPException(status_code=400, detail="Upload a .csv or .xlsx file.")

    existing_count = db.query(Player).filter(Player.league_id == league.id).count()
    imported = 0

    def _to_int(val, default=0):
        try:
            return max(0, int(float(val)))
        except (TypeError, ValueError):
            return default

    for row in rows:
        norm = {str(k).strip().lower().replace(" ", "_"): v for k, v in row.items() if k is not None}
        name = str(norm.get("full_name") or norm.get("name") or norm.get("player_name") or "").strip()
        if not name:
            continue
        age_raw = norm.get("age")
        age = int(age_raw) if str(age_raw).strip().isdigit() else None
        base_raw = norm.get("base_price")
        base_price = int(float(base_raw)) if base_raw not in (None, "") else league.base_price
        role = str(norm.get("playing_role") or norm.get("role") or "All-Rounder").strip()
        specs_raw = str(norm.get("specialties") or "").strip()
        specs = [s.strip() for s in specs_raw.split(",") if s.strip()] if specs_raw else [role]

        p = Player(
            league_id=league.id,
            player_number=existing_count + imported + 1,
            full_name=name,
            age=age,
            city=str(norm.get("city") or "").strip(),
            batting_style=str(norm.get("batting_style") or "Right-hand Bat").strip(),
            bowling_style=str(norm.get("bowling_style") or "Right-arm Medium").strip(),
            playing_role=role,
            specialties_json=json.dumps(specs),
            previous_teams=str(norm.get("previous_teams") or "").strip(),
            experience=str(norm.get("experience") or "3 Seasons").strip(),
            category=str(norm.get("category") or role).strip(),
            base_price=base_price,
            matches_played=_to_int(norm.get("matches_played") or norm.get("matches"), 0),
            total_runs=_to_int(norm.get("total_runs") or norm.get("runs"), 0),
            total_wickets=_to_int(norm.get("total_wickets") or norm.get("wickets"), 0),
            fielding_dismissals=_to_int(norm.get("fielding_dismissals") or norm.get("catches"), 0),
            highest_score=str(norm.get("highest_score") or "").strip(),
            best_bowling=str(norm.get("best_bowling") or "").strip(),
            major_tournaments_won=str(norm.get("major_tournaments_won") or norm.get("tournaments_won") or "").strip(),
            career_achievements=str(norm.get("career_achievements") or norm.get("achievements") or "").strip(),
            career_bio=str(norm.get("career_bio") or norm.get("bio") or "").strip(),
            registration_status="approved",
            auction_status="pool",
        )
        db.add(p)
        imported += 1

    db.flush()
    _sync_session_queue_if_idle(db, league.id)
    db.commit()
    return {"imported": imported, "league_id": league.id}
