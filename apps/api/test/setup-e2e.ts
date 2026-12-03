import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

if (process.env.DATABASE_URL_TEST) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
  process.env.DIRECT_URL = process.env.DATABASE_URL_TEST;
}

process.env.STORAGE_LOCAL_DIR = path.join(os.tmpdir(), `risiti-e2e-uploads-${process.pid}`);
process.env.NODE_ENV = 'test';
