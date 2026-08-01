import { QdrantVector } from '@mastra/qdrant';

const OLLAMA_BASE_URL = (
  process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434'
).replace(/\/$/, '');
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? 'qwen3-embedding:0.6b';
const QDRANT_URL = process.env.QDRANT_URL ?? 'http://127.0.0.1:6333';
const RERANK_URL = (process.env.RERANK_URL ?? 'http://127.0.0.1:8020').replace(
  /\/$/,
  '',
);

export const QDRANT_COLLECTION =
  process.env.QDRANT_COLLECTION ?? 'repair_kb';
export const RAG_TOPK = Number(process.env.RAG_TOPK ?? 20);
export const RAG_TOPN = Number(process.env.RAG_TOPN ?? 4);

export type RepairChunkMetadata = {
  text: string;
  product: string;
  category: string;
  source: string;
  heading?: string;
};

export type RepairHit = RepairChunkMetadata & { score: number };

let store: QdrantVector | null = null;

export function getStore(): QdrantVector {
  if (!store) {
    store = new QdrantVector({ id: 'repair-kb-qdrant', url: QDRANT_URL });
  }
  return store;
}

async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  ms: number,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/** 用 Ollama 的 qwen3-embedding 批量生成向量。 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  return withTimeout(async (signal) => {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
      signal,
    });
    if (!response.ok) {
      throw new Error(
        `Ollama embed 失敗: ${response.status} ${await response.text()}`,
      );
    }
    const body = (await response.json()) as { embeddings?: number[][] };
    if (!body.embeddings || body.embeddings.length !== texts.length) {
      throw new Error('Ollama embed 回傳的向量數量不符。');
    }
    return body.embeddings;
  }, 30_000);
}

/** 用 Qwen3-Reranker 服務對候選段落精排,返回原始下標與分數(已按分數降序)。 */
export async function rerank(
  query: string,
  documents: string[],
  topN: number,
): Promise<{ index: number; score: number }[]> {
  if (documents.length === 0) return [];
  return withTimeout(async (signal) => {
    const response = await fetch(`${RERANK_URL}/rerank`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, documents, top_n: topN }),
      signal,
    });
    if (!response.ok) {
      throw new Error(
        `Rerank 服務失敗: ${response.status} ${await response.text()}`,
      );
    }
    const body = (await response.json()) as {
      results: { index: number; score: number }[];
    };
    return body.results;
  }, 30_000);
}

/**
 * 维修知识库检索:向量召回 topK -> Qwen3-Reranker 精排 -> 取 topN。
 * 可选 product 过滤(category 字段:refrigerator/tv/monitor)。
 */
export async function searchRepairDocs(
  query: string,
  options: { topK?: number; topN?: number; category?: string } = {},
): Promise<RepairHit[]> {
  const topK = options.topK ?? RAG_TOPK;
  const topN = options.topN ?? RAG_TOPN;

  const [queryVector] = await embedTexts([query]);
  const filter = options.category
    ? { category: { $eq: options.category } }
    : undefined;

  const recalled = await getStore().query({
    indexName: QDRANT_COLLECTION,
    queryVector,
    topK,
    filter,
  });

  const candidates = recalled
    .map((hit) => hit.metadata as RepairChunkMetadata | undefined)
    .filter((m): m is RepairChunkMetadata => Boolean(m?.text));

  if (candidates.length === 0) return [];

  const ranked = await rerank(
    query,
    candidates.map((c) => c.text),
    topN,
  );

  return ranked.map(({ index, score }) => ({ ...candidates[index], score }));
}
