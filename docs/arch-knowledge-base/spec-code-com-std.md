# 工程规范

## TypeScript/React

- 使用 ESM、TypeScript strict 类型、函数组件和显式类型别名。
- Web 使用双引号与分号；Mastra 代码主要使用单引号与分号，修改时遵循所在模块风格。
- 外部输入统一通过 Zod 校验，错误返回稳定的 `error`、`message` 或 `{success,error}` 结构。
- 所有外部调用必须设置超时或支持 `AbortSignal`；不可在工具中直接吞掉失败。
- 客户端状态限定在页面组件内，Endpoint 只保存在浏览器 `localStorage`。

## Python/FastAPI

- 使用类型注解、Pydantic 模型和语义化 HTTP 状态码。
- 成功响应统一为 `{success: true, data}`；业务错误用 `HTTPException.detail={code,message}`。
- Mock 状态更新必须使用锁；正式实现应替换为事务数据库。

## 架构约束

- Web 只调用 Mastra 自定义聊天路由，不直接访问模型或业务 API。
- Agent 工具只通过 `backend-client.ts` 访问业务 API。
- 维修问答固定执行 Embedding → Qdrant → Reranker，不绕过精排。
- 训练数据不得包含隐藏推理链；工具名与 JSON 参数必须保持协议格式。
- 配置通过环境变量注入，禁止在源码写入密钥。

## 验证顺序

1. 模型 `/v1/models`。
2. 业务 API `/health` 与样例订单。
3. Qdrant、Ollama、Reranker 健康检查。
4. Tools 单测。
5. Provider 直连。
6. Agent 工具选择。
7. Mastra HTTP E2E。
8. Web build、rendered HTML test、lint。

