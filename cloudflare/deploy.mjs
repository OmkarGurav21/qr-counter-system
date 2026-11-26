import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const frontendDir = path.join(rootDir, 'frontend');

console.log('Building frontend for Cloudflare Workers...');
execSync('node cloudflare/build-frontend.mjs', {
  cwd: rootDir,
  stdio: 'inherit',
});

console.log('Deploying Worker + Static Assets + D1 + Durable Objects...');
execSync('npx --yes wrangler deploy --config cloudflare/wrangler.jsonc', {
  cwd: rootDir,
  stdio: 'inherit',
});
