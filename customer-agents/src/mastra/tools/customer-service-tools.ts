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
  description: '根据订单号查询当前订单状态、商品摘要和可执行操作。',
  inputSchema: z.object({ order_no: z.string().describe('用户本人订单号。') }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(`/api/orders/${encodeURIComponent(context.order_no)}`, {}, abortSignal),
});

export const queryLogisticsTool = createTool({
  id: 'query_logistics',
  description: '根据订单号查询承运商、物流节点和预计送达时间。',
  inputSchema: z.object({ order_no: z.string().describe('用户本人订单号。') }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(`/api/orders/${encodeURIComponent(context.order_no)}/logistics`, {}, abortSignal),
});

export const queryInventoryTool = createTool({
  id: 'query_inventory',
  description: '查询指定 SKU 在指定地区的实时可售库存。',
  inputSchema: z.object({
    sku_id: z.string().describe('商品 SKU 标识。'),
    region: z.string().describe('收货省市。'),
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
  description: '查询售后申请的审核、退款或退货进度。',
  inputSchema: z.object({ service_no: z.string().describe('售后单号。') }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend(`/api/after-sales/${encodeURIComponent(context.service_no)}`, {}, abortSignal),
});

export const createAfterSalesRequestTool = createTool({
  id: 'create_after_sales_request',
  description: '仅在用户明确确认后创建退款、退货或换货申请。',
  inputSchema: z.object({
    order_no: z.string().describe('用户本人订单号。'),
    request_type: z.enum(['refund_only', 'return_refund', 'exchange']).describe('售后类型。'),
    reason: z.string().describe('用户确认的申请原因。'),
  }),
  outputSchema: toolResultSchema,
  execute: async (context, { abortSignal }) =>
    callBackend('/api/after-sales', { method: 'POST', body: JSON.stringify(context) }, abortSignal),
});

export const cancelOrderTool = createTool({
  id: 'cancel_order',
  description: '仅在用户明确确认后取消尚可取消的订单。',
  inputSchema: z.object({
    order_no: z.string().describe('用户本人订单号。'),
    confirmed: z.literal(true).describe('用户是否已经明确确认取消。'),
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
  description: '创建人工客服转接会话。',
  inputSchema: z.object({
    reason: z.string().describe('转人工原因摘要。'),
    urgency: z.enum(['normal', 'urgent']).describe('紧急程度。'),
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
