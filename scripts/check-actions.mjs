import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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

function extractDataActions(filePath) {
  const content = readFileSync(filePath, 'utf8');
  return [...content.matchAll(/data-action=["'`]([^"'`]+)["'`]/g)].map(match => match[1]);
}

function extractActionBlocks(source) {
  const blocks = [];
  const marker = 'const actions = {';
  let index = source.indexOf(marker);

  while (index !== -1) {
    const start = source.indexOf('{', index);
    let depth = 0;

    for (let i = start; i < source.length; i++) {
      if (source[i] === '{') depth++;
      if (source[i] === '}') depth--;
      if (depth === 0) {
        blocks.push(source.slice(start + 1, i));
        index = source.indexOf(marker, i);
        break;
      }
    }
  }

  return blocks;
}

function extractRegisteredActions() {
  const source = readFileSync(join(root, 'js', 'ui', 'bindActions.js'), 'utf8');
  const registered = new Set();

  for (const block of extractActionBlocks(source)) {
    for (const match of block.matchAll(/^\s*(?:['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))\s*(?::|,)/gm)) {
      registered.add(match[1] || match[2]);
    }
  }

  return registered;
}

const actionFiles = walk(
  root,
  file => file.endsWith('.html') || file.endsWith('.js')
);

const used = new Set(actionFiles.flatMap(extractDataActions));
const registered = extractRegisteredActions();
const missing = [...used].filter(action => !registered.has(action)).sort();

if (missing.length) {
  console.error('Acciones data-action sin registrar:');
  for (const action of missing) console.error(`- ${action}`);
  process.exit(1);
}

console.log(`OK: ${used.size} acciones data-action registradas.`);
