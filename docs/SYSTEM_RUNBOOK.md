# 客服 Agent 系统运行手册（Runbook）

小语 AI 客服的完整系统：**Qwen3-32B 机车版微调模型 + 7 个业务工具 + 家电维修 RAG（向量库 + 精排）**。
本手册记录整套系统的架构、所有服务与端口、启动顺序、RAG 入库、以及搭建过程中踩过的坑。

---

## 1. 架构总览

```
                            你的 Mac（本地）
  ┌──────────────────────────────────────────────────────────────┐
  │  Web 调试台 :3000                                              │
  │      │  POST /custom/customer-service/chat                     │
  │      ▼                                                          │
  │  Mastra Agent :4111 ──┬─▶ 32B 机车版模型（经 SSH 隧道 :8000）  │
  │   (小语人设)          │                                        │
  │                       ├─▶ 7 业务工具 ─▶ FastAPI 物流 Mock :8010 │
  │                       │                                        │
  │                       └─▶ search_repair_docs（RAG）:            │
  │                             Ollama 向量 :11434                   │
  │                              → Qdrant 召回 :6333                 │
  │                              → Qwen3-Reranker 精排 :8020         │
  └──────────────────────────────────────────────────────────────┘
                            │ SSH 隧道 :8000
                            ▼
                       云 GPU 实例（compshare）
        llamafactory api :8000 → Qwen3-32B + 机车版 LoRA adapter
```

---

## 2. 服务与端口一览

| 位置 | 服务 | 端口 | 启动目录 | 说明 |
|---|---|---|---|---|
| 云端 | Qwen3-32B api | 8000 | `/cloud/zy-ai-agent` | LLaMA-Factory OpenAI 兼容接口 |
| 本机 | SSH 隧道 | →8000 | 任意 | 打通本机到云端模型 |
| 本机 | FastAPI 物流 Mock | 8010 | `customer-logistics-api` | 订单/物流/库存/售后数据 |
| 本机 | Qdrant 向量库 | 6333 | Docker | 维修知识库向量存储 |
| 本机 | Rerank 服务 | 8020 | `rag-rerank-api` | Qwen3-Reranker-0.6B 精排（CPU） |
| 本机 | Ollama | 11434 | 后台常驻 | `qwen3-embedding:0.6b` 向量生成 |
| 本机 | Mastra Agent | 4111 | `customer-agents` | 小语 agent + 工具 + 路由 |
| 本机 | Web 调试台 | 3000 | `customer-agent-web` | 前端界面 |

---

## 3. 关键路径与配置

**云端：**
- SSH：`ssh -p 29545 root@cpod-1thcwmhuakxn-s1.podtcp.compshare.cn`
- 云盘根：`CLOUD_STORAGE_ROOT=/cloud/zy`
- 基座权重（本地公共库，免下载）：`/model/ModelScope/Qwen/Qwen3-32B`
- LoRA 产出：`/cloud/zy/outputs/qwen3-32b/customer-service/`
  - `qlora` = 当前机车版（生产用）
  - `qlora_mild_v1` = 旧温和版备份
  - `smoke` = 冒烟测试产物
- Python 环境：`~/.venvs/llamafactory`
- 推理配置：`customer-http-demo/inference.cloud.yaml`

**本机：**
- 项目根：`/Volumes/金士顿nv3/zy/zy-ai-agent`
- Mastra 配置：`customer-agents/.env`（由 `.env.example` 复制）
- 维修文档：`data/repair_docs/{refrigerator,tv,monitor}.md`
- Qdrant 集合：`repair_kb`（24 片段，向量维度 1024）

---

## 4. 日常启动清单

> 每次使用都要保证以下都在跑。变量类命令每开新终端都要重设。

### 4.1 云端（1 个服务，放 tmux）

```bash
# SSH 登录后：
tmux attach -t train || tmux new -s train
cd /cloud/zy-ai-agent
source ~/.venvs/llamafactory/bin/activate
export API_PORT=8000
export API_MODEL_NAME=customer-service-qwen3-32b-qlora
llamafactory-cli api customer-http-demo/inference.cloud.yaml
# 看到 Loaded adapter(s) + Uvicorn running on 0.0.0.0:8000 即成，Ctrl+b d 丢后台
```

### 4.2 本机（每个服务各一个终端）

```bash
# 终端 A：SSH 隧道（带心跳防断）
ssh -N -o ServerAliveInterval=30 -L 8000:127.0.0.1:8000 \
  -p 29545 root@cpod-1thcwmhuakxn-s1.podtcp.compshare.cn

# 终端 B：FastAPI 物流 Mock
cd customer-logistics-api && source .venv/bin/activate
python -m uvicorn app.main:app --host 127.0.0.1 --port 8010

# Qdrant（Docker，后台）
docker start qdrant

# 终端 E：Rerank 服务（CPU）
cd rag-rerank-api && source .venv/bin/activate
export RERANK_MODEL="$(pwd)/models/Qwen3-Reranker-0.6B"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8020

# Ollama：装了就后台常驻，确认模型在：
curl -s http://127.0.0.1:11434/api/tags | grep qwen3-embedding

# 终端 C：Mastra
cd customer-agents && npm run dev

# 终端 D：Web
cd customer-agent-web && npm run dev
```

### 4.3 分层验证（从里到外）

```bash
curl -s http://127.0.0.1:8000/v1/models | grep qlora          # 模型
curl -s http://127.0.0.1:8010/api/orders/ORD20260001          # 物流后台
curl -s http://127.0.0.1:6333/                                # Qdrant
curl -s http://127.0.0.1:8020/health                          # Rerank
```

浏览器开 `http://localhost:3000`，问「冰箱不制冷」验证 RAG，问「查订单 ORD20260001 物流」验证业务工具。

---

## 5. RAG 维修知识库入库

改了 `data/repair_docs/*.md` 后需重新入库（需 Ollama + Qdrant 在跑）：

```bash
cd customer-agents
npm run ingest:repair
# 每个 md 的 chunk 数 → 向量维度 1024 → ✅ 已写入 Qdrant 集合 repair_kb
```

入库脚本会**重建**集合（先删后建），幂等安全。测试用例见 `customer-agents/RAG_TEST_CASES.md`，
批量测试 `bash customer-agents/scripts/test-rag.sh`。

---

## 6. 重训流程（换新版模型）

数据/人设改动后重训，产出新 adapter，热替换：

```bash
# 云端：
cd /cloud/zy-ai-agent
# 1) （可选）改写数据人设
export DEEPSEEK_API_KEY=<key>
python scripts/rewrite_sass_deepseek.py --run
# 2) 停掉占 GPU 的 api 服务（Ctrl+C）
# 3) 备份旧 adapter
mv /cloud/zy/outputs/qwen3-32b/customer-service/qlora{,_backup}
# 4) 重训（约 5.5h，2×GPU FSDP）
export CLOUD_STORAGE_ROOT=/cloud/zy
bash scripts/cloud/train_qwen3_32b_fsdp.sh full
# 5) 训完重启 api（4.1），本地接线全部无需改动
```

> ⚠️ 重训期间 GPU 占满，聊天模型下线约 5.5h；本地 RAG 向量检索不受影响。

---

## 7. 踩坑记录（换机器/重来时对照）

| 现象 | 原因 | 解决 |
|---|---|---|
| 训练 import 报 torchaudio CUDA 版本不匹配 | LlamaFactory 无条件 import torchaudio | `mm_plugin.py` 把 import 改成可选（try/except），纯文本训练不需要 |
| FSDP 报 `Must flatten tensors with uniform dtype` | `upcast_layernorm: true` 使 LayerNorm 变 fp32 与基座 bf16 混合 | 从训练 yaml 删除 `upcast_layernorm` |
| 训练/推理去联网下载 65GB 模型 | 配置写的是在线 ID `Qwen/Qwen3-32B` | 改成本地 `/model/ModelScope/Qwen/Qwen3-32B` |
| HuggingFace / hf-mirror 下载失败 | 国内连境外站点不稳 | 用 **ModelScope** 下载到本地目录，模型路径指向它 |
| brew 装东西卡在 ghcr.io | 连 GitHub 系服务不稳 | 官方 .dmg 直装，或配 `HOMEBREW_BOTTLE_DOMAIN` 国内镜像 |
| Rerank 服务 500 错误 | Apple **MPS + float16** 对 Qwen3-Reranker 前向不稳定 | 默认退回 **CPU**（`pick_device` 已改） |
| Python 服务报 `int \| None` 类型错误 | Mac 系统 Python 是 3.9，不支持 3.10+ 联合语法 | 用 `Optional[...]`（已改） |
| SSH 隧道频繁断 | 空闲被回收 / Mac 睡眠 | 加 `-o ServerAliveInterval=30`；或用 `autossh` 自动重连 |
| DeepSeek 调用报 latin-1 编码错 | 把中文占位符当成了 API key | 用真实 `sk-` 开头的 key |

---

## 8. 选型速查

| 环节 | 选型 | 备注 |
|---|---|---|
| 基座模型 | Qwen3-32B（原始权重，运行时 4bit NF4） | 不用 GPTQ/AWQ |
| 微调 | FSDP + QLoRA，2×GPU，lora_rank 16 | `scripts/cloud/` |
| 数据人设 | DeepSeek 改写为重度台式机车「小语」 | `scripts/rewrite_sass_deepseek.py` |
| 切片 | Mastra `MDocument`（markdown 策略） | `@mastra/rag` |
| 向量库 | Qdrant（Docker） | `@mastra/qdrant`，集合 `repair_kb` |
| 向量模型 | Ollama `qwen3-embedding:0.6b`（1024 维） | 本地 :11434 |
| 精排 | Qwen3-Reranker-0.6B（CPU） | `rag-rerank-api` :8020 |
| 检索流程 | 召回 topK=20 → 精排 → topN=4 | `RAG_TOPK/RAG_TOPN` 可调 |
