from typing import Set
from fastapi import WebSocket
import redis.asyncio as redis
import asyncio
from app.config import settings


class WebSocketManager:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
        self.redis_client = None
        self.pubsub = None
        self.listener_task = None

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)

    async def broadcast(self, message: str):
        disconnected = set()
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                disconnected.add(connection)
        
        for conn in disconnected:
            self.disconnect(conn)

    async def start_listener(self):
        self.redis_client = redis.from_url(settings.REDIS_URL)
        self.pubsub = self.redis_client.pubsub()
        await self.pubsub.subscribe("stock_prices")
        
        self.listener_task = asyncio.create_task(self._listen())

    async def _listen(self):
        try:
            async for message in self.pubsub.listen():
                if message["type"] == "message":
                    data = message["data"].decode("utf-8")
                    asyncio.create_task(self.broadcast(data))
        except Exception as e:
            print(f"WebSocket listener error: {e}")

    async def stop_listener(self):
        if self.listener_task:
            self.listener_task.cancel()
            try:
                await self.listener_task
            except asyncio.CancelledError:
                pass
        
        if self.pubsub:
            await self.pubsub.unsubscribe("stock_prices")
            await self.pubsub.close()
        
        if self.redis_client:
            await self.redis_client.close()


manager = WebSocketManager()
