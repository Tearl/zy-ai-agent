# Mastra 客服 Agent 调试台

用于调用本地 Mastra 客服接口的响应式前端界面。支持：

- 自定义并持久保存 Chat Endpoint
- 发送消息、停止请求和清空当前会话
- 快捷填充订单、物流、库存、售后和安全测试场景
- 展示回复文本、耗时、Token 用量、Finish Reason 和 Run ID
- 检测接口连通状态并显示可读的错误信息

## 本地运行

要求 Node.js `>=22.13.0`。

```bash
npm install
npm run dev
```

浏览器打开 `http://localhost:3000`。默认调用：

```text
POST http://127.0.0.1:4111/custom/customer-service/chat
Content-Type: application/json

{"message":"用户消息"}
```

请先启动工作区中的 QLoRA 服务、Mock 业务后台和 Mastra 服务。Mastra 自定义路由需要允许前端页面跨域访问。

## 验证

```bash
npm run build
npm test
npm run lint
```

接口地址只保存在当前浏览器的 `localStorage`，不会写入源码或提交到仓库。
