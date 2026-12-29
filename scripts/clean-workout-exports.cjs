'use strict';
// Only generated Expo iOS exports inside this project's local QA directory.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..', '.artifacts');
const apply = process.argv.includes('--apply');
const cutoff = Date.now() - 7 * 86400000;
const entries = dir => fs.readdirSync(dir, { withFileTypes: true });
let bytes = 0, count = 0;

function inspect(dir, relative = '') {
  const files = [];
  for (const item of entries(dir)) {
    const name = relative + item.name;
    const file = path.join(dir, item.name);
    if (item.isDirectory() && ['assets', '_expo', '_expo/static', '_expo/static/js', '_expo/static/js/ios'].includes(name)) {
      const nested = inspect(file, name + '/');
      if (!nested) return;
      files.push(...nested);
    } else if (item.isFile() && /^(metadata\.json|assets\/[a-f0-9]{32}|_expo\/static\/js\/ios\/entry-[a-f0-9]{32}\.hbc)$/.test(name)) {
      const stat = fs.lstatSync(file);
      if (stat.mtimeMs >= cutoff) return;
      files.push({ name, bytes: stat.blocks * 512 });
    } else return;
  }
  return files;
}

function scan(dir, depth) {
  for (const item of entries(dir)) {
    if (!item.isDirectory()) continue;
    const child = path.join(dir, item.name);
    if (['bundle', 'ios-export'].includes(item.name)) {
      const files = inspect(child);
      if (!files?.some(f => f.name === 'metadata.json') || !files.some(f => f.name.endsWith('.hbc'))) continue;
      const size = files.reduce((total, f) => total + f.bytes, 0);
      console.log(path.relative(root, child), size);
      if (apply) fs.rmSync(child, { recursive: true });
      bytes += size;
      count++;
    } else if (depth === 0 && /^[a-z0-9-]+-\d{4}-\d{2}-\d{2}$/.test(item.name)) scan(child, 1);
    else if (depth === 1 && /^(visual-\d+|native-\d{4}-\d{2}-\d{2})$/.test(item.name)) scan(child, 2);
  }
}
if (fs.existsSync(root) && fs.lstatSync(root).isDirectory()) scan(root, 0);
console.log(JSON.stringify({ mode: apply ? 'removed' : 'preview', count, allocatedBytes: bytes }));
