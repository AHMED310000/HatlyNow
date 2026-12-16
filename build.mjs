// Builds dist/worker.js: one self-contained file (HTML + key inlined) that can be pasted into the Cloudflare dashboard.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const src = readFileSync('src/worker.js', 'utf8');
const html = readFileSync('src/index.html', 'utf8');
const key = readFileSync('src/validation-key.txt', 'utf8');
const sw = readFileSync('src/sw.js', 'utf8'), icons = readFileSync('src/icons.json', 'utf8').trim();
const out = src
  .replace("import INDEX_HTML from './index.html';", `const INDEX_HTML = ${JSON.stringify(html)};`)
  .replace("import SW_JS from './sw.js';", `const SW_JS = ${JSON.stringify(sw)};`)
  .replace("import ICONS from './icons.json';", `const ICONS = ${icons};`)
  .replace("import KEY_TXT from './validation-key.txt';", `const KEY_TXT = ${JSON.stringify(key)};`);
if (out.includes('import ')) throw new Error('unresolved import');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/worker.js', out);
console.log('dist/worker.js', out.length, 'bytes');
