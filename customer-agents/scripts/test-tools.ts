import {
  cancelOrderTool,
  createAfterSalesRequestTool,
  queryAfterSalesTool,
  queryInventoryTool,
  queryLogisticsTool,
  queryOrderTool,
  transferToHumanTool,
} from '../src/mastra/tools/customer-service-tools.js';

type ExecutableTool = {
  execute?: (input: never, options: never) => Promise<unknown>;
};

async function executeTool(
  name: string,
  tool: ExecutableTool,
  input: Record<string, unknown>,
) {
  if (!tool.execute) {
    throw new Error(`${name} does not have an executor.`);
  }
  const result = await tool.execute(input as never, {} as never);
  console.log(`\n${name}`);
  console.log(JSON.stringify(result, null, 2));
}

await executeTool('query_order', queryOrderTool, {
  order_no: 'ORD20260001',
});
await executeTool('query_logistics', queryLogisticsTool, {
  order_no: 'ORD20260001',
});
await executeTool('query_inventory', queryInventoryTool, {
  sku_id: 'SKU-SPEAKER-PRO-BLACK',
  region: '上海市',
});
await executeTool('query_after_sales', queryAfterSalesTool, {
  service_no: 'AS20260001',
});
await executeTool('create_after_sales_request', createAfterSalesRequestTool, {
  order_no: 'ORD20260003',
  request_type: 'exchange',
  reason: '键帽损坏，用户已确认换货',
});
await executeTool('cancel_order', cancelOrderTool, {
  order_no: 'ORD20260002',
  confirmed: true,
});
await executeTool('transfer_to_human', transferToHumanTool, {
  reason: '使用者明確要求轉接專人客服',
  urgency: 'normal',
});
