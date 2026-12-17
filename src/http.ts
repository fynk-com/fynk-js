import { setTimeout as sleep } from 'node:timers/promises';
import { version } from '../package.json';
import { FynkApiError, FynkConnectionError, FynkError } from './errors.js';
import { type Page, PagedList } from './pagination.js';

/** Repeating one of these leads to the same result. A repeated POST could create a second document. */
const REPEATABLE_METHODS = ['GET', 'PUT', 'DELETE'];

/** A longer wait is an error for the caller to handle, not something to sit through silently. */
const MAX_WAIT_SECONDS = 60;

export interface RequestOptions {
  /** Cancels the request and any retries, e.g. `AbortSignal.timeout(10_000)`. */
  signal?: AbortSignal | undefined;
}

export interface HttpConfig {
  token: string;
  baseUrl: string;
  apiVersion: string;
  maxRetries: number;
  fetch: typeof fetch | undefined;
}

interface RequestInput extends RequestOptions {
  path?: Record<string, string>;
  query?: object | undefined;
  body?: object | undefined;
}

export class Http {
  readonly #config: HttpConfig;

  constructor(config: HttpConfig) {
    this.#config = config;
  }

  /** Sends a request and returns the `data` of the response. */
  async request<T>(method: string, path: string, input: RequestInput = {}): Promise<T> {
    const response = await this.#requestJson<{ data: T } | undefined>(method, path, input);
    return response?.data as T;
  }

  list<T>(path: string, { query, ...input }: RequestInput): PagedList<T> {
    return new PagedList((page) =>
      this.#requestJson<Page<T>>('GET', path, { query: page ? { ...query, page } : query, ...input }),
    );
  }

  async download(path: string, input: RequestInput): Promise<Uint8Array> {
    const content = await this.#send('GET', path, input, (response) => response.arrayBuffer());
    return new Uint8Array(content);
  }

  /** Uploads a form to the storage, which is not part of the API and must not get the token. */
  async upload(url: string, form: FormData, { signal }: RequestOptions = {}): Promise<void> {
    // A repeated upload overwrites the same file, so this POST is safe to repeat.
    await this.#fetch(url, { method: 'POST', body: form, signal: signal ?? null }, true, (response) => response.text());
  }

  async #requestJson<T>(method: string, path: string, input: RequestInput): Promise<T> {
    const text = await this.#send(method, path, input, (response) => response.text());
    if (!text) return undefined as T;
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new FynkError(`${method} ${path} did not return JSON. Is the base URL right?`, { cause });
    }
  }

  async #send<T>(
    method: string,
    path: string,
    { path: pathParameters, query, body, signal }: RequestInput,
    read: (response: Response) => Promise<T>,
  ): Promise<T> {
    const { token, baseUrl, apiVersion } = this.#config;
    const url = baseUrl + fillPath(path, pathParameters) + toQueryString(query);
    const headers = new Headers({
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Fynk-Api-Version': apiVersion,
      'User-Agent': `fynk-js/${version}`,
      ...(body && { 'Content-Type': 'application/json' }),
    });
    const init = { method, headers, body: body ? JSON.stringify(body) : null, signal: signal ?? null };

    return this.#fetch(url, init, REPEATABLE_METHODS.includes(method), read);
  }

  async #fetch<T>(
    url: string,
    init: RequestInit,
    isRepeatable: boolean,
    read: (response: Response) => Promise<T>,
  ): Promise<T> {
    const fetch = this.#config.fetch ?? globalThis.fetch;
    const request = `${init.method} ${url}`;

    for (let attempt = 0; ; attempt++) {
      let error: FynkApiError | FynkConnectionError;
      try {
        const response = await fetch(url, init);
        if (response.ok) return await read(response);
        error = new FynkApiError(request, response, await response.text());
      } catch (cause) {
        init.signal?.throwIfAborted();
        error = new FynkConnectionError(`${request} failed: the connection could not be made or broke off`, { cause });
      }

      const wait = attempt < this.#config.maxRetries ? secondsToWait(error, isRepeatable, attempt) : undefined;
      if (wait === undefined || wait > MAX_WAIT_SECONDS) throw error;
      await sleep(wait * 1000, undefined, { signal: init.signal ?? undefined }).catch(() =>
        init.signal?.throwIfAborted(),
      );
    }
  }
}

/** Returns undefined if the request must not be repeated. */
function secondsToWait(error: FynkApiError | FynkConnectionError, isRepeatable: boolean, attempt: number) {
  const status = error instanceof FynkApiError ? error.status : undefined;
  // The rate limit rejects a request before it is processed, so any request can be repeated.
  const canRetry = status === 429 || (isRepeatable && (status === undefined || status >= 500));
  if (!canRetry) return undefined;

  const retryAfter = error instanceof FynkApiError ? parseRetryAfter(error.headers.get('Retry-After')) : undefined;
  const backoff = 0.5 * 2 ** attempt * (1 + Math.random() / 2);
  // At the end of a rate limit window the API says 0, shortly before it accepts requests again.
  return Math.max(retryAfter ?? 0, backoff);
}

/** The header is a number of seconds or, from some proxies, a date. */
function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (!Number.isNaN(seconds)) return Math.max(0, seconds);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, (date - Date.now()) / 1000);
}

function fillPath(path: string, parameters: Record<string, string> = {}): string {
  return path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = parameters[name];
    // Also keeps values like "../" from turning the request into a different one.
    if (typeof value !== 'string' || !/^[\w-]+$/.test(value)) {
      throw new FynkError(`Expected the UUID of the ${name}, got ${JSON.stringify(value)}`);
    }
    return value;
  });
}

/** `{ filter: { stages: ['draft', 'review'] } }` becomes `?filter[stages]=draft,review`. */
function toQueryString(query: object = {}): string {
  const parameters = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    const isGroup = typeof value === 'object' && value !== null && !Array.isArray(value);
    const entries = isGroup ? Object.entries(value).map(([key, item]) => [`${name}[${key}]`, item]) : [[name, value]];
    for (const [key, item] of entries) {
      if (item !== undefined && item !== null) parameters.append(key, String(item));
    }
  }
  return parameters.size > 0 ? `?${parameters}` : '';
}
