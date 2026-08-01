# Customer Service Mastra Agent

> 📖 完整系统架构、所有服务端口与启动清单见 [../docs/SYSTEM_RUNBOOK.md](../docs/SYSTEM_RUNBOOK.md)。
> RAG 测试用例见 [RAG_TEST_CASES.md](RAG_TEST_CASES.md)。

## 安装依赖

请先安装 Node.js，然后在本目录运行：

```powershell
npm ci
```

該專案使用 Mastra 建立 AI 客服「小語」，並透過 OpenAI-compatible provider 呼叫 `customer-http-demo` 中的 Qwen3-32B FSDP QLoRA 服務。小語預設使用台灣繁體中文，語氣溫柔但有一點機車；可以吐槽流程，不能攻擊使用者。

## 调用链

```text
前端/HTTP 客户端
    -> Mastra :4111/custom/customer-service/chat
        -> customer-http-demo :8000/v1/chat/completions
            -> Qwen3-32B + 客服 LoRA adapter
        -> 7 个 Mastra Tools
            -> Mock FastAPI :8010
```

## 1. 启动本地 QLoRA API

在工作区根目录运行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-http-demo\start.ps1
```

首次启动需要约两分钟加载和量化模型。健康检查：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-http-demo\health.ps1
```

## 2. 启动 Mock 后台并验证 Tools

先启动 Mock 后台：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-logistics-api\start.ps1
```

直接验证全部七个工具：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-agents\test-tools.ps1
```

## 3. 验证 Agent 到模型的直连

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-agents\test-provider.ps1
```

验证模型自主选择物流工具并使用工具结果回答：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-agents\test-agent-tools.ps1
```

## 4. 启动 Mastra

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-agents\start-dev.ps1
```

- Mastra Studio：`http://127.0.0.1:4111`
- Agent ID：`customer-service-agent`
- 推荐前端接口：`POST http://127.0.0.1:4111/custom/customer-service/chat`
- Mastra 原始 Agent 接口：`POST http://127.0.0.1:4111/api/agents/customer-service-agent/generate`

推荐前端使用精简接口。它只返回回复文本、token 用量、结束原因和 run ID，不会返回 system prompt 等内部调试数据。

端到端测试：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-agents\test-http.ps1
```

请求示例：

```powershell
$body = @{ message = '嗨，請問你可以幫我做什麼？' } | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri 'http://127.0.0.1:4111/custom/customer-service/chat' `
  -ContentType 'application/json; charset=utf-8' `
  -Body $body
```

## 配置

配置位于 `.env`：

```dotenv
QLORA_BASE_URL=http://127.0.0.1:8000/v1
QLORA_MODEL=customer-service-qwen3-32b-qlora
QLORA_API_KEY=local
LOGISTICS_API_BASE_URL=http://127.0.0.1:8010
PORT=4111
```

如果后续用 Docker Compose，可将 `QLORA_BASE_URL` 改为 `http://customer-http-demo:8000/v1`。
Mock 后台对应将 `LOGISTICS_API_BASE_URL` 改为 `http://customer-logistics-api:8010`。

## 訓練資料覆蓋說明

目前 QLoRA 訓練集已涵蓋全部七個工具，包含訂單、物流、庫存、售後查詢、建立售後申請、確認取消訂單及轉接專人客服，也包含工具失敗、缺少參數、越權要求和平行查詢。機車人設只套用在自然語言回覆，工具名稱與 JSON 參數維持嚴格格式。

## 构建检查

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-agents\build.ps1
```
