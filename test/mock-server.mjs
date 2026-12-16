/**
 * A stand-in for the fynk API. It only accepts requests that match an operation in `openapi.json` and answers with the
 * examples from there. Uploads and downloads go to a second server, because the real storage is a different host too.
 *
 * Plain JavaScript, so that `scripts/test-package.mjs` can also use it with Node versions that do not run TypeScript.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

/**
 * @typedef {object} RecordedRequest
 * @property {string | undefined} operationId
 * @property {string} method
 * @property {string} path
 * @property {string} query the decoded query string
 * @property {import('node:http').IncomingHttpHeaders} headers
 * @property {any} body parsed JSON, or the text if it is something else
 */
/** @typedef {{ status?: number, headers?: Record<string, string>, body?: unknown }} Reply */
/** @typedef {(request: RecordedRequest) => Reply | 'disconnect'} Handler */

export const spec = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'));
export const PDF = '%PDF-1.7 mock';

const operations = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => ({
    operation,
    method: method.toUpperCase(),
    pattern: new RegExp(`^/v1/api${path.replace(/\{\w+\}/g, '[^/]+')}$`),
  })),
);

export const operationIds = operations.map(({ operation }) => operation.operationId);

export async function startMockServer() {
  /** @type {RecordedRequest[]} */
  const requests = [];
  /** @type {RecordedRequest[]} */
  const storageRequests = [];
  /** @type {Map<string, Handler[]>} */
  const replies = new Map();

  const storage = await listen(async (request, response) => {
    storageRequests.push(await record(request));
    if (request.method === 'GET') response.writeHead(200, { 'Content-Type': 'application/pdf' }).end(PDF);
    else response.writeHead(204).end();
  });

  const api = await listen(async (request, response) => {
    const recorded = await record(request);
    const match = operations.find(({ method, pattern }) => method === recorded.method && pattern.test(recorded.path));
    recorded.operationId = match?.operation.operationId;
    requests.push(recorded);

    const handler = replies.get(recorded.operationId ?? '')?.shift();
    const reply = handler?.(recorded) ?? (match ? defaultReply(match.operation, storage.url) : { status: 404 });
    if (reply === 'disconnect') {
      request.socket.destroy();
      return;
    }
    const { status = 200, headers = { 'Content-Type': 'application/json' }, body } = reply;
    response.writeHead(status, headers).end(typeof body === 'string' ? body : JSON.stringify(body));
  });

  return {
    baseUrl: `${api.url}/v1/api`,
    storageUrl: storage.url,
    requests,
    storageRequests,
    /**
     * Sets the replies to the next requests for an operation. After these, it gets the default reply again.
     * @param {string} operationId
     * @param {...Handler} handlers
     */
    reply(operationId, ...handlers) {
      replies.set(operationId, handlers);
    },
    reset() {
      requests.length = 0;
      storageRequests.length = 0;
      replies.clear();
    },
    close() {
      api.close();
      storage.close();
    },
  };
}

/**
 * @param {any} operation
 * @param {string} storageUrl
 * @returns {Reply}
 */
function defaultReply(operation, storageUrl) {
  const [status = '200', response] = Object.entries(operation.responses).find(([code]) => /^[23]/.test(code)) ?? [];
  if (status === '204') return { status: 204 };
  if (status === '302') return { status: 302, headers: { Location: `${storageUrl}/latest.pdf` } };

  const body = /** @type {any} */ (example(response.content['application/json'].schema));
  if (operation.operationId.startsWith('v1.file-uploads.')) {
    body.data.url = `${storageUrl}/upload`;
    body.data.fields = { key: 'tmp/1', 'Content-Type': 'application/pdf', policy: 'abc' };
  }
  return { status: Number(status), body };
}

/**
 * @param {any} schema
 * @param {string[]} parents the names of the schemas this one is inside of, to stop at circular references
 * @returns {unknown}
 */
function example(schema, parents = []) {
  if (schema.$ref) {
    const name = schema.$ref.split('/').pop();
    return parents.includes(name) ? null : example(spec.components.schemas[name], [...parents, name]);
  }
  if (schema.examples) return schema.examples[0];
  if (schema.enum) return schema.enum[0];
  if (schema.anyOf) return example(schema.anyOf[0], parents);

  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (type === 'array') return [example(schema.items, parents)];
  if (type === 'object') {
    const properties = Object.entries(schema.properties ?? {});
    return Object.fromEntries(properties.map(([name, value]) => [name, example(value, parents)]));
  }
  return { string: 'text', integer: 1, number: 1, boolean: true }[/** @type {string} */ (type)] ?? null;
}

/**
 * @param {import('node:http').IncomingMessage} request
 * @returns {Promise<RecordedRequest>}
 */
async function record(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString();
  const url = new URL(request.url ?? '', 'http://localhost');
  const isJson = request.headers['content-type'] === 'application/json';

  return {
    operationId: undefined,
    method: request.method ?? '',
    path: url.pathname,
    query: decodeURIComponent(url.search.slice(1)),
    headers: request.headers,
    body: isJson ? JSON.parse(text) : text,
  };
}

/** @param {import('node:http').RequestListener} listener */
async function listen(listener) {
  const server = createServer(listener);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());

  return {
    url: `http://127.0.0.1:${port}`,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
