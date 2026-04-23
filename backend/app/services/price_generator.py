import asyncio
import random
import json
from typing import Dict
from datetime import datetime
import redis.asyncio as redis

from app.config import settings


class PriceGenerator:
    def __init__(self, redis_client: redis.Redis):
        self.redis_client = redis_client
        self.stock_prices: Dict[str, float] = {}
        self.running = False

    async def initialize_prices(self):
        for symbol in settings.STOCK_SYMBOLS:
            cached = await self.redis_client.get(f"stock:{symbol}")
            if cached:
                self.stock_prices[symbol] = float(cached)
            else:
                self.stock_prices[symbol] = settings.DEFAULT_STOCK_PRICE
                await self.redis_client.set(f"stock:{symbol}", self.stock_prices[symbol])

    def generate_change(self, current_price: float) -> float:
        volatility = 0.02
        change_percent = random.uniform(-volatility, volatility)
        new_price = current_price * (1 + change_percent)
        new_price = round(max(new_price, 1.0), 2)
        return new_price

    async def update_prices(self):
        messages = []
        
        for symbol in settings.STOCK_SYMBOLS:
            current_price = self.stock_prices.get(symbol, settings.DEFAULT_STOCK_PRICE)
            new_price = self.generate_change(current_price)
            price_change = new_price - current_price
            percent_change = (price_change / current_price) * 100 if current_price > 0 else 0
            
            self.stock_prices[symbol] = new_price
            await self.redis_client.set(f"stock:{symbol}", new_price)

            message = json.dumps({
                "symbol": symbol,
                "price": new_price,
                "change": round(price_change, 2),
                "change_percent": round(percent_change, 2),
                "timestamp": datetime.utcnow().isoformat()
            })
            messages.append(message)

        for message in messages:
            await self.redis_client.publish("stock_prices", message)

    async def run(self):
        self.running = True
        await self.initialize_prices()
        while self.running:
            try:
                await self.update_prices()
            except Exception as e:
                print(f"Price generator error: {e}")
            await asyncio.sleep(settings.PRICE_UPDATE_INTERVAL)

    def stop(self):
        self.running = False
