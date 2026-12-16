import { createHmac, timingSafeEqual } from 'node:crypto';
import { FynkWebhookError } from './errors.js';
import type { CommentType } from './generated/resources.gen.js';

/** The body of a webhook request in the "Default" delivery format. */
export interface WebhookDelivery {
  /** One or more events, which can be of different types. */
  events: WebhookEvent[];
  timestamp: string;
}

/** Check `type` to find out which event it is and what `data` contains. */
export type WebhookEvent =
  | Event<'document.signed_by_all_parties' | 'document.moved_to_stage.signing'>
  | Event<
      'document.checkpoint.approved' | 'document.checkpoint.canceled' | 'document.checkpoint.rejected',
      { checkpoint: { uuid: string; document_stage: 'review' | 'signing' } }
    >
  | Event<'document.comment.created', { comment: { uuid: string; type: CommentType } }>
  | Event<
      'document.party.ready_for_signing',
      { party: { uuid: string; ref_uuid: string; reference: string; entity_name: string | null } }
    >
  | Event<
      | 'document.reminder.cancellation_notice_period'
      | 'document.reminder.effective'
      | 'document.reminder.expiring'
      | 'document.reminder.renewal',
      { reminder_about_date: string }
    >;

// The condition is always true. It splits the union, so that each event type gets a member of its own.
type Event<Type extends string, Data = unknown> = Type extends string
  ? {
      /** Unique ID of the event. It stays the same when fynk repeats a delivery. */
      uuid: string;
      type: Type;
      /** When the event happened. */
      timestamp: string;
      data: { document: { uuid: string; name: string } } & Data;
    }
  : never;

type WebhookHeaders = { get(name: string): string | null } | Record<string, string | string[] | undefined>;

export interface VerifyWebhookOptions {
  /** The request body exactly as received. Parsing and serializing it again breaks the signature. */
  body: string | Uint8Array;
  /** The headers of the request, e.g. `request.headers`. */
  headers?: WebhookHeaders | undefined;
  /** The URL of the request. Only needed if the signature location of the webhook is "Query parameter". */
  url?: string | URL | undefined;
  /** The signing secret from the webhook settings in fynk. It starts with `whsec_`. */
  secret: string;
  /** How far the timestamp may be from the current time. Defaults to 5 minutes. */
  toleranceSeconds?: number | undefined;
}

/**
 * Checks that a webhook request was sent by fynk and returns its content.
 *
 * The signature follows [Standard Webhooks](https://www.standardwebhooks.com/).
 *
 * @throws {FynkWebhookError} if the signature is missing, wrong or too old. Answer with status 400 in that case.
 */
export function verifyWebhook(options: VerifyWebhookOptions): WebhookDelivery {
  const { body, secret, toleranceSeconds = 5 * 60 } = options;
  if (typeof body !== 'string' && !(body instanceof Uint8Array)) {
    throw new FynkWebhookError('Pass the raw request body as a string or Buffer, not the parsed JSON');
  }

  const key = Buffer.from(secret?.replace(/^whsec_/, '') ?? '', 'base64');
  if (key.length === 0) {
    throw new FynkWebhookError('The signing secret of the webhook is missing');
  }

  const { id, timestamp, signatures } = readSignature(options);
  if (!id || !timestamp || !signatures) {
    throw new FynkWebhookError('The request has no webhook signature');
  }

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  // Written this way around, because the age is NaN if the timestamp is not a number.
  if (!(age <= toleranceSeconds)) {
    throw new FynkWebhookError('The timestamp of the webhook is too far from the current time');
  }

  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.`).update(body).digest();
  const isValid = signatures.split(' ').some((versioned) => {
    const [version, signature = ''] = versioned.split(',');
    const actual = Buffer.from(signature, 'base64');
    return version === 'v1' && actual.length === expected.length && timingSafeEqual(actual, expected);
  });
  if (!isValid) {
    throw new FynkWebhookError('The signature of the webhook is wrong. Is it the secret of this webhook?');
  }

  return JSON.parse(typeof body === 'string' ? body : Buffer.from(body).toString('utf8'));
}

function readSignature({ headers = {}, url }: VerifyWebhookOptions) {
  if (url && !readHeader(headers, 'webhook-signature')) {
    // Node's `request.url` is only a path, which needs a base to be parsed. The base itself does not matter.
    const { searchParams } = new URL(url, 'http://localhost');
    return {
      id: searchParams.get('wh_id'),
      timestamp: searchParams.get('wh_ts'),
      signatures: searchParams.get('wh_sig'),
    };
  }
  return {
    id: readHeader(headers, 'webhook-id'),
    timestamp: readHeader(headers, 'webhook-timestamp'),
    signatures: readHeader(headers, 'webhook-signature'),
  };
}

function readHeader(headers: WebhookHeaders, name: string): string | null | undefined {
  if (typeof headers.get === 'function') return headers.get(name);
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name);
  return entry?.[1]?.toString();
}
