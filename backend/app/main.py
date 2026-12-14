from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.routers import admin, auction, auth, leagues, players, reports, teams
from app.services.auction_engine import auction_engine
from app.services.seed import backfill_player_career_stats, seed_demo_data


def _ensure_player_career_columns() -> None:
    """Safely add new career-credential columns on existing databases without data loss."""
    inspector = inspect(engine)
    if "players" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("players")}
    column_defs = {
        "specialties_json": "TEXT NOT NULL DEFAULT '[\"All-Rounder\"]'",
        "matches_played": "INTEGER NOT NULL DEFAULT 0",
        "total_runs": "INTEGER NOT NULL DEFAULT 0",
        "total_wickets": "INTEGER NOT NULL DEFAULT 0",
        "fielding_dismissals": "INTEGER NOT NULL DEFAULT 0",
        "highest_score": "VARCHAR(24) NOT NULL DEFAULT ''",
        "best_bowling": "VARCHAR(24) NOT NULL DEFAULT ''",
        "major_tournaments_won": "TEXT NOT NULL DEFAULT ''",
        "career_achievements": "TEXT NOT NULL DEFAULT ''",
        "career_bio": "TEXT NOT NULL DEFAULT ''",
    }
    with engine.begin() as conn:
        for col_name, col_ddl in column_defs.items():
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE players ADD COLUMN {col_name} {col_ddl}"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_player_career_columns()
    with SessionLocal() as db:
        seed_demo_data(db)
        backfill_player_career_stats(db)
    auction_engine.start_ticker()
    try:
        yield
    finally:
        await auction_engine.stop_ticker()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(settings.UPLOAD_DIR)), name="uploads")

app.include_router(auth.router, prefix=settings.API_PREFIX)
app.include_router(leagues.router, prefix=settings.API_PREFIX)
app.include_router(teams.router, prefix=settings.API_PREFIX)
app.include_router(players.router, prefix=settings.API_PREFIX)
app.include_router(reports.router, prefix=settings.API_PREFIX)
app.include_router(admin.router, prefix=settings.API_PREFIX)
app.include_router(auction.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "sportsmela-api"}


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith(("api", "ws", "uploads")):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
