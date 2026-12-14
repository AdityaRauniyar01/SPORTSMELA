import asyncio
from collections import defaultdict
from fastapi import WebSocket


class AuctionConnectionManager:
    """Tracks WebSocket connections grouped by league_id for real-time broadcast."""

    def __init__(self) -> None:
        self._rooms: dict[int, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, league_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._rooms[league_id].add(websocket)

    async def disconnect(self, league_id: int, websocket: WebSocket) -> None:
        async with self._lock:
            room = self._rooms.get(league_id)
            if room and websocket in room:
                room.discard(websocket)
                if not room:
                    self._rooms.pop(league_id, None)

    async def broadcast(self, league_id: int, payload: dict) -> None:
        async with self._lock:
            targets = list(self._rooms.get(league_id, set()))
        if not targets:
            return
        dead: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        if dead:
            async with self._lock:
                room = self._rooms.get(league_id)
                if room:
                    for ws in dead:
                        room.discard(ws)


ws_manager = AuctionConnectionManager()
