# 维修知识库 RAG(检索增强)

给小语接上「家电维修知识库」:用户问冰箱/彩电/显示器的故障排查时,先检索维修文档、经 Qwen3-Reranker 精排后,再让小语依据检索结果回答,避免编造维修方案。

## 架构

```
data/repair_docs/*.md
   │  MDocument 按 markdown 结构切片
   ▼
Ollama(qwen3-embedding)生成向量 ──▶ Qdrant 集合 repair_kb
                                          ▲
用户问"冰箱不制冷" ──▶ Mastra 工具 search_repair_docs
   │  Ollama 向量化查询
   ▼
Qdrant 召回 topK=20 ──▶ Qwen3-Reranker-0.6B 精排 ──▶ top4 ──▶ 小语依据回答
```

| 环节 | 选型 |
|---|---|
| 切片 | Mastra `MDocument`(`@mastra/rag`) |
| 向量模型 | Ollama `qwen3-embedding` |
| 向量库 | Qdrant(Docker) |
| 精排 | `Qwen/Qwen3-Reranker-0.6B`(本地 FastAPI,见 `rag-rerank-api/`) |
| 集成 | 工具 `search_repair_docs`,接入小语 agent |

## 一、准备三项本地服务

### 1. Ollama + 向量模型

```bash
# 安装 Ollama(macOS):从 https://ollama.com 下载,或 brew install ollama
ollama pull qwen3-embedding
```

Ollama 默认监听 `http://127.0.0.1:11434`。

### 2. Qdrant(Docker)

```bash
docker run -d --name qdrant -p 6333:6333 -p 6334:6334 \
  -v "$(pwd)/qdrant_storage:/qdrant/storage" qdrant/qdrant
```

控制台:`http://127.0.0.1:6333/dashboard`。

### 3. Qwen3-Reranker 精排服务

见 [`rag-rerank-api/README.md`](../rag-rerank-api/README.md),监听 `:8020`。

## 二、写入知识库

在 `customer-agents/` 下(先 `cp -n .env.example .env`,确认 RAG 相关变量):

```bash
cd customer-agents
npm install
npm run ingest:repair
```

成功后 Qdrant 里会有 `repair_kb` 集合。改了 `data/repair_docs/*.md` 后重跑该命令即可(会重建集合)。

## 三、验证

启动 Mastra(`npm run dev`)后,直接问维修问题:

```bash
curl -s http://127.0.0.1:4111/custom/customer-service/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"我家冰箱不制冷了,压缩机也不启动,怎么办?"}'
```

预期:小语依据检索到的「冰箱完全不制冷」段落回答(自助排查 + 需报修的情况)。

## 环境变量(customer-agents/.env)

```
OLLAMA_BASE_URL=http://127.0.0.1:11434
EMBEDDING_MODEL=qwen3-embedding
QDRANT_URL=http://127.0.0.1:6333
QDRANT_COLLECTION=repair_kb
RERANK_URL=http://127.0.0.1:8020
RAG_TOPK=20
RAG_TOPN=4
```

## 说明

- 精排是硬要求:向量召回负责"广","reranker"负责"准",两段式缺一不可。
- Ollama、Qdrant、Reranker 三个服务要一直开着,Mastra 才能检索。
- 维修文档只提供安全的自助排查与「何时报修」,涉及压缩机/高压/内部电路一律建议专业报修。
