const { spawnSync } = require('node:child_process');
const path = require('node:path');
require('dotenv/config');

const apiDir = path.resolve(__dirname, '..');
const testDbUrl = process.env.DATABASE_URL_TEST || process.env.DATABASE_URL;
if (!testDbUrl) {
  console.error('DATABASE_URL_TEST or DATABASE_URL must be set to run e2e tests.');
  process.exit(1);
}

const childEnv = {
  ...process.env,
  DATABASE_URL: testDbUrl,
  DIRECT_URL: testDbUrl,
};

const migrate = spawnSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
  cwd: apiDir,
  env: childEnv,
  stdio: 'inherit',
});
if (migrate.status !== 0) {
  process.exit(migrate.status ?? 1);
}

const extraArgs = process.argv.slice(2);
const jestRun = spawnSync(
  'node',
  [
    '--experimental-vm-modules',
    './node_modules/jest/bin/jest.js',
    '--config',
    './test/jest-e2e.json',
    '--runInBand',
    ...extraArgs,
  ],
  {
    cwd: apiDir,
    env: childEnv,
    stdio: 'inherit',
  },
);
process.exit(jestRun.status ?? 1);
