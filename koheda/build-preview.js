// Writes dist/index.html: the same page, running on marked sample data with no server.
import { STORES } from './stores.js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync(new URL('public/index.html', import.meta.url), 'utf8');
mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('dist/index.html', import.meta.url), html.replace('data-mode="live"', 'data-mode="preview"').replaceAll('{{SITES}}', STORES.length + 1));
