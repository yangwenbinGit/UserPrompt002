from fastapi import FastAPI, Depends, HTTPException, status, WebSocket, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError, OperationalError
from contextlib import asynccontextmanager
import asyncio
import redis.asyncio as redis
import logging

from app.config import settings
from app.models import Base, User
from app.dependencies import (
    get_db, get_password_hash, verify_password, create_access_token,
    get_redis, get_redis_client, logger
)
from app.api import trade, account
from app.services.price_generator import PriceGenerator
from app.services.websocket_manager import manager

price_generator: PriceGenerator = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global price_generator
    
    logger.info("Starting application...")
    
    try:
        from app.dependencies import engine
        logger.info(f"Creating database tables...")
        Base.metadata.create_all(bind=engine)
        logger.info("Database tables created successfully")
    except Exception as e:
        logger.error(f"Failed to create database tables: {e}")
        raise
    
    try:
        redis_client = await get_redis_client()
        await redis_client.ping()
        logger.info("Redis connection established")
    except Exception as e:
        logger.error(f"Failed to connect to Redis: {e}")
        raise
    
    price_generator = PriceGenerator(redis_client)
    
    price_task = asyncio.create_task(price_generator.run())
    await manager.start_listener()
    
    logger.info("Application started successfully")
    
    yield
    
    logger.info("Shutting down application...")
    
    price_generator.stop()
    price_task.cancel()
    try:
        await price_task
    except asyncio.CancelledError:
        pass
    
    await manager.stop_listener()


app = FastAPI(
    title="股票行情模拟系统",
    description="实时股票行情和模拟交易系统",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc)}
    )


app.include_router(trade.router, prefix="/api/trade", tags=["交易"])
app.include_router(account.router, prefix="/api", tags=["账户"])

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/login")


@app.post("/api/register")
async def register(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    logger.info(f"Registration attempt for username: {form_data.username}")
    
    if not form_data.username or not form_data.password:
        logger.warning("Registration failed: empty username or password")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="用户名和密码不能为空"
        )
    
    try:
        hashed_password = get_password_hash(form_data.password)
        user = User(
            username=form_data.username,
            hashed_password=hashed_password,
            balance=settings.INITIAL_BALANCE
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        
        logger.info(f"User registered successfully: {form_data.username} (id={user.id})")
        
        access_token = create_access_token(data={"sub": str(user.id)})
        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user_id": user.id,
            "username": user.username
        }
    except IntegrityError:
        db.rollback()
        logger.warning(f"Registration failed: username already exists - {form_data.username}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="用户名已存在"
        )
    except OperationalError as e:
        db.rollback()
        logger.error(f"Database error during registration: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"数据库错误: {str(e)}"
        )
    except Exception as e:
        db.rollback()
        logger.error(f"Unexpected error during registration: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"注册失败: {str(e)}"
        )


@app.post("/api/login")
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    logger.info(f"Login attempt for username: {form_data.username}")
    
    try:
        user = db.query(User).filter(User.username == form_data.username).first()
        if not user:
            logger.warning(f"Login failed: user not found - {form_data.username}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="用户名或密码错误",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        if not verify_password(form_data.password, user.hashed_password):
            logger.warning(f"Login failed: wrong password - {form_data.username}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="用户名或密码错误",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        logger.info(f"User logged in successfully: {form_data.username}")
        
        access_token = create_access_token(data={"sub": str(user.id)})
        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user_id": user.id,
            "username": user.username
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Unexpected error during login: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"登录失败: {str(e)}"
        )


@app.get("/api/stocks")
async def get_stocks(redis_client: redis.Redis = Depends(get_redis)):
    stocks = []
    for symbol in settings.STOCK_SYMBOLS:
        try:
            price = await redis_client.get(f"stock:{symbol}")
            if price:
                price = float(price)
            else:
                price = settings.DEFAULT_STOCK_PRICE
            stocks.append({"symbol": symbol, "price": price})
        except Exception as e:
            logger.error(f"Error getting price for {symbol}: {e}")
            stocks.append({"symbol": symbol, "price": settings.DEFAULT_STOCK_PRICE})
    return stocks


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except Exception:
        pass
    finally:
        manager.disconnect(websocket)
