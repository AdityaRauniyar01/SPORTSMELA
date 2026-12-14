from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.security import require_roles
from app.models import League, User, UserRole
from app.schemas import AuctionSettingsUpdate, IconAssignRequest, PlaceBidRequest
from app.services.auction_engine import auction_engine
from app.services.ws_manager import ws_manager


router = APIRouter(tags=["Auction"])


def _verify_auction_control(user: User, league: League | None) -> None:
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")
    if user.role == UserRole.SUPER_ADMIN.value:
        return
    if user.role == UserRole.LEAGUE_ORGANISER.value and league.organiser_id in (None, user.id):
        return
    if user.role == UserRole.AUCTIONEER.value and league.auctioneer_id in (None, user.id):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have auction control access for this league.",
    )


@router.get("/api/auction/{league_id}/state")
def get_auction_state(league_id: int, db: Session = Depends(get_db)):
    return auction_engine.build_snapshot(db, league_id)


@router.post("/api/auction/{league_id}/start")
async def start_auction(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.start_auction(db, league_id)


@router.post("/api/auction/{league_id}/pause")
async def pause_auction(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.pause_or_resume(db, league_id)


@router.post("/api/auction/{league_id}/bid")
async def place_bid(
    league_id: int,
    payload: PlaceBidRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.place_bid(db, league_id, payload.team_id, user.id)


@router.post("/api/auction/{league_id}/undo")
async def undo_bid(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.undo_bid(db, league_id)


@router.post("/api/auction/{league_id}/sold")
async def mark_sold(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.mark_sold(db, league_id)


@router.post("/api/auction/{league_id}/unsold")
async def mark_unsold(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.mark_unsold(db, league_id)


@router.post("/api/auction/{league_id}/next")
async def next_player(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.next_player(db, league_id)


@router.post("/api/auction/{league_id}/previous")
async def previous_player(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.previous_player_safe(db, league_id)


@router.post("/api/auction/{league_id}/skip")
async def skip_player(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.skip_player(db, league_id)


@router.post("/api/auction/{league_id}/reauction")
async def reauction_unsold(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.reauction_unsold(db, league_id)


@router.post("/api/auction/{league_id}/icon")
async def assign_icon(
    league_id: int,
    payload: IconAssignRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.assign_icon(db, league_id, payload.team_id, payload.player_id)


@router.patch("/api/auction/{league_id}/settings")
async def update_auction_settings(
    league_id: int,
    payload: AuctionSettingsUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.update_settings(
        db,
        league_id,
        accelerated_mode=payload.accelerated_mode,
        auto_next=payload.auto_next,
        icon_selection_mode=payload.icon_selection_mode,
    )


@router.post("/api/auction/{league_id}/reset")
async def reset_auction(
    league_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.LEAGUE_ORGANISER, UserRole.AUCTIONEER)),
):
    _verify_auction_control(user, db.get(League, league_id))
    return await auction_engine.reset_demo_auction(db, league_id)


@router.websocket("/ws/auction/{league_id}")
async def auction_websocket(websocket: WebSocket, league_id: int):
    await ws_manager.connect(league_id, websocket)
    try:
        with SessionLocal() as db:
            snapshot = auction_engine.build_snapshot(db, league_id)
        await websocket.send_json({"type": "state", "data": snapshot})
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await ws_manager.disconnect(league_id, websocket)
    except Exception:
        await ws_manager.disconnect(league_id, websocket)
