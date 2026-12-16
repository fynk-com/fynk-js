import { afterAll, afterEach, beforeAll } from 'vitest';
import { Fynk, type FynkOptions } from '../src/index.ts';
import { startMockServer } from './mock-server.mjs';

export const UUID = '14e82085-6e94-48c7-9b9b-15bc5c4656d4';

export let server: Awaited<ReturnType<typeof startMockServer>>;

/** Starts a mock server for the tests of the file that calls this. */
export function useMockServer() {
  beforeAll(async () => {
    server = await startMockServer();
  });
  afterEach(() => server.reset());
  afterAll(() => server.close());
}

export function createFynk(options: FynkOptions = {}): Fynk {
  return new Fynk({ token: 'secret-token', baseUrl: server.baseUrl, ...options });
}
