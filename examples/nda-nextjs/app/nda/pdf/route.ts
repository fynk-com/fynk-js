import { downloadNda, getNda } from '@/lib/nda';
import { readSessionOfForm } from '@/lib/session';

/** A POST, so that the page can say which contract it shows without a UUID in the address. */
export async function POST(request: Request) {
  const session = await readSessionOfForm(request);
  const nda = session && (await getNda(session));
  if (!session || !nda?.isSigned) return new Response(null, { status: 303, headers: { Location: '/nda' } });

  const pdf = await downloadNda(session);
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="nda.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
