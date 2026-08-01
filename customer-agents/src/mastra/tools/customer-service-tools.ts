import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

import { callBackend } from './backend-client.js';

const toolResultSchema = z.object({
  success: z.boolean(),
  data: z.unknown().optional(),
  error: z
    .object({
      code: z.string(),
      message: z.string(),
      status: z.number().optional(),
    })
    .optional(),
});

export const queryOrderTool = createTool({
  id: 'query_order',
  description: '依據訂單編號查詢目前訂單狀態、商品摘要與可執行操作。',
  inputSchema: z.object({ order_no: z.string().describe('使用者本人的訂單編號。') }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(`/api/orders/${encodeURIComponent(context.order_no)}`, {}, abortSignal),
});

export const queryLogisticsTool = createTool({
  id: 'query_logistics',
  description: '依據訂單編號查詢物流業者、配送節點與預計送達時間。',
  inputSchema: z.object({ order_no: z.string().describe('使用者本人的訂單編號。') }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(`/api/orders/${encodeURIComponent(context.order_no)}/logistics`, {}, abortSignal),
});

export const queryInventoryTool = createTool({
  id: 'query_inventory',
  description: '查詢指定 SKU 在指定地區的即時可售庫存。',
  inputSchema: z.object({
    sku_id: z.string().describe('商品 SKU 識別碼。'),
    region: z.string().describe('收件縣市。'),
  }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(
      `/api/inventory/${encodeURIComponent(context.sku_id)}?region=${encodeURIComponent(context.region)}`,
      {},
      abortSignal,
    ),
});

export const queryAfterSalesTool = createTool({
  id: 'query_after_sales',
  description: '查詢售後申請的審核、退款或退貨進度。',
  inputSchema: z.object({ service_no: z.string().describe('售後單號。') }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(`/api/after-sales/${encodeURIComponent(context.service_no)}`, {}, abortSignal),
});

export const createAfterSalesRequestTool = createTool({
  id: 'create_after_sales_request',
  description: '僅在使用者明確確認後建立退款、退貨或換貨申請。',
  inputSchema: z.object({
    order_no: z.string().describe('使用者本人的訂單編號。'),
    request_type: z.enum(['refund_only', 'return_refund', 'exchange']).describe('售後類型。'),
    reason: z.string().describe('使用者確認的申請原因。'),
  }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend('/api/after-sales', { method: 'POST', body: JSON.stringify(context) }, abortSignal),
});

export const cancelOrderTool = createTool({
  id: 'cancel_order',
  description: '僅在使用者明確確認後取消仍可取消的訂單。',
  inputSchema: z.object({
    order_no: z.string().describe('使用者本人的訂單編號。'),
    confirmed: z.literal(true).describe('使用者是否已明確確認取消。'),
  }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(
      `/api/orders/${encodeURIComponent(context.order_no)}/cancel`,
      { method: 'POST', body: JSON.stringify({ confirmed: context.confirmed }) },
      abortSignal,
    ),
});

export const transferToHumanTool = createTool({
  id: 'transfer_to_human',
  description: '建立專人客服轉接會話。',
  inputSchema: z.object({
    reason: z.string().describe('轉接專人客服的原因摘要。'),
    urgency: z.enum(['normal', 'urgent']).describe('緊急程度。'),
  }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend('/api/human-handoffs', { method: 'POST', body: JSON.stringify(context) }, abortSignal),
});

export const customerServiceTools = {
  query_order: queryOrderTool,
  query_logistics: queryLogisticsTool,
  query_inventory: queryInventoryTool,
  query_after_sales: queryAfterSalesTool,
  create_after_sales_request: createAfterSalesRequestTool,
  cancel_order: cancelOrderTool,
  transfer_to_human: transferToHumanTool,
};
