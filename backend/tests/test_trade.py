import pytest
import asyncio
from httpx import AsyncClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from unittest.mock import patch, AsyncMock, MagicMock

from app.main import app
from app.models import Base, User, Holding, Order
from app.dependencies import get_db, get_redis
from app.config import settings


DATABASE_URL = "sqlite:///:memory:"


@pytest.fixture
def db_engine():
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db_session(db_engine):
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=db_engine)
    db = TestingSessionLocal()
    
    user = User(
        username="testuser",
        hashed_password="$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/XWQqE2pP.Y8S0S/6",
        balance=100000.0
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    
    yield db, user
    db.close()


@pytest.fixture
async def mock_redis():
    mock = AsyncMock()
    
    price_map = {}
    
    async def mock_get(key):
        if key.startswith("stock:"):
            symbol = key.split(":")[1]
            price = price_map.get(symbol, 100.0)
            return f"{price}".encode()
        return None
    
    async def mock_set(key, value):
        if key.startswith("stock:"):
            symbol = key.split(":")[1]
            price_map[symbol] = float(value)
    
    mock.get = mock_get
    mock.set = mock_set
    mock.publish = AsyncMock()
    yield mock


@pytest.fixture
async def test_client(db_session, mock_redis):
    db, user = db_session
    
    async def override_get_db():
        yield db
    
    async def override_get_redis():
        yield mock_redis
    
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_redis] = override_get_redis
    
    async with AsyncClient(app=app, base_url="http://test") as client:
        login_response = await client.post(
            "/api/login",
            data={"username": "testuser", "password": "testpassword"}
        )
        token = login_response.json()["access_token"]
        client.headers.update({"Authorization": f"Bearer {token}"})
        
        yield client
    
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_buy_success(test_client, db_session):
    db, user = db_session
    
    response = await test_client.post(
        "/api/trade/buy",
        json={"symbol": "AAPL", "quantity": 10}
    )
    
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert "成功买入" in data["message"]
    
    db.refresh(user)
    assert user.balance == 100000.0 - (100.0 * 10)
    
    holding = db.query(Holding).filter(
        Holding.user_id == user.id,
        Holding.symbol == "AAPL"
    ).first()
    assert holding is not None
    assert holding.quantity == 10
    
    order = db.query(Order).filter(Order.user_id == user.id).first()
    assert order is not None
    assert order.symbol == "AAPL"
    assert order.quantity == 10


@pytest.mark.asyncio
async def test_buy_insufficient_balance(test_client, db_session):
    db, user = db_session
    
    response = await test_client.post(
        "/api/trade/buy",
        json={"symbol": "AAPL", "quantity": 2000}
    )
    
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is False
    assert data["error_code"] == "INSUFFICIENT_BALANCE"
    
    db.refresh(user)
    assert user.balance == 100000.0
    
    holding = db.query(Holding).filter(
        Holding.user_id == user.id,
        Holding.symbol == "AAPL"
    ).first()
    assert holding is None


@pytest.mark.asyncio
async def test_concurrent_buy_locking(test_client, db_session, mock_redis):
    db, user = db_session
    
    async def make_buy_request(client, quantity):
        return await client.post(
            "/api/trade/buy",
            json={"symbol": "AAPL", "quantity": quantity}
        )
    
    quantities = [600, 500]
    tasks = [make_buy_request(test_client, q) for q in quantities]
    responses = await asyncio.gather(*tasks)
    
    success_count = sum(1 for r in responses if r.json()["success"])
    fail_count = sum(1 for r in responses if not r.json()["success"])
    
    assert success_count == 1
    assert fail_count == 1
    
    db.refresh(user)
    expected_balance = 100000.0 - (100.0 * 600)
    assert user.balance == expected_balance
    
    holding = db.query(Holding).filter(
        Holding.user_id == user.id,
        Holding.symbol == "AAPL"
    ).first()
    assert holding.quantity == 600


@pytest.mark.asyncio
async def test_sell_success(test_client, db_session):
    db, user = db_session
    
    holding = Holding(user_id=user.id, symbol="AAPL", quantity=10)
    db.add(holding)
    db.commit()
    
    response = await test_client.post(
        "/api/trade/sell",
        json={"symbol": "AAPL", "quantity": 5}
    )
    
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    
    db.refresh(user)
    assert user.balance == 100000.0 + (100.0 * 5)
    
    db.refresh(holding)
    assert holding.quantity == 5


@pytest.mark.asyncio
async def test_sell_insufficient_quantity(test_client, db_session):
    db, user = db_session
    
    response = await test_client.post(
        "/api/trade/sell",
        json={"symbol": "AAPL", "quantity": 10}
    )
    
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is False
    assert data["error_code"] == "INSUFFICIENT_QUANTITY"


@pytest.mark.asyncio
async def test_get_account(test_client, db_session):
    db, user = db_session
    
    holding1 = Holding(user_id=user.id, symbol="AAPL", quantity=10)
    holding2 = Holding(user_id=user.id, symbol="GOOGL", quantity=5)
    db.add_all([holding1, holding2])
    db.commit()
    
    response = await test_client.get("/api/account")
    
    assert response.status_code == 200
    data = response.json()
    assert data["balance"] == 100000.0
    assert len(data["holdings"]) == 2
    symbols = [h["symbol"] for h in data["holdings"]]
    assert "AAPL" in symbols
    assert "GOOGL" in symbols


@pytest.mark.asyncio
async def test_get_orders(test_client, db_session):
    db, user = db_session
    
    order = Order(
        user_id=user.id,
        symbol="AAPL",
        order_type="buy",
        price=100.0,
        quantity=10,
        status="filled"
    )
    db.add(order)
    db.commit()
    
    response = await test_client.get("/api/orders?page=1&page_size=10")
    
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert len(data["orders"]) == 1
    assert data["orders"][0]["symbol"] == "AAPL"
