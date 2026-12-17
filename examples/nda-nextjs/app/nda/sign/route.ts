import { getNda, getSigningLink } from '@/lib/nda';
import { getDocumentUuid } from '@/lib/session';

/** A POST, so that only a click on the button on this site leads to the link. */
export async function POST(request: Request) {
  const uuid = await getDocumentUuid();
  const document = uuid ? await getNda(uuid) : undefined;
  const url = document?.stage === 'signing' ? await getSigningLink(document.uuid) : new URL('/nda', request.url);

  // 303 makes the browser open the page with a GET.
  return Response.redirect(url, 303);
}
