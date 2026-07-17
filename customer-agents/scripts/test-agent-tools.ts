import { customerServiceAgent } from '../src/mastra/agents/customer-service-agent.js';
import { checkQloraHealth } from '../src/mastra/providers/local-qlora.js';

await checkQloraHealth();

const result = await customerServiceAgent.generate(
  '请查询订单 ORD20260001 的最新物流进度和预计送达时间。',
  { maxSteps: 4 },
);
const resultWithSteps = result as typeof result & {
  steps?: Array<{ toolCalls?: unknown; toolResults?: unknown }>;
};

console.log('Agent response:');
console.log(result.text);
console.log('\nTool execution:');
console.log(
  JSON.stringify(
    resultWithSteps.steps?.map(step => ({
      toolCalls: step.toolCalls,
      toolResults: step.toolResults,
    })) ?? [],
    null,
    2,
  ),
);
