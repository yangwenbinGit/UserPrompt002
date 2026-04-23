from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

from app.dependencies import get_db, get_current_user
from app.models import User, Holding, Order, OrderType, OrderStatus

router = APIRouter()


class HoldingResponse(BaseModel):
    symbol: str
    quantity: int


class AccountResponse(BaseModel):
    balance: float
    holdings: List[HoldingResponse]


class OrderResponse(BaseModel):
    id: int
    symbol: str
    order_type: str
    price: float
    quantity: int
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class OrdersListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    orders: List[OrderResponse]


@router.get("/account", response_model=AccountResponse)
async def get_account(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    holdings = db.query(Holding).filter(
        Holding.user_id == current_user.id,
        Holding.quantity > 0
    ).all()

    return AccountResponse(
        balance=current_user.balance,
        holdings=[HoldingResponse(symbol=h.symbol, quantity=h.quantity) for h in holdings]
    )


@router.get("/orders", response_model=OrdersListResponse)
async def get_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    total = db.query(Order).filter(Order.user_id == current_user.id).count()
    
    orders = db.query(Order).filter(
        Order.user_id == current_user.id
    ).order_by(desc(Order.created_at)).offset(
        (page - 1) * page_size
    ).limit(page_size).all()

    return OrdersListResponse(
        total=total,
        page=page,
        page_size=page_size,
        orders=[OrderResponse.model_validate(o) for o in orders]
    )
