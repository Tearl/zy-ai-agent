# 本地 QLoRA OpenAI-compatible API

本目录通过 LLaMA-Factory 加载：

- 基座模型：`models/Qwen3-8B`
- LoRA adapter：`customer-service-qlora/outputs/qwen3-8b/customer-service/qlora`
- API：`http://127.0.0.1:8000/v1`
- 模型 ID：`customer-service-qwen3-8b-qlora`

启动：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-http-demo\start.ps1
```

健康检查：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-http-demo\health.ps1
```

服务提供 OpenAI-compatible 的 `GET /v1/models` 和 `POST /v1/chat/completions`，支持非流式、流式及工具调用。
