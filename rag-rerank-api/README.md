# Qwen3-Reranker 精排服务

> 📖 完整系统架构、所有服务端口与启动清单见 [../docs/SYSTEM_RUNBOOK.md](../docs/SYSTEM_RUNBOOK.md)。

用 `Qwen/Qwen3-Reranker-0.6B` 为 RAG 提供精排。给一个 query 和若干候选段落,返回按相关性排序的下标与分数。

## 安装与下载模型（ModelScope，国内快）

```bash
cd rag-rerank-api
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt modelscope
modelscope download --model Qwen/Qwen3-Reranker-0.6B --local_dir ./models/Qwen3-Reranker-0.6B
```

## 启动

```bash
source .venv/bin/activate
export RERANK_MODEL="$(pwd)/models/Qwen3-Reranker-0.6B"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8020
```

> **Mac 默认用 CPU** —— Apple MPS + fp16 对该模型前向不稳定(会 500)。
> 有 NVIDIA GPU 会自动用 cuda;可用 `RERANK_DEVICE=cpu|cuda|mps` 强制。

## 接口

`POST /rerank`

```json
{ "query": "冰箱不制冷", "documents": ["段落1", "段落2"], "top_n": 4 }
```

返回:

```json
{ "results": [{ "index": 1, "score": 0.98 }, { "index": 0, "score": 0.12 }] }
```

`GET /health` 返回模型与设备信息。

## 环境变量

- `RERANK_MODEL`(默认 `Qwen/Qwen3-Reranker-0.6B`)
- `RERANK_MAX_LENGTH`(默认 1024)
- `RERANK_DEVICE`(默认:有 cuda 用 cuda,否则 cpu;Mac 上不自动用 mps)
