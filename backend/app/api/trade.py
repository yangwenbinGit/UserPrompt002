from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
import redis.asyncio as redis
from datetime import datetime
from enum import Enum

from app.dependencies import get_db, get_redis, get_current_user
from app.models import User, Holding, Order, OrderType, OrderStatus
from app.config import settings

router = APIRouter()


class ErrorCode(str, Enum):
    INSUFFICIENT_BALANCE = "INSUFFICIENT_BALANCE"
    INSUFFICIENT_QUANTITY = "INSUFFICIENT_QUANTITY"
    INVALID_QUANTITY = "INVALID_QUANTITY"
    INVALID_SYMBOL = "INVALID_SYMBOL"


class TradeRequest(BaseModel):
    symbol: str
    quantity: int


class TradeResponse(BaseModel):
    success: bool
    message: str
    order_id: Optional[int] = None
    error_code: Optional[str] = None


async def get_stock_price(redis_client: redis.Redis, symbol: str) -> float:
    if symbol not in settings.STOCK_SYMBOLS:
        raise ValueError(f"无效的股票代码: {symbol}")
    
    price = await redis_client.get(f"stock:{symbol}")
    if price:
        return float(price)
    return settings.DEFAULT_STOCK_PRICE


@router.post("/buy", response_model=TradeResponse)
async def buy_stock(
    request: TradeRequest,
    db: Session = Depends(get_db),
    redis_client: redis.Redis = Depends(get_redis),
    current_user: User = Depends(get_current_user)
):
    if request.quantity <= 0:
        return TradeResponse(
            success=False,
            message="数量必须大于0",
            error_code=ErrorCode.INVALID_QUANTITY.value
        )

    if request.symbol not in settings.STOCK_SYMBOLS:
        return TradeResponse(
            success=False,
            message="无效的股票代码",
            error_code=ErrorCode.INVALID_SYMBOL.value
        )

    try:
        price = await get_stock_price(redis_client, request.symbol)
    except ValueError:
        return TradeResponse(
            success=False,
            message="无效的股票代码",
            error_code=ErrorCode.INVALID_SYMBOL.value
        )
    
    total_cost = price * request.quantity

    try:
        db.execute("BEGIN")
        
        user = db.query(User).filter(User.id == current_user.id).with_for_update().first()
        
        if user.balance < total_cost:
            db.execute("ROLLBACK")
            return TradeResponse(
                success=False,
                message=f"余额不足。需要: ¥{total_cost:.2f}, 可用: ¥{user.balance:.2f}",
                error_code=ErrorCode.INSUFFICIENT_BALANCE.value
            )

        user.balance -= total_cost

        holding = db.query(Holding).filter(
            Holding.user_id == current_user.id,
            Holding.symbol == request.symbol
        ).with_for_update().first()

        if holding:
            holding.quantity += request.quantity
        else:
            holding = Holding(
                user_id=current_user.id,
                symbol=request.symbol,
                quantity=request.quantity
            )
            db.add(holding)

        order = Order(
            user_id=current_user.id,
            symbol=request.symbol,
            order_type=OrderType.BUY,
            price=price,
            quantity=request.quantity,
            status=OrderStatus.FILLED
        )
        db.add(order)
        db.commit()
        db.refresh(order)

        return TradeResponse(
            success=True,
            message=f"成功买入 {request.quantity} 股 {request.symbol}，价格 ¥{price:.2f}",
            order_id=order.id
        )
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail={"success": False, "message": str(e)}
        )


@router.post("/sell", response_model=TradeResponse)
async def sell_stock(
    request: TradeRequest,
    db: Session = Depends(get_db),
    redis_client: redis.Redis = Depends(get_redis),
    current_user: User = Depends(get_current_user)
):
    if request.quantity <= 0:
        return TradeResponse(
            success=False,
            message="数量必须大于0",
            error_code=ErrorCode.INVALID_QUANTITY.value
        )

    if request.symbol not in settings.STOCK_SYMBOLS:
        return TradeResponse(
            success=False,
            message="无效的股票代码",
            error_code=ErrorCode.INVALID_SYMBOL.value
        )

    try:
        price = await get_stock_price(redis_client, request.symbol)
    except ValueError:
        return TradeResponse(
            success=False,
            message="无效的股票代码",
            error_code=ErrorCode.INVALID_SYMBOL.value
        )
    
    total_value = price * request.quantity

    try:
        db.execute("BEGIN")

        holding = db.query(Holding).filter(
            Holding.user_id == current_user.id,
            Holding.symbol == request.symbol
        ).with_for_update().first()

        if not holding or holding.quantity < request.quantity:
            current_quantity = holding.quantity if holding else 0
            db.execute("ROLLBACK")
            return TradeResponse(
                success=False,
                message=f"持仓数量不足。需要: {request.quantity} 股, 可用: {current_quantity} 股",
                error_code=ErrorCode.INSUFFICIENT_QUANTITY.value
            )

        holding.quantity -= request.quantity

        user = db.query(User).filter(User.id == current_user.id).with_for_update().first()
        user.balance += total_value

        if holding.quantity == 0:
            db.delete(holding)

        order = Order(
            user_id=current_user.id,
            symbol=request.symbol,
            order_type=OrderType.SELL,
            price=price,
            quantity=request.quantity,
            status=OrderStatus.FILLED
        )
        db.add(order)
        db.commit()
        db.refresh(order)

        return TradeResponse(
            success=True,
            message=f"成功卖出 {request.quantity} 股 {request.symbol}，价格 ¥{price:.2f}",
            order_id=order.id
        )
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail={"success": False, "message": str(e)}
        )
