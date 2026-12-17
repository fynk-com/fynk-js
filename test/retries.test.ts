import { expect, test } from 'vitest';
import { FynkApiError, FynkConnectionError } from '../src/index.ts';
import { createFynk, server, UUID, useMockServer } from './setup.ts';

useMockServer();

const CREATE = 'v1.documents.create-from-template';
const SHOW = 'v1.documents.show';

const rateLimited = (retryAfter: string) => () => ({ status: 429, headers: { 'Retry-After': retryAfter } });
const unavailable = () => ({ status: 503, headers: { 'Retry-After': '0' } });
const disconnect = () => 'disconnect' as const;

const create = (fynk = createFynk()) => fynk.documents.createFromTemplate({ template_uuid: UUID });

test('waits as long as Retry-After says, then repeats any request', async () => {
  server.reply(CREATE, rateLimited('1'));
  const start = performance.now();
  await create();
  expect(performance.now() - start).toBeGreaterThan(950);
  expect(server.requests).toHaveLength(2);
});

test('waits a moment even if Retry-After is 0', async () => {
  server.reply(CREATE, rateLimited('0'), rateLimited('0'));
  const start = performance.now();
  await create();
  expect(performance.now() - start).toBeGreaterThan(1400);
  expect(server.requests).toHaveLength(3);
});

test('does not wait longer than a minute', async () => {
  server.reply(CREATE, rateLimited('61'));
  const error = await create().catch((error) => error);
  expect(error).toBeInstanceOf(FynkApiError);
  expect(error.status).toBe(429);
  expect(error.headers.get('Retry-After')).toBe('61');
  expect(server.requests).toHaveLength(1);
});

test('gives up after `maxRetries`', async () => {
  server.reply(SHOW, unavailable, unavailable, unavailable, unavailable);
  await expect(createFynk().documents.get(UUID)).rejects.toMatchObject({ status: 503 });
  expect(server.requests).toHaveLength(3);

  server.reset();
  server.reply(SHOW, unavailable);
  await expect(createFynk({ maxRetries: 0 }).documents.get(UUID)).rejects.toMatchObject({ status: 503 });
  expect(server.requests).toHaveLength(1);
});

test('repeats GET, PUT and DELETE after a server error', async () => {
  server.reply(SHOW, unavailable);
  server.reply('v1.documents.update', unavailable);
  server.reply('v1.documents.destroy', unavailable);
  const { documents } = createFynk();
  await documents.get(UUID);
  await documents.update(UUID, { name: 'NDA' });
  await documents.delete(UUID);
  expect(server.requests.map(({ method }) => method)).toEqual(['GET', 'GET', 'PUT', 'PUT', 'DELETE', 'DELETE']);
});

test('never repeats a POST that might have created a document', async () => {
  server.reply(CREATE, unavailable);
  await expect(create()).rejects.toMatchObject({ status: 503 });
  expect(server.requests).toHaveLength(1);

  server.reset();
  server.reply(CREATE, disconnect);
  await expect(create()).rejects.toBeInstanceOf(FynkConnectionError);
  expect(server.requests).toHaveLength(1);
});

test('repeats a GET after a broken connection', async () => {
  server.reply(SHOW, disconnect);
  await createFynk().documents.get(UUID);
  expect(server.requests).toHaveLength(2);
});

test('does not repeat a request that the API rejected', async () => {
  server.reply(SHOW, () => ({ status: 404, body: { message: 'Not Found' } }));
  await expect(createFynk().documents.get(UUID)).rejects.toThrow('Not Found');
  expect(server.requests).toHaveLength(1);
});

test('can be cancelled while it waits', async () => {
  server.reply(SHOW, rateLimited('30'));
  const request = createFynk().documents.get(UUID, { signal: AbortSignal.timeout(50) });
  await expect(request).rejects.toMatchObject({ name: 'TimeoutError' });
});
