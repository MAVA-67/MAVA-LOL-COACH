import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const targets = ['server.mjs', 'public/app.js'];
for (const dir of ['src', 'desktop']) {
  for (const entry of fs.readdirSync(dir)) {
    if (/\.(mjs|cjs|js)$/i.test(entry)) {
      targets.push(path.join(dir, entry));
    }
  }
}

let failed = 0;
for (const file of targets) {
  const res = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (res.status !== 0) {
    console.error(`Syntax check failed: ${file}`);
    failed++;
  }
}

if (failed > 0) process.exit(1);
console.log(`Syntax OK (${targets.length} files verified).`);
