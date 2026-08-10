import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const SKIP_DIRS = new Set(['.git', '.vscode', 'node_modules', 'dist', 'dev-dist']);

function walk(dir, predicate, files = []) {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue;
      walk(fullPath, predicate, files);
    } else if (predicate(fullPath)) {
      files.push(fullPath);
    }
  }
  return files;
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const sourceFiles = walk(
  root,
  file => file.endsWith('.js') || file.endsWith('.mjs')
);

for (const file of sourceFiles) {
  run('node', ['--check', file]);
}

run('node', [join('scripts', 'check-actions.mjs')]);

console.log('OK: comprobaciones de fase 1 superadas.');
