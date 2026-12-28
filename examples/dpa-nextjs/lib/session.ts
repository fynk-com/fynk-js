import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const NAME = 'dpa';

/** Which contract belongs to this browser, and who the customer is in it. */
export interface DpaSession {
  documentUuid: string;
  customerUuid: string;
}

/**
 * The UUIDs stay in a cookie and out of the address bar, because they lead to the signing link. The signature makes
 * sure that this app wrote them: nobody can open another contract of your account by putting its UUID in the cookie.
 */
export async function saveSession({ documentUuid, customerUuid }: DpaSession): Promise<void> {
  const value = `${documentUuid}.${customerUuid}`;
  (await cookies()).set(NAME, `${value}.${sign(value)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
}

export async function readSession(): Promise<DpaSession | undefined> {
  const [documentUuid, customerUuid, signature] = (await cookies()).get(NAME)?.value.split('.') ?? [];
  if (!documentUuid || !customerUuid || !signature) return undefined;

  const expected = Buffer.from(sign(`${documentUuid}.${customerUuid}`));
  const actual = Buffer.from(signature);
  const isValid = actual.length === expected.length && timingSafeEqual(actual, expected);
  return isValid ? { documentUuid, customerUuid } : undefined;
}

/**
 * For the buttons on the page of a contract. Returns undefined if this browser has created another contract since the
 * page was opened, so that nobody signs or downloads a contract other than the one they see.
 */
export async function readSessionOfForm(request: Request): Promise<DpaSession | undefined> {
  const shown = (await request.formData()).get('documentUuid');
  const session = await readSession();
  return session?.documentUuid === shown ? session : undefined;
}

/** Uses the API token as the key, so that you need no second secret. With a new token, customers start over. */
function sign(value: string): string {
  return createHmac('sha256', process.env.FYNK_TOKEN ?? '')
    .update(`dpa-session:${value}`)
    .digest('base64url');
}
