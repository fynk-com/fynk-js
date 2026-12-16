/** Generates `src/generated` and `api.md` from `openapi.json`. Run it with `npm run generate`. */
import { readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@hey-api/openapi-ts';
import { prepareSpec } from './overlay.ts';
import { generateResources } from './resources.ts';

const root = new URL('../', import.meta.url);
const spec = prepareSpec(JSON.parse(await readFile(new URL('openapi.json', root), 'utf8')));

await createClient({
  input: spec,
  output: { path: new URL('src/generated', root).pathname, entryFile: false },
  plugins: ['@hey-api/typescript'],
  logs: { level: 'warn' },
});

const { code, reference } = generateResources(spec);
await writeFile(new URL('src/generated/resources.gen.ts', root), code);
await writeFile(new URL('api.md', root), reference);
