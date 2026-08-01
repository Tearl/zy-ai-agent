# 开发模式与代码样例

## Mastra 工具模式

```ts
export const exampleTool = createTool({
  id: 'example_tool',
  description: '清晰描述何时调用以及业务边界。',
  inputSchema: z.object({ id: z.string().min(1) }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(`/api/examples/${encodeURIComponent(context.id)}`, {}, abortSignal),
});
```

## FastAPI 成功与错误模式

```py
def success(data: object) -> dict:
    return {"success": True, "data": data}

raise HTTPException(
    status_code=404,
    detail={"code": "NOT_FOUND", "message": "未找到记录。"},
)
```

## 前端聊天调用模式

```ts
const response = await fetch(endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ message }),
  signal: controller.signal,
});
```

## RAG 检索模式

```ts
const [queryVector] = await embedTexts([query]);
const recalled = await store.query({ indexName, queryVector, topK: 20 });
const ranked = await rerank(query, recalledTexts, 4);
```

## 错误边界

- 后端超时：`BACKEND_TIMEOUT`。
- 后端不可用：`BACKEND_UNAVAILABLE`。
- RAG 不可用：`RAG_UNAVAILABLE`。
- 模型不可用：聊天路由返回 HTTP 503 与稳定用户文案。

