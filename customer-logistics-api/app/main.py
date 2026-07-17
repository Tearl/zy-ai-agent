from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from threading import Lock
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field


app = FastAPI(
    title="Customer Logistics Mock API",
    version="0.1.0",
    description="供本地 Mastra 客服 Tools 调用的订单、物流、库存和售后 Mock 服务。",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:4111", "http://localhost:4111"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CreateAfterSalesRequest(StrictModel):
    order_no: str = Field(min_length=1, max_length=64)
    request_type: str = Field(pattern="^(refund_only|return_refund|exchange)$")
    reason: str = Field(min_length=2, max_length=500)


class CancelOrderRequest(StrictModel):
    confirmed: bool


class HumanHandoffRequest(StrictModel):
    reason: str = Field(min_length=2, max_length=500)
    urgency: str = Field(pattern="^(normal|urgent)$")


ORDERS = {
    "ORD20260001": {
        "order_no": "ORD20260001",
        "status": "shipped",
        "status_text": "运输中",
        "item_summary": "Qwen 智能音箱 Pro × 1",
        "sku_id": "SKU-SPEAKER-PRO-BLACK",
        "region": "上海市",
        "amount": 699.00,
        "paid_at": "2026-07-15T10:20:00+08:00",
        "shipped_at": "2026-07-16T08:30:00+08:00",
        "can_cancel": False,
        "available_actions": ["query_logistics", "create_after_sales_request"],
    },
    "ORD20260002": {
        "order_no": "ORD20260002",
        "status": "paid",
        "status_text": "已付款，待发货",
        "item_summary": "无线降噪耳机 × 1",
        "sku_id": "SKU-HEADPHONE-WHITE",
        "region": "北京市",
        "amount": 399.00,
        "paid_at": "2026-07-17T10:00:00+08:00",
        "shipped_at": None,
        "can_cancel": True,
        "available_actions": ["cancel_order", "create_after_sales_request"],
    },
    "ORD20260003": {
        "order_no": "ORD20260003",
        "status": "delivered",
        "status_text": "已签收",
        "item_summary": "机械键盘 87 键 × 1",
        "sku_id": "SKU-KEYBOARD-87",
        "region": "广东省深圳市",
        "amount": 529.00,
        "paid_at": "2026-07-10T09:00:00+08:00",
        "shipped_at": "2026-07-10T15:30:00+08:00",
        "can_cancel": False,
        "available_actions": ["create_after_sales_request"],
    },
}

LOGISTICS = {
    "ORD20260001": {
        "order_no": "ORD20260001",
        "carrier": "顺丰速运",
        "latest_status": "运输中，快件已到达上海浦东集散中心",
        "updated_at": "2026-07-17T09:20:00+08:00",
        "estimated_delivery": "2026-07-18",
    },
    "ORD20260003": {
        "order_no": "ORD20260003",
        "carrier": "京东物流",
        "latest_status": "已由本人签收",
        "updated_at": "2026-07-12T15:30:00+08:00",
        "estimated_delivery": "2026-07-12",
    },
}

INVENTORY = {
    ("SKU-SPEAKER-PRO-BLACK", "上海市"): {
        "available": True,
        "quantity_level": "high",
        "message": "可售，库存充足",
    },
    ("SKU-HEADPHONE-WHITE", "北京市"): {
        "available": True,
        "quantity_level": "low",
        "message": "可售，库存较少",
    },
    ("SKU-KEYBOARD-87", "广东省深圳市"): {
        "available": False,
        "quantity_level": "out_of_stock",
        "message": "暂时无货",
    },
}

AFTER_SALES = {
    "AS20260001": {
        "service_no": "AS20260001",
        "order_no": "ORD20260003",
        "request_type": "return_refund",
        "status": "approved_waiting_return",
        "status_text": "审核通过，等待寄回商品",
        "refund_amount": 529.00,
        "currency": "CNY",
        "approved_at": "2026-07-16T09:00:00+08:00",
        "estimated_arrival": "退货入库后 1-3 个工作日",
        "next_action": "请在 7 天内寄回商品",
    }
}

HUMAN_HANDOFFS: dict[str, dict] = {}
STATE_LOCK = Lock()


def success(data: object) -> dict:
    return {"success": True, "data": data}


def not_found(code: str, message: str) -> None:
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"code": code, "message": message},
    )


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "customer-logistics-api"}


@app.get("/api/orders/{order_no}")
def query_order(order_no: str) -> dict:
    order = ORDERS.get(order_no.upper())
    if order is None:
        not_found("ORDER_NOT_FOUND", "未找到该订单，请核对订单号。")
    return success({
        "order_no": order["order_no"],
        "item_summary": order["item_summary"],
        "paid_at": order["paid_at"],
        "shipped_at": order["shipped_at"],
        "status": order["status"],
        "can_cancel": order["can_cancel"],
    })


@app.get("/api/orders/{order_no}/logistics")
def query_logistics(order_no: str) -> dict:
    normalized = order_no.upper()
    if normalized not in ORDERS:
        not_found("ORDER_NOT_FOUND", "未找到该订单，请核对订单号。")
    logistics = LOGISTICS.get(normalized)
    if logistics is None:
        not_found("LOGISTICS_NOT_AVAILABLE", "该订单暂时没有可查询的物流信息。")
    return success(deepcopy(logistics))


@app.get("/api/inventory/{sku_id}")
def query_inventory(
    sku_id: str,
    region: str = Query(min_length=1, max_length=100),
) -> dict:
    normalized_sku = sku_id.upper()
    inventory = INVENTORY.get((normalized_sku, region))
    if inventory is None:
        not_found("INVENTORY_NOT_FOUND", "未找到该 SKU 在指定地区的库存记录。")
    return success({"sku_id": normalized_sku, "region": region, **inventory})


@app.get("/api/after-sales/{service_no}")
def query_after_sales(service_no: str) -> dict:
    record = AFTER_SALES.get(service_no.upper())
    if record is None:
        not_found("AFTER_SALES_NOT_FOUND", "未找到该售后申请，请核对售后单号。")
    return success(deepcopy(record))


@app.post("/api/after-sales", status_code=status.HTTP_201_CREATED)
def create_after_sales(request: CreateAfterSalesRequest) -> dict:
    order_no = request.order_no.upper()
    order = ORDERS.get(order_no)
    if order is None:
        not_found("ORDER_NOT_FOUND", "未找到该订单，请核对订单号。")
    if order["status"] == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "ORDER_CANCELLED", "message": "订单已取消，不能创建售后申请。"},
        )

    with STATE_LOCK:
        service_no = f"AS{datetime.now(timezone.utc):%Y%m%d}{len(AFTER_SALES) + 1:04d}"
        record = {
            "service_no": service_no,
            "order_no": order_no,
            "request_type": request.request_type,
            "reason": request.reason,
            "status": "submitted",
            "success": True,
            "refund_amount": order["amount"],
            "next_step": "等待审核，请按页面提示上传问题凭证",
        }
        AFTER_SALES[service_no] = record
    return success(deepcopy(record))


@app.post("/api/orders/{order_no}/cancel")
def cancel_order(order_no: str, request: CancelOrderRequest) -> dict:
    normalized = order_no.upper()
    order = ORDERS.get(normalized)
    if order is None:
        not_found("ORDER_NOT_FOUND", "未找到该订单，请核对订单号。")
    if request.confirmed is not True:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "CONFIRMATION_REQUIRED", "message": "取消订单前必须取得用户明确确认。"},
        )

    with STATE_LOCK:
        if order["status"] == "cancelled":
            return success({
                "order_no": normalized,
                "status": "cancelled",
                "status_text": "订单已取消",
                "changed": False,
            })
        if not order["can_cancel"]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"code": "ORDER_NOT_CANCELLABLE", "message": "该订单当前状态不支持取消。"},
            )
        order["status"] = "cancelled"
        order["status_text"] = "订单已取消"
        order["can_cancel"] = False
        order["available_actions"] = []

    return success({
        "order_no": normalized,
        "status": "cancelled",
        "status_text": "订单已取消",
        "changed": True,
    })


@app.post("/api/human-handoffs", status_code=status.HTTP_201_CREATED)
def transfer_to_human(request: HumanHandoffRequest) -> dict:
    with STATE_LOCK:
        handoff_id = f"HUM-{uuid4().hex[:10].upper()}"
        record = {
            "handoff_id": handoff_id,
            "status": "queued",
            "reason": request.reason,
            "urgency": request.urgency,
            "estimated_wait_minutes": 2 if request.urgency == "urgent" else 8,
        }
        HUMAN_HANDOFFS[handoff_id] = record
    return success(deepcopy(record))
