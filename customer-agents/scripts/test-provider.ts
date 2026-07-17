import { customerServiceAgent } from '../src/mastra/agents/customer-service-agent.js';
import {
  checkQloraHealth,
  qloraConfig,
} from '../src/mastra/providers/local-qlora.js';

console.log(`Checking QLoRA API: ${qloraConfig.baseURL}`);
const health = await checkQloraHealth();
console.log('QLoRA models:', JSON.stringify(health));

const result = await customerServiceAgent.generate('你好，请介绍一下你能帮我做什么。', {
  maxSteps: 1,
});

console.log('Agent response:');
console.log(result.text);
