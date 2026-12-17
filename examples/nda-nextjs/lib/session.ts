import 'server-only';
import { cookies } from 'next/headers';

export const NDA_COOKIE = 'nda';

export async function getDocumentUuid(): Promise<string | undefined> {
  return (await cookies()).get(NDA_COOKIE)?.value;
}
