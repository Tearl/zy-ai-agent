/**
 * 将 data/repair_docs/*.md 切片、向量化并写入 Qdrant。
 *
 * 流程:MDocument 按 markdown 结构切片 -> Ollama(qwen3-embedding)批量向量化
 *      -> 重建 Qdrant 集合 -> upsert(payload 里带回原文,供工具回传)。
 *
 * 运行(需先启动 Ollama 与 Qdrant):
 *   npx tsx scripts/ingest-repair-docs.ts
 */
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { MDocument } from '@mastra/rag';

import {
  QDRANT_COLLECTION,
  embedTexts,
  getStore,
  type RepairChunkMetadata,
} from '../src/mastra/tools/rag-client.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = join(HERE, '..', '..', 'data', 'repair_docs');

type FrontMatter = { product: string; category: string };

function parseFrontMatter(raw: string): { meta: FrontMatter; body: string } {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta: FrontMatter = { product: '未知', category: 'unknown' };
  let body = raw;
  if (match) {
    body = raw.slice(match[0].length);
    for (const line of match[1].split('\n')) {
      const [key, ...rest] = line.split(':');
      const value = rest.join(':').trim();
      if (key.trim() === 'product') meta.product = value;
      if (key.trim() === 'category') meta.category = value;
    }
  }
  return { meta, body };
}

function pickHeading(metadata: Record<string, unknown>): string | undefined {
  // markdown 切片会把各级标题写进 metadata,取最靠近的一个作为定位。
  for (const key of ['Header 3', 'Header 2', 'Header 1', 'title']) {
    const value = metadata[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

async function main(): Promise<void> {
  const files = (await readdir(DOCS_DIR)).filter((f) => f.endsWith('.md'));
  if (files.length === 0) {
    throw new Error(`在 ${DOCS_DIR} 未找到任何 .md 维修文档。`);
  }

  const records: RepairChunkMetadata[] = [];
  for (const file of files) {
    const raw = await readFile(join(DOCS_DIR, file), 'utf-8');
    const { meta, body } = parseFrontMatter(raw);
    const doc = MDocument.fromMarkdown(body);
    const chunks = await doc.chunk({
      strategy: 'markdown',
      headers: [
        ['#', 'Header 1'],
        ['##', 'Header 2'],
        ['###', 'Header 3'],
      ],
    });
    for (const chunk of chunks) {
      const text = chunk.text.trim();
      if (!text) continue;
      records.push({
        text,
        product: meta.product,
        category: meta.category,
        source: file,
        heading: pickHeading(chunk.metadata ?? {}),
      });
    }
    console.log(`  ${file}: ${chunks.length} chunks`);
  }

  console.log(`共 ${records.length} 个片段,开始向量化…`);
  const vectors = await embedTexts(records.map((r) => r.text));
  const dimension = vectors[0].length;
  console.log(`向量维度 ${dimension}`);

  const store = getStore();
  const existing = await store.listIndexes();
  if (existing.includes(QDRANT_COLLECTION)) {
    await store.deleteIndex({ indexName: QDRANT_COLLECTION });
    console.log(`已删除旧集合 ${QDRANT_COLLECTION}`);
  }
  await store.createIndex({
    indexName: QDRANT_COLLECTION,
    dimension,
    metric: 'cosine',
  });
  await store.upsert({
    indexName: QDRANT_COLLECTION,
    vectors,
    metadata: records,
  });

  console.log(
    `✅ 已写入 Qdrant 集合 ${QDRANT_COLLECTION}(${records.length} 个片段)。`,
  );
}

await main();
