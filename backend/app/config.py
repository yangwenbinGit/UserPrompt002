from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://user:password@db:5432/trading"
    REDIS_URL: str = "redis://redis:6379/0"
    SECRET_KEY: str = "your-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    INITIAL_BALANCE: float = 100000.0
    DEFAULT_STOCK_PRICE: float = 100.0
    PRICE_UPDATE_INTERVAL: int = 2
    STOCK_SYMBOLS: List[str] = [
        "AAPL", "GOOGL", "MSFT", "AMZN", "TSLA",
        "META", "NVDA", "JPM", "V", "WMT"
    ]

    class Config:
        env_file = ".env"


settings = Settings()
