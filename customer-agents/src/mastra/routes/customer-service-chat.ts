import {
  registerApiRoute,
  type ContextWithMastra,
} from '@mastra/core/server';
import { z } from 'zod';

import { customerServiceAgent } from '../agents/customer-service-agent.js';

const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(8_000),
});

export const customerServiceChatRoute = registerApiRoute(
  '/custom/customer-service/chat',
  {
    method: 'POST',
    requiresAuth: false,
    cors: {
      origin: '*',
      allowMethods: ['POST', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
    },
    handler: async (c: ContextWithMastra) => {
      let body: unknown;

      try {
        body = await c.req.json();
      } catch {
        return c.json(
          {
            error: 'invalid_request',
            message: '要求內容必須是合法的 JSON。',
          },
          400,
        );
      }

      const parsed = chatRequestSchema.safeParse(body);

      if (!parsed.success) {
        return c.json(
          {
            error: 'invalid_request',
            message: '請提供長度為 1 到 8000 個字元的 message。',
          },
          400,
        );
      }

      try {
        const result = await customerServiceAgent.generate(
          parsed.data.message,
          { maxSteps: 4 },
        );

        return c.json({
          text: result.text,
          finishReason: result.finishReason,
          usage: {
            inputTokens: result.usage.inputTokens,
            outputTokens: result.usage.outputTokens,
            totalTokens: result.usage.totalTokens,
          },
          runId: result.runId,
        });
      } catch (error) {
        console.error('Customer service agent failed:', error);
        return c.json(
          {
            error: 'model_unavailable',
            message: 'AI 客服小語目前暫時無法回應，請稍後再試。',
          },
          503,
        );
      }
    },
  },
);
