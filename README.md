# SPORTSMELA — Tennis Ball Cricket Auction & Sports Management Platform

Full-stack web application built with **React + TypeScript + Tailwind CSS** (frontend) and **Python + FastAPI + SQLAlchemy + WebSockets** (backend), designed for PostgreSQL in production with local SQLite fallback for zero-friction development.

## Architecture

- `backend/app/core/`: Configuration (`config.py`), SQLAlchemy engine/sessions (`database.py`), PBKDF2-SHA256 + JWT RBAC security (`security.py`).
- `backend/app/models/`: Normalized relational models (`User`, `League`, `Team`, `Player`, `AuctionSession`, `Bid`, `AuctionLog`).
- `backend/app/services/auction_engine.py`: Per-league async-locked, transaction-safe auction rule engine (bid increment tiers, icon reserve calculation, max bid caps, undo, sold/unsold, safe previous player, re-auction rounds, server countdown loop).
- `backend/app/services/ws_manager.py`: Real-time room-based WebSocket broadcast manager (`/ws/auction/{league_id}`).
- `backend/app/services/reports.py`: Post-auction analytics, CSV export, and FPDF2 PDF generation.
- `backend/app/services/seed.py`: Seeds all 5 RBAC role accounts + **TBCCL Season 3** (5 teams, ₹50,000 purse, ₹2,000 base price, 2 icon players/team at ₹10,000 min, 14 players) + upcoming **Purvanchal Premier Tennis League** + completed **NCR Night Turf Cup Season 2**.
- `frontend/src/components/BroadcastStage.tsx`: Broadcast-grade dark navy & gold live auction stage with animated bid counter, Going Once / Going Twice / Final Call countdown, hexagonal team shields, squad drawer, ticker, and SOLD/UNSOLD confetti overlays.
- `frontend/src/components/AuctionControlPanel.tsx`: Keyboard-accelerated auctioneer control deck (`S`, `U`, `N`, `P`, `Z`, `1–9`).

## Running Locally

### 1. Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Vite + React + TypeScript)
```powershell
cd frontend
npm run dev
```

### 3. PostgreSQL (Optional via Docker Compose)
```powershell
docker compose up -d
# Set DATABASE_URL=postgresql+psycopg://sportsmela:sportsmela_secret@localhost:5432/sportsmela in backend/.env
```

## Demo Accounts
- **Super Admin**: `admin@sportsmela.in` / `Admin@123`
- **League Organiser**: `organiser@sportsmela.in` / `Organiser@123`
- **Auctioneer**: `auctioneer@sportsmela.in` / `Auctioneer@123`
- **Team Owner (Gorakhpur)**: `owner@sportsmela.in` / `Owner@123`
- **Spectator**: `spectator@sportsmela.in` / `Spectator@123`
