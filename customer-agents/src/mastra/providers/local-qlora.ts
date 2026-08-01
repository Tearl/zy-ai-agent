import { createOpenAICompatible } from '@ai-sdk/openai-compatible';

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

/**
 * LLaMA-Factory's Hugging Face API does not support streaming function calls.
 * It starts an SSE response and then closes the socket, which Mastra reports as
 * `TypeError: terminated`. For tool-enabled requests, generate once without
 * streaming and expose that response as OpenAI-compatible SSE chunks.
 */
const llamaFactoryCompatibleFetch: typeof fetch = async (input, init) => {
  if (typeof init?.body !== 'string') {
    return fetch(input, init);
  }

  let requestBody: Record<string, unknown>;
  try {
    requestBody = JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return fetch(input, init);
  }

  const tools = requestBody.tools;
  if (requestBody.stream !== true || !Array.isArray(tools) || tools.length === 0) {
    return fetch(input, init);
  }

  const response = await fetch(input, {
    ...init,
    body: JSON.stringify({
      ...requestBody,
      stream: false,
      stream_options: undefined,
    }),
  });

  if (!response.ok) {
    return response;
  }

  const completion = (await response.json()) as {
    id?: string;
    object?: string;
    created?: number;
    model?: string;
    choices?: Array<{
      index?: number;
      message?: {
        role?: string;
        content?: string | null;
        tool_calls?: Array<Record<string, unknown>>;
      };
      finish_reason?: string | null;
    }>;
    usage?: Record<string, unknown>;
  };

  const chunks: string[] = [];
  for (const choice of completion.choices ?? []) {
    const index = choice.index ?? 0;
    const message = choice.message ?? {};
    const common = {
      id: completion.id,
      object: 'chat.completion.chunk',
      created: completion.created,
      model: completion.model,
    };

    chunks.push(JSON.stringify({
      ...common,
      choices: [{ index, delta: { role: message.role ?? 'assistant', content: '' }, finish_reason: null }],
    }));

    if (message.content) {
      chunks.push(JSON.stringify({
        ...common,
        choices: [{ index, delta: { content: message.content }, finish_reason: null }],
      }));
    }

    if (message.tool_calls?.length) {
      chunks.push(JSON.stringify({
        ...common,
        choices: [{
          index,
          delta: {
            tool_calls: message.tool_calls.map((toolCall, toolIndex) => ({
              index: toolIndex,
              ...toolCall,
            })),
          },
          finish_reason: null,
        }],
      }));
    }

    chunks.push(JSON.stringify({
      ...common,
      choices: [{ index, delta: {}, finish_reason: choice.finish_reason ?? 'stop' }],
    }));
  }

  if (completion.usage) {
    chunks.push(JSON.stringify({
      id: completion.id,
      object: 'chat.completion.chunk',
      created: completion.created,
      model: completion.model,
      choices: [],
      usage: completion.usage,
    }));
  }

  const headers = new Headers(response.headers);
  headers.set('content-type', 'text/event-stream; charset=utf-8');
  headers.delete('content-length');
  headers.delete('content-encoding');

  return new Response(
    `${chunks.map(chunk => `data: ${chunk}\n\n`).join('')}data: [DONE]\n\n`,
    { status: response.status, statusText: response.statusText, headers },
  );
};

export const qloraConfig = {
  baseURL: trimTrailingSlash(
    process.env.QLORA_BASE_URL ?? 'http://127.0.0.1:8000/v1',
  ),
  modelId:
    process.env.QLORA_MODEL ?? 'customer-service-qwen3-32b-qlora',
  apiKey: process.env.QLORA_API_KEY ?? 'local',
} as const;

export const localQloraProvider = createOpenAICompatible({
  name: 'customer-http-demo',
  baseURL: qloraConfig.baseURL,
  apiKey: qloraConfig.apiKey,
  includeUsage: true,
  fetch: llamaFactoryCompatibleFetch,
});

export const localQloraModel = localQloraProvider.chatModel(
  qloraConfig.modelId,
);

export async function checkQloraHealth(): Promise<unknown> {
  const response = await fetch(`${qloraConfig.baseURL}/models`, {
    headers: {
      Authorization: `Bearer ${qloraConfig.apiKey}`,
    },
  });

  if (!response.ok) {
    throw new Error(
      `QLoRA API health check failed: ${response.status} ${response.statusText}`,
    );
  }

  return response.json();
}
