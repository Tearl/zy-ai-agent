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
            message: '请求体必须是合法的 JSON。',
          },
          400,
        );
      }

      const parsed = chatRequestSchema.safeParse(body);

      if (!parsed.success) {
        return c.json(
          {
            error: 'invalid_request',
            message: '请提供长度为 1 到 8000 个字符的 message。',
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
            message: '本地客服模型暂时不可用，请稍后重试。',
          },
          503,
        );
      }
    },
  },
);
