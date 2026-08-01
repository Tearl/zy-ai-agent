import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

import { searchRepairDocs } from './rag-client.js';

const categoryEnum = z
  .enum(['refrigerator', 'tv', 'monitor'])
  .describe('可選的品類過濾:refrigerator=冰箱, tv=彩電/電視, monitor=顯示器。');

export const repairKnowledgeTool = createTool({
  id: 'search_repair_docs',
  description:
    '檢索家電(冰箱、彩電/電視、顯示器)維修知識庫。用於使用者諮詢故障、報修、排查步驟時。' +
    '回傳經 Qwen3-Reranker 精排後最相關的維修文件段落,回答必須依據這些段落,不得自行編造維修方案。',
  inputSchema: z.object({
    query: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .describe('使用者的故障描述或維修問題,例如「冰箱不製冷」。'),
    category: categoryEnum.optional(),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    hits: z
      .array(
        z.object({
          product: z.string(),
          source: z.string(),
          heading: z.string().optional(),
          score: z.number(),
          text: z.string(),
        }),
      )
      .optional(),
    error: z
      .object({ code: z.string(), message: z.string() })
      .optional(),
  }),
  execute: async (context) => {
    try {
      const hits = await searchRepairDocs(context.query, {
        category: context.category,
      });
      return { success: true, hits };
    } catch (error) {
      return {
        success: false,
        error: {
          code: 'RAG_UNAVAILABLE',
          message:
            error instanceof Error
              ? error.message
              : '維修知識庫暫時無法檢索,請稍後再試或轉接專人客服。',
        },
      };
    }
  },
});
