# Customer Logistics Mock API

> 📖 完整系统架构、所有服务端口与启动清单见 [../docs/SYSTEM_RUNBOOK.md](../docs/SYSTEM_RUNBOOK.md)。

用于本地客服 Agent 工具调用测试的 FastAPI Mock 后台，数据只保存在进程内存中，重启后恢复初始状态。

## 启动

请先安装 Python 3.11，并在本目录运行：

```powershell
python -m pip install -r requirements.txt
```

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-logistics-api\start.ps1
```

默认地址：`http://127.0.0.1:8010`，Swagger 文档：`http://127.0.0.1:8010/docs`。

健康检查：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-logistics-api\health.ps1
```

默认使用系统 `python`，也可通过 `LOGISTICS_PYTHON` 指定其他 Python 可执行文件。

## Mock 编号

| 类型 | 编号 | 场景 |
|---|---|---|
| 订单 | `ORD20260001` | 运输中，可查询物流 |
| 订单 | `ORD20260002` | 待发货，可以取消 |
| 订单 | `ORD20260003` | 已签收，可申请售后 |
| 售后 | `AS20260001` | 审核通过，等待寄回 |

主要接口：

- `GET /api/orders/{order_no}`
- `GET /api/orders/{order_no}/logistics`
- `GET /api/inventory/{sku_id}?region=...`
- `GET /api/after-sales/{service_no}`
- `POST /api/after-sales`
- `POST /api/orders/{order_no}/cancel`
- `POST /api/human-handoffs`
