#!/usr/bin/env node
// Zero-dependency unit test runner for pure JS logic in wait-web-next.
// Uses Node.js built-in test runner (Node 18+).

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readdirSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

const testFiles = readdirSync(join(__dirname, 'src/shared/utils'))
  .filter(f => f.endsWith('.test.js') || f.endsWith('.test.mjs'))
  .sort();

if (testFiles.length === 0) {
  console.log('No test files found.');
  process.exit(0);
}

let failures = 0;

for (const file of testFiles) {
  const filePath = join(__dirname, 'src/shared/utils', file);
  const child = spawn('node', ['--test', filePath], { stdio: 'inherit' });
  await new Promise((resolve) => {
    child.on('close', (code) => {
      if (code !== 0) failures++;
      resolve(undefined);
    });
  });
}

if (failures > 0) {
  console.error(`\n${failures} test file(s) failed.`);
  process.exit(1);
} else {
  console.log('\nAll test files passed.');
}
