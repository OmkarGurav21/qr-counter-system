import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const cloudflareDir = __dirname;
const wranglerJs = path.join(cloudflareDir, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

console.log('Building frontend for Cloudflare Workers...');
execSync('node cloudflare/build-frontend.mjs', {
  cwd: rootDir,
  stdio: 'inherit',
});

if (!fs.existsSync(wranglerJs)) {
  console.log('Installing Wrangler locally in cloudflare/...');
  execSync('npm install --no-audit --no-fund', {
    cwd: cloudflareDir,
    stdio: 'inherit',
  });
}

console.log('Deploying Worker + Static Assets + D1 + Durable Objects...');
execFileSync(
  process.execPath,
  [wranglerJs, 'deploy', '--config', 'cloudflare/wrangler.jsonc'],
  {
    cwd: rootDir,
    stdio: 'inherit',
  }
);
