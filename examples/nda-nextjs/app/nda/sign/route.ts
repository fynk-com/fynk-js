import { getNda, getSigningLink } from '@/lib/nda';
import { readSessionOfForm } from '@/lib/session';

/** A POST, so that only a click on the button on this site leads to the link. */
export async function POST(request: Request) {
  const session = await readSessionOfForm(request);
  const nda = session && (await getNda(session));
  const location = session && nda?.hasSigningLink ? await getSigningLink(session) : '/nda';

  // 303 makes the browser open the page with a GET. A relative address also works behind a proxy.
  return new Response(null, { status: 303, headers: { Location: location } });
}
