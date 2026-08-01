# 代码能力白名单

| 功能点 | 状态 | 位置 | 证据 |
|---|---|---|---|
| Agent 调试对话界面 | 已有 | `customer-agent-web/app/page.tsx` | 消息发送、停止、清空、快捷提示 |
| Endpoint 持久化与连通检测 | 已有 | `customer-agent-web/app/page.tsx` | `localStorage`、OPTIONS 检测 |
| 指标、记忆、配置、日志面板 | 已有 | `customer-agent-web/app/page.tsx` | `MetricsPanel` 等组件 |
| 精简聊天 API | 已有 | `customer-agents/src/mastra/routes/customer-service-chat.ts` | `POST /custom/customer-service/chat` |
| QLoRA SSE 兼容转换 | 已有 | `customer-agents/src/mastra/providers/local-qlora.ts` | 工具请求改非流式后重组 SSE |
| 会话记忆 | 已有 | `customer-agents/src/mastra/memory/customer-service-memory.ts` | LibSQL，最近 20 条 |
| 订单查询 | 已有 | `customer-service-tools.ts` | `query_order` |
| 物流查询 | 已有 | `customer-service-tools.ts` | `query_logistics` |
| 库存查询 | 已有 | `customer-service-tools.ts` | `query_inventory` |
| 售后查询 | 已有 | `customer-service-tools.ts` | `query_after_sales` |
| 创建售后 | 已有 | `customer-service-tools.ts` | `create_after_sales_request` |
| 取消订单 | 已有 | `customer-service-tools.ts` | `cancel_order`，强制 `confirmed=true` |
| 转人工 | 已有 | `customer-service-tools.ts` | `transfer_to_human` |
| 维修知识检索 | 已有 | `repair-knowledge-tool.ts` | `search_repair_docs` |
| 向量召回与精排 | 已有 | `rag-client.ts`、`rag-rerank-api/app/main.py` | topK 20 → topN 4 |
| 维修文档入库 | 已有 | `customer-agents/scripts/ingest-repair-docs.ts` | Markdown 切片并重建集合 |
| 工具/provider/HTTP/RAG 测试 | 已有 | `customer-agents/scripts/` | 分层测试脚本 |
| 32B 双卡 FSDP QLoRA 配置 | 已有 | `customer-service-qlora/configs/` | NF4、rank 16、3 epochs |
| 正式训练结果与业务评测 | 缺失 | `customer-service-qlora/TRAINING_REPORT.md` | 当前仍为待填写 |
| 统一服务编排 | 缺失 | 工作区根目录 | 无 Docker Compose/统一启动器 |
| 生产认证与持久化业务库 | 缺失 | 聊天路由/物流 API | 当前为无认证 + 内存 Mock |

