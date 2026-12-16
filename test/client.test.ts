import { afterEach, describe, expect, test, vi } from 'vitest';
import packageJson from '../package.json' with { type: 'json' };
import { Fynk, FynkError } from '../src/index.ts';
import { spec } from './mock-server.mjs';
import { createFynk, server, UUID, useMockServer } from './setup.ts';

useMockServer();
afterEach(() => vi.unstubAllEnvs());

describe('token', () => {
  test('comes from FYNK_TOKEN if it is not passed', async () => {
    vi.stubEnv('FYNK_TOKEN', 'token-from-env\n');
    await new Fynk({ baseUrl: server.baseUrl }).me();
    expect(server.requests[0]?.headers.authorization).toBe('Bearer token-from-env');
  });

  test('is required', () => {
    vi.stubEnv('FYNK_TOKEN', '');
    expect(() => new Fynk()).toThrow(/Pass it as `new Fynk\({ token }\)` or set the environment variable FYNK_TOKEN/);
  });
});

describe('request', () => {
  test('identifies the SDK and asks for the API version it was generated from', async () => {
    await createFynk().me();
    expect(server.requests[0]?.headers).toMatchObject({
      accept: 'application/json',
      'fynk-api-version': spec.info.version,
      'user-agent': `fynk-js/${packageJson.version}`,
    });
  });

  test('uses the options of the client', async () => {
    const customFetch = vi.fn(fetch);
    const fynk = createFynk({ apiVersion: '2027-01-01', baseUrl: `${server.baseUrl}/`, fetch: customFetch });
    await fynk.me();
    expect(server.requests[0]).toMatchObject({ path: '/v1/api/me', headers: { 'fynk-api-version': '2027-01-01' } });
    expect(customFetch).toHaveBeenCalledOnce();
  });

  test('turns lists and booleans in filters into the format of the API', async () => {
    await createFynk().documents.list({
      per_page: 50,
      filter: {
        archived: false,
        stages: ['draft', 'review'],
        query: 'R&D',
        number_of_units: '100,200',
        ...({ tags: undefined } as object),
      },
    });
    expect(server.requests[0]?.query).toBe(
      'per_page=50&filter[archived]=false&filter[stages]=draft,review&filter[query]=R&D&filter[number_of_units]=100,200',
    );
  });

  test('sends the body as JSON and returns the content of `data`', async () => {
    const document = await createFynk().documents.createFromTemplate({
      template_uuid: UUID,
      initial_stage: 'signing',
      parties: { Employee: { entity_name: 'Alex Smith' } },
      signatories: { Employee: [{ email: 'alex.smith@example.com', first_name: 'Alex' }] },
    });
    expect(server.requests[0]?.body.signatories).toEqual({
      Employee: [{ email: 'alex.smith@example.com', first_name: 'Alex' }],
    });
    expect(document).toMatchObject({ name: 'Kundenvertrag Muster GmbH', origin: 'signed_pdf' });
  });

  test.each(['', '..', '../templates', undefined])('rejects %j as a UUID', async (uuid) => {
    const request = createFynk().documents.delete(uuid as string);
    await expect(request).rejects.toThrow('Expected the UUID of the document');
    expect(server.requests).toEqual([]);
  });

  test('can be cancelled', async () => {
    const request = createFynk().documents.get(UUID, { signal: AbortSignal.abort() });
    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});

test('points to the base URL if the answer is not JSON', async () => {
  server.reply('v1.api-tokens.show-me', () => ({ headers: { 'Content-Type': 'text/html' }, body: '<html>' }));
  await expect(createFynk().me()).rejects.toThrow(new FynkError('GET /me did not return JSON. Is the base URL right?'));
});

test('rejects a base URL that is not a URL', () => {
  expect(() => new Fynk({ token: 'x', baseUrl: 'app.fynk.com' })).toThrow('The base URL is not a valid URL');
});

test('the types follow the corrected spec', () => {
  const fynk = createFynk();
  const calls = () => [
    // @ts-expect-error parties and signatories are keyed by party, not lists
    fynk.documents.createFromTemplate({ template_uuid: UUID, parties: [{ entity_name: 'Alex Smith' }] }),
    // @ts-expect-error
    fynk.documents.createFromTemplate({ template_uuid: UUID, signatories: [{ email: 'alex.smith@example.com' }] }),
    // @ts-expect-error
    fynk.documents.list({ filter: { stages: ['signed'] } }),
  ];
  expect(calls).toBeTypeOf('function');
});
