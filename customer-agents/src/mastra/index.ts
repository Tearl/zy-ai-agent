import { Mastra } from '@mastra/core/mastra';

import { customerServiceAgent } from './agents/customer-service-agent.js';
import { customerServiceChatRoute } from './routes/customer-service-chat.js';

export const mastra = new Mastra({
  agents: {
    customerServiceAgent,
  },
  server: {
    apiRoutes: [customerServiceChatRoute],
  },
});
