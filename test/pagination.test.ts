import { expect, test } from 'vitest';
import type { FynkError } from '../src/index.ts';
import { createFynk, server, useMockServer } from './setup.ts';

useMockServer();

const pageOf = (names: string[], current_page: number, last_page: number) => () => ({
  body: {
    data: names.map((name) => ({ name })),
    meta: { current_page, last_page, per_page: 2, total: 5 },
  },
});

test('iterates over the items of all pages and keeps the filters', async () => {
  server.reply('v1.templates.index', pageOf(['a', 'b'], 1, 3), pageOf(['c', 'd'], 2, 3), pageOf(['e'], 3, 3));

  const names: string[] = [];
  for await (const template of createFynk().templates.list({ per_page: 2, filter: { query: 'NDA' } })) {
    names.push(template.name);
  }

  expect(names).toEqual(['a', 'b', 'c', 'd', 'e']);
  expect(server.requests.map(({ query }) => query)).toEqual([
    'per_page=2&filter[query]=NDA',
    'per_page=2&filter[query]=NDA&page=2',
    'per_page=2&filter[query]=NDA&page=3',
  ]);
});

test('does not load pages that are not needed', async () => {
  server.reply('v1.templates.index', pageOf(['a', 'b'], 1, 3));
  for await (const _ of createFynk().templates.list()) break;
  expect(server.requests).toHaveLength(1);
});

test('starts at the given page', async () => {
  server.reply('v1.templates.index', pageOf(['c'], 2, 3), pageOf(['d'], 3, 3));
  for await (const _ of createFynk().templates.list({ page: 2 })) {
    // only the requests matter here
  }
  expect(server.requests.map(({ query }) => query)).toEqual(['page=2', 'page=3']);
});

test('returns one page when awaited, without requesting it twice', async () => {
  server.reply('v1.templates.index', pageOf(['a', 'b'], 1, 3));
  const list = createFynk().templates.list();
  expect(server.requests).toHaveLength(0);

  const page = await list;
  expect(page.data.map(({ name }) => name)).toEqual(['a', 'b']);
  expect(page.meta.total).toBe(5);
  expect(await list).toBe(page);
  expect(server.requests).toHaveLength(1);
});

test('rejects if the request fails', async () => {
  server.reply('v1.templates.index', () => ({ status: 403, body: { message: 'Forbidden' } }));
  await expect(createFynk().templates.list()).rejects.toThrow('Forbidden');
});

test('supports `catch` and `finally` like a promise', async () => {
  server.reply('v1.templates.index', () => ({ status: 403, body: { message: 'Forbidden' } }), pageOf(['a'], 1, 1));
  let finished = false;

  const message = await createFynk()
    .templates.list()
    .catch((error: FynkError) => error.message);
  const page = await createFynk()
    .templates.list()
    .finally(() => {
      finished = true;
    });

  expect(message).toBe('Forbidden');
  expect(page.data).toEqual([{ name: 'a' }]);
  expect(finished).toBe(true);
});
