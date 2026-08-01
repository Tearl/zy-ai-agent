# 小语 AI 客服架构全景

## 技术架构

| 层 | 模块 | 技术与版本 | 运行位置 |
|---|---|---|---|
| 交互层 | `customer-agent-web` | React 19.2、Next 16.2、Vinext、Tailwind 4、Cloudflare Worker | 本机 `:3000` |
| Agent 层 | `customer-agents` | Mastra、TypeScript、Zod、LibSQL Memory | 本机 `:4111` |
| 模型层 | `customer-http-demo` | LLaMA-Factory OpenAI-compatible API、Qwen3-32B、4-bit NF4、LoRA | 云 GPU，经 SSH 隧道映射本机 `:8000` |
| 业务层 | `customer-logistics-api` | FastAPI、Pydantic、进程内 Mock 数据 | 本机 `:8010` |
| RAG 层 | Ollama + Qdrant + `rag-rerank-api` | qwen3-embedding:0.6b、Qdrant、Qwen3-Reranker-0.6B | `:11434`、`:6333`、`:8020` |
| 训练层 | `customer-service-qlora` | LLaMA-Factory、FSDP FULL_SHARD、QLoRA、2×32GB GPU | 云 GPU |

## 在线调用链

```mermaid
flowchart LR
  U[用户] --> W[Web :3000]
  W --> A[Mastra :4111]
  A --> M[Qwen3-32B QLoRA :8000]
  A --> T[7 个业务工具]
  T --> B[FastAPI :8010]
  A --> R[search_repair_docs]
  R --> E[Ollama Embedding :11434]
  E --> Q[Qdrant topK=20 :6333]
  Q --> RR[Reranker topN=4 :8020]
  RR --> A
  A --> W
```

## 离线数据与训练链

```mermaid
flowchart LR
  S[业务规则与工具 Schema] --> D[ShareGPT 合成数据]
  D --> V[质量校验]
  V --> L[LLaMA-Factory]
  L --> F[双卡 FSDP + 4bit NF4]
  F --> O[LoRA Adapter]
  O --> API[OpenAI-compatible API]
```

当前数据为 2048 条训练样本和 256 条验证样本，覆盖对话、RAG grounded 与工具调用；质量报告已通过重复、角色、工具 JSON、确认约束、繁体中文与人设安全检查。正式 32B 训练报告仍标记为未完成。

## 模块依赖与耦合

| 上游 | 下游 | 耦合方式 | 评价 |
|---|---|---|---|
| Web | Mastra | 固定 JSON HTTP 合约 | 低 |
| Mastra | QLoRA API | OpenAI-compatible 合约 + SSE 兼容层 | 中 |
| Mastra Tools | Logistics API | 路径和字段直接绑定 | 中 |
| RAG Tool | Ollama/Qdrant/Reranker | 三服务串联 | 高可用风险较高 |
| 训练配置 | 云端目录 | 本地绝对路径与双卡规格 | 环境耦合高 |

未发现源码层循环依赖；主要耦合来自多进程端口、环境变量和云端路径。

## 数据架构

```mermaid
erDiagram
  ORDER ||--o| LOGISTICS : has
  ORDER ||--o{ AFTER_SALES : creates
  ORDER {
    string order_no PK
    string status
    boolean can_cancel
    number amount
  }
  LOGISTICS {
    string order_no FK
    string carrier
    string status
  }
  AFTER_SALES {
    string service_no PK
    string order_no FK
    string request_type
    string status
  }
  HUMAN_HANDOFF {
    string handoff_id PK
    string urgency
    string status
  }
  REPAIR_CHUNK {
    string source
    string category
    string heading
    vector embedding
  }
  CONVERSATION_MEMORY {
    string thread_id
    string role
    string content
  }
```

业务 API 当前使用进程内字典，重启后恢复；维修段落持久化在 Qdrant；会话记忆使用 LibSQL，保留最近 20 条；Web 的 Drizzle schema 目前为空。

## 关键技术债务与风险

1. 正式 Qwen3-32B 双卡训练尚未验收，loss、耗时和业务评测均待填写。
2. 本地一次运行依赖 Web、Mastra、物流 API、SSH 隧道、云端模型、Ollama、Qdrant、Reranker 共八个环节，缺少统一编排与聚合健康检查。
3. 业务 API 为进程内 Mock，不具备持久化、认证、租户隔离和真实权限校验。
4. Mastra 自定义聊天路由 `requiresAuth: false` 且 CORS 为 `*`，只适合本地调试。
5. 包依赖中多处使用 `latest`，构建可重复性较弱。
6. RAG 串行依赖三项本地服务，任一不可用都会使维修问答降级。

## 目录导航

| 路径 | 职责 |
|---|---|
| `customer-agent-web/` | 客服 Agent 调试前端 |
| `customer-agents/` | Mastra Agent、Memory、Provider、8 个工具与测试 |
| `customer-logistics-api/` | 订单、物流、库存、售后和转人工 Mock API |
| `rag-rerank-api/` | Qwen3-Reranker 精排服务 |
| `customer-http-demo/` | QLoRA 推理配置与启动脚本 |
| `customer-service-qlora/` | 32B QLoRA/FSDP 配置及 LLaMA-Factory 源码 |
| `data/customer_service/` | ShareGPT 训练、验证数据与质量报告 |
| `data/repair_docs/` | 冰箱、电视、显示器维修知识文档 |
| `qdrant_storage/` | `repair_kb` 向量集合持久化 |
| `scripts/` | 数据生成、人设改写和云端训练脚本 |

