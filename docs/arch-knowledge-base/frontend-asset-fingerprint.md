# 前端资产指纹

| ID | 类型 | 名称 | 模块 | 能力标签 | Props | Events | Routes | OperationTypes | 校验文案 | 路径 | 置信度 | 证据 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FE-001 | 应用 | Mastra 客服 Agent 调试台 | customer-agent-web | agent-chat,debug-console | - | send,abort,clear | `/` | chat | - | `customer-agent-web/app/page.tsx` | 高 | 默认导出页面 |
| FE-002 | 组件 | AgentSidebar | chat-shell | agent-list,connection-status | collapsed,state | toggle | `/` | view | - | `customer-agent-web/app/page.tsx` | 高 | 函数组件定义 |
| FE-003 | 组件 | MessageBubble | chat | message-rendering,usage | message | - | `/` | view | - | `customer-agent-web/app/page.tsx` | 高 | 函数组件定义 |
| FE-004 | 组件 | MetricsPanel | diagnostics | latency,tokens,run-id | runs,usage,runId,finishReason | - | `/` | view | - | `customer-agent-web/app/page.tsx` | 高 | 函数组件定义 |
| FE-005 | 组件 | MemoryPanel | diagnostics | conversation-memory | messages | - | `/` | view | - | `customer-agent-web/app/page.tsx` | 高 | 函数组件定义 |
| FE-006 | 组件 | ConfigPanel | diagnostics | endpoint-config,health-check | endpoint,connection | endpointChange,check | `/` | configure | 连通失败提示 | `customer-agent-web/app/page.tsx` | 高 | 函数组件定义 |
| FE-007 | 组件 | LogsPanel | diagnostics | runtime-log | logs | - | `/` | view | - | `customer-agent-web/app/page.tsx` | 高 | 函数组件定义 |
| FE-008 | 数据 | QUICK_PROMPTS | chat | order,inventory,after-sales,security | - | fill | `/` | query | - | `customer-agent-web/app/page.tsx` | 高 | 常量数组 |
| FE-009 | 接口 | Customer Service Chat | mastra | agent-generate | message | POST | `/custom/customer-service/chat` | query/action | message 1-8000 字符 | `customer-agents/src/mastra/routes/customer-service-chat.ts` | 高 | Zod schema 与路由 |
| FE-010 | 存储 | Endpoint Preference | browser | local-preference | endpoint | read,write | `/` | configure | - | `customer-agent-web/app/page.tsx` | 高 | localStorage key |
| FE-011 | 主题 | Dark Agent Console | styles | dark-theme,responsive | - | - | `/` | view | - | `customer-agent-web/app/globals.css` | 高 | Tailwind tokens |
| FE-012 | Worker | Vinext Cloudflare Entry | deployment | worker,image-optimization | Env | fetch | `/_vinext/image` | serve | allowed widths | `customer-agent-web/worker/index.ts` | 高 | Worker fetch handler |

