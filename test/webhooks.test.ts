import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FynkWebhookError, type VerifyWebhookOptions, verifyWebhook } from '../src/index.ts';

// The example from the reference implementation of Standard Webhooks, to be sure that both calculate the same.
const secret = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
const id = 'msg_p5jXN8AQM9LWM0D4loKWxJek';
const timestamp = '1614265330';
const body = '{"test": 2432232314}';
const signature = 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=';
const headers = { 'webhook-id': id, 'webhook-timestamp': timestamp, 'webhook-signature': signature };

const verify = (options: Partial<VerifyWebhookOptions> = {}) => verifyWebhook({ body, headers, secret, ...options });

beforeEach(() => {
  vi.useFakeTimers({ now: Number(timestamp) * 1000 });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('accepts', () => {
  test.each<[string, Partial<VerifyWebhookOptions>]>([
    ['a plain object of headers', {}],
    ['a Headers object', { headers: new Headers(headers) }],
    [
      'header names in any case',
      { headers: { 'Webhook-Id': id, 'Webhook-Timestamp': timestamp, 'Webhook-Signature': signature } },
    ],
    ['a body in bytes', { body: Buffer.from(body) }],
    ['a secret without its prefix', { secret: secret.replace('whsec_', '') }],
    [
      'one valid signature among others',
      { headers: { ...headers, 'webhook-signature': `v1,AAAA v1a,x ${signature}` } },
    ],
    [
      'a signature in the URL',
      { headers: {}, url: `/webhooks?wh_id=${id}&wh_ts=${timestamp}&wh_sig=${encodeURIComponent(signature)}` },
    ],
  ])('%s', (_, options) => {
    expect(verify(options)).toEqual({ test: 2432232314 });
  });
});

describe('rejects', () => {
  const otherKey = createHmac('sha256', 'other').update(`${id}.${timestamp}.${body}`).digest('base64');

  test.each<[string, Partial<VerifyWebhookOptions>, string]>([
    ['a changed body', { body: body.replace('2', '3') }, 'signature of the webhook is wrong'],
    [
      'a signature made with another secret',
      { headers: { ...headers, 'webhook-signature': `v1,${otherKey}` } },
      'wrong',
    ],
    [
      'a signature of another version',
      { headers: { ...headers, 'webhook-signature': `v2,${signature.slice(3)}` } },
      'wrong',
    ],
    ['a changed ID', { headers: { ...headers, 'webhook-id': 'msg_other' } }, 'wrong'],
    ['a request without a signature', { headers: {} }, 'no webhook signature'],
    ['a timestamp that is not a number', { headers: { ...headers, 'webhook-timestamp': 'now' } }, 'timestamp'],
    ['a missing secret', { secret: '' }, 'secret of the webhook is missing'],
    ['a body that is already parsed', { body: { test: 1 } as unknown as string }, 'raw request body'],
  ])('%s', (_, options, message) => {
    expect(() => verify(options)).toThrow(FynkWebhookError);
    expect(() => verify(options)).toThrow(message);
  });

  test.each([-301, 301])('a request that is %i seconds away from now', (seconds) => {
    vi.setSystemTime((Number(timestamp) + seconds) * 1000);
    expect(() => verify()).toThrow('too far from the current time');
    expect(verify({ toleranceSeconds: 600 })).toBeTruthy();
  });
});
