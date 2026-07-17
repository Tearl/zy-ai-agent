import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { LibSQLStore } from '@mastra/libsql';
import { Memory } from '@mastra/memory';

const projectRoot = process.env.INIT_CWD ?? process.cwd();
const defaultDatabaseUrl = pathToFileURL(
  resolve(projectRoot, 'data', 'customer-service-memory.db'),
).href;

export const customerServiceMemoryStorage = new LibSQLStore({
  id: 'customer-service-memory-storage',
  url: process.env.CUSTOMER_MEMORY_DB_URL ?? defaultDatabaseUrl,
});

export const customerServiceMemory = new Memory({
  storage: customerServiceMemoryStorage,
  options: {
    lastMessages: 20,
    semanticRecall: false,
    generateTitle: false,
  },
});
